"""Construit viewer/data/ville.json : la ville au niveau de la rue, pour la balade.

Ce qui est mesuré et ce qui est déduit :
- axes, noms, sens uniques, arbres : OpenStreetMap ;
- largeur de chaussée : DÉDUITE de l'écart entre façades, plafonnée par classe ;
- trottoirs : DÉDUITS (bande entre chaussée et façades) ;
- bâti sans empreinte : contour approché du raster 2.5D, hauteur 2.5D ;
- hauteur inconnue : signalée (état 1), le rendu suppose un rez-de-chaussée.
"""
import json
from collections import defaultdict

import geopandas as gpd
import numpy as np
import pandas as pd
import pyarrow.parquet as pq
import shapely
from shapely.ops import substring

from config import BRUT, COMMUNE, ORIGINE, PIETON, PUBLIC, UTM

TUILE = 150  # m
LARGEUR_MAX = {"motorway": 14, "trunk": 13, "primary": 13, "secondary": 11, "tertiary": 9.5,
               "residential": 7.5, "unclassified": 7.5, "unknown": 5, "service": 4.5, "track": 3.5}
TROTTOIR = {"trunk": 3, "primary": 3.5, "secondary": 3, "tertiary": 2.8, "residential": 2.2, "unclassified": 2.2}


def lire(nom):
    t = pq.read_table(BRUT / f"overture_{nom}.parquet").to_pandas()
    geom = shapely.from_wkb(t.pop("geometry").values)
    return gpd.GeoDataFrame(t, geometry=geom, crs=4326).to_crs(UTM)


def nom(n):
    return n["primary"] if n else None


def surfaces(g):
    return [p for p in shapely.get_parts(shapely.get_parts(g)) if p.geom_type == "Polygon" and p.area > 0.3]


def dm(coords):
    return np.round((np.asarray(coords)[:, :2] - ORIGINE) * 10).astype(int).ravel().tolist()


def anneaux(p):
    return [dm(p.exterior.coords[:-1])] + [dm(i.coords[:-1]) for i in p.interiors if len(i.coords) > 3]


def interdit(regles, sens):
    return any(r["access_type"] == "denied" and (r["when"] or {}).get("heading") == sens
               and all(v is None for k, v in r["when"].items() if k != "heading")
               for r in (regles if regles is not None else []))


div = lire("division_area")
commune = div[div.names.map(nom) == COMMUNE].geometry.iloc[0]
land = lire("land")
terre_totale = land[land.subtype == "land"].union_all()
terre = commune.intersection(terre_totale)

bat = gpd.read_parquet(BRUT / "batiments.parquet")
manq = gpd.read_parquet(BRUT / "manquants.parquet")
arbre_bat = shapely.STRtree(bat.geometry.values)

# --- Graphe : tronçons coupés aux carrefours -------------------------------
seg = lire("segment")
seg = seg[(seg.subtype == "road") & seg.intersects(terre)]
noeuds, aretes = {}, []
classes = seg["class"].fillna("unknown").tolist()
for r, classe in zip(seg.itertuples(), classes):
    f = {v for x in (r.road_flags if r.road_flags is not None else []) for v in x["values"]}
    if "is_tunnel" in f:
        continue
    sens = 1 if interdit(r.access_restrictions, "backward") else -1 if interdit(r.access_restrictions, "forward") else 0
    cs = sorted(r.connectors, key=lambda c: c["at"])
    for a, b in zip(cs, cs[1:]):
        if b["at"] - a["at"] < 1e-6:
            continue
        ligne = substring(r.geometry, a["at"], b["at"], normalized=True)
        if ligne.geom_type != "LineString" or ligne.length < 1 or not terre.contains(ligne.interpolate(0.5, True)):
            continue
        for c, i in ((a, 0), (b, -1)):
            noeuds.setdefault(c["connector_id"], (len(noeuds), ligne.coords[i]))
        # Demi-écart entre façades, mesuré tous les 6 m.
        pts = [ligne.interpolate(d) for d in np.arange(0, ligne.length, 6)]
        _, dist = arbre_bat.query_nearest(pts, return_distance=True, all_matches=False)
        ecart = 2 * float(np.percentile(dist, 35))
        maxi = LARGEUR_MAX.get(classe, 5)
        if sens and maxi > 8:
            maxi = 8.5
        largeur = 2.0 if classe in PIETON else float(np.clip(0.62 * ecart, 3.2, maxi))
        aretes.append(dict(a=noeuds[a["connector_id"]][0], b=noeuds[b["connector_id"]][0], geometry=ligne,
                           classe=classe, sens=sens, nom=nom(r.names), largeur=largeur))
ar = gpd.GeoDataFrame(aretes, crs=UTM)

# --- Surfaces : chaussée, trottoirs ----------------------------------------
bati = shapely.union_all(bat.geometry.values)
auto = ar[~ar.classe.isin(PIETON)]
chaussee = shapely.union_all([g.buffer(w / 2) for g, w in zip(auto.geometry, auto.largeur)])
chaussee = chaussee.buffer(2.5).buffer(-2.5)  # arrondit les angles de trottoir
rues = auto[auto.classe != "service"]
trottoir = shapely.union_all(
    [g.buffer(w / 2 + TROTTOIR.get(c, 0)) for g, w, c in zip(rues.geometry, rues.largeur, rues.classe)]
    + [g.buffer(1.0) for g in ar[ar.classe.isin(PIETON)].geometry])
# Le pavage rejoint les façades proches : on comble les vides étroits près des rues.
plein = shapely.union_all([chaussee, trottoir, bati])
comble = plein.buffer(4.5).buffer(-4.5).difference(plein)
trottoir = trottoir.union(comble.intersection(shapely.union_all(
    [g.buffer(w / 2 + 11) for g, w in zip(rues.geometry, rues.largeur)])))
chaussee = chaussee.difference(bati).intersection(terre).simplify(0.08)
trottoir = trottoir.difference(chaussee).difference(bati).intersection(terre).simplify(0.08)
# On retire les confettis de trottoir coincés entre deux chaussées.
trottoir = shapely.union_all([p for p in surfaces(trottoir) if p.area > 6])

tuiles = defaultdict(lambda: [[], []])
for k, g in enumerate((chaussee, trottoir)):
    x0, y0, x1, y1 = g.bounds
    for i in range(int((x0 - ORIGINE[0]) // TUILE), int((x1 - ORIGINE[0]) // TUILE) + 1):
        for j in range(int((y0 - ORIGINE[1]) // TUILE), int((y1 - ORIGINE[1]) // TUILE) + 1):
            cx, cy = ORIGINE[0] + i * TUILE, ORIGINE[1] + j * TUILE
            for p in surfaces(shapely.clip_by_rect(g, cx, cy, cx + TUILE, cy + TUILE)):
                tuiles[f"{i},{j}"][k].append(anneaux(p))

# --- Bâti : empreintes, puis bâti détecté sans empreinte -------------------
batiments = []
for r in bat.itertuples():
    connu = not pd.isna(r.h)
    for p in surfaces(r.geometry.simplify(0.15)):
        batiments.append([anneaux(p), round(r.h * 10) if connu else None, 0 if connu else 1,
                          r.classe if isinstance(r.classe, str) else None, r.nom if isinstance(r.nom, str) else None])
libre = shapely.union_all([bati.buffer(0.4), chaussee.buffer(0.6), trottoir])
for g, h in zip(manq.geometry, manq.h):
    if pd.isna(h):
        continue
    for p in surfaces(g.difference(libre).buffer(-1).buffer(1, join_style="mitre").simplify(0.9)):
        if p.area >= 30:
            batiments.append([anneaux(p), round(h * 10), 2, None, None])

# --- Arbres OSM, espaces ouverts, lieux ------------------------------------
arbres = [g for g in land[land["class"] == "tree"].geometry if terre.contains(g)]
for g in land[land["class"] == "tree_row"].geometry:
    for l in shapely.get_parts(g):
        if l.geom_type == "LineString":
            arbres += [q for q in (l.interpolate(d) for d in np.arange(0, l.length, 8)) if terre.contains(q)]
arbre_rues = chaussee.buffer(0.3)
shapely.prepare(arbre_rues), shapely.prepare(bati)
arbres = [q for q in arbres if not arbre_rues.contains(q) and not bati.contains(q)]

sols = lire("land_use")
sols["nom"] = sols.names.map(nom)
verts = sols[sols["class"].isin(["park", "garden", "village_green", "pitch", "grass"])]
bloc = shapely.union_all([chaussee, trottoir, bati])
plages = land[land["class"] == "beach"]
eau_libre = shapely.box(*commune.buffer(2500).bounds)

lieux = [[r.nom, *dm([r.geometry.representative_point().coords[0]])]
         for r in pd.concat([sols[["nom", "geometry"]], bat[["nom", "geometry"]]]).itertuples()
         if isinstance(r.nom, str) and terre.contains(r.geometry.representative_point())]

sortie = {
    "tuile": TUILE * 10,
    "commune": [anneaux(p) for p in surfaces(terre.simplify(0.5))],
    "contexte": [anneaux(p) for p in surfaces(terre_totale.intersection(eau_libre).difference(commune).simplify(2))],
    "verts": [[c, anneaux(p)] for c, g in zip(verts["class"], verts.geometry)
              for p in surfaces(g.intersection(terre).difference(bloc).simplify(0.3))],
    "plages": [anneaux(p) for g in plages.geometry for p in surfaces(g.intersection(terre).simplify(0.5))],
    "sols": tuiles,
    "batiments": batiments,
    "noeuds": [dm([xy]) for _, xy in sorted(noeuds.values())],
    "aretes": [[r.a, r.b, dm(r.geometry.coords), r.classe, r.sens, r.nom if isinstance(r.nom, str) else None,
                round(r.largeur, 1)] for r in ar.itertuples()],
    "arbres": [v for q in arbres for v in dm([q.coords[0]])],
    "lieux": lieux,
}
f = PUBLIC / "ville.json"
f.write_text(json.dumps(sortie, ensure_ascii=False, allow_nan=False, separators=(",", ":")))
print(f"{f.name} {f.stat().st_size / 1e6:.2f} Mo ; {len(batiments)} volumes dont "
      f"{sum(b[2] == 2 for b in batiments)} sans empreinte ; {len(ar)} tronçons ; {len(arbres)} arbres ; {len(tuiles)} tuiles")
print(ar.groupby("classe").largeur.describe()[["count", "min", "50%", "max"]].round(1).to_string())
print("chaussée ha", round(chaussee.area / 1e4, 1), "trottoir ha", round(trottoir.area / 1e4, 1))
