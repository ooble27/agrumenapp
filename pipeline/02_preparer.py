"""Assemble les données brutes, mesure leur couverture et écrit
viewer/data/plateau.json + docs/couverture.json.

Règle : aucune valeur inventée. Une hauteur inconnue reste nulle ; du bâti
détecté sans empreinte est exporté à part, dans « manquants ».

Avec --tout : traite toute l'emprise (Plateau, Médina, Fass, port) et n'écrit que les
tables intermédiaires utilisées par 03_ville.py.
"""
import json
import sys
import warnings

import geopandas as gpd
import networkx as nx
import numpy as np
import pandas as pd
import pyarrow.parquet as pq
import rasterio
import rasterio.windows
import shapely
from rasterio.features import rasterize, shapes
from scipy.ndimage import binary_opening
from shapely.geometry import shape

from config import (BBOX, BRUT, COMMUNE, CONFIANCE_MIN, LARGEURS, ORIGINE, OVERTURE, PIETON,
                    PRESENCE_MIN, PUBLIC, RACINE, UTM)

warnings.filterwarnings("ignore", category=RuntimeWarning)


def lire(nom):
    t = pq.read_table(BRUT / f"overture_{nom}.parquet").to_pandas()
    geom = shapely.from_wkb(t.pop("geometry").values)
    return gpd.GeoDataFrame(t, geometry=geom, crs=4326).to_crs(UTM)


def nom(n):
    return n["primary"] if n else None


def texte(v):
    """Chaîne ou None (pandas transforme les absences en NaN)."""
    return v if isinstance(v, str) else None


def polygones(g):
    """Ne garde que les morceaux surfaciques d'une géométrie."""
    return [p for p in shapely.get_parts(shapely.make_valid(g)) if p.geom_type == "Polygon" and not p.is_empty
            ] if g.geom_type != "GeometryCollection" else [
        q for p in g.geoms for q in polygones(p)]


def lignes(g):
    return [p for p in shapely.get_parts(g) if p.geom_type == "LineString"]


def dm(coords):
    """Coordonnées locales en décimètres entiers, à plat : [x, y, x, y, ...]."""
    a = np.round((np.asarray(coords)[:, :2] - ORIGINE) * 10).astype(int)
    return a.ravel().tolist()


def anneaux(p):
    return [dm(p.exterior.coords[:-1])] + [dm(i.coords[:-1]) for i in p.interiors]


# --- Périmètre -------------------------------------------------------------
div = lire("division_area")
commune = div[div.names.map(nom) == COMMUNE].geometry.iloc[0]
land = lire("land")
terre_totale = land[land.subtype == "land"].union_all()
TOUT = "--tout" in sys.argv
if TOUT:
    commune = gpd.GeoSeries([shapely.box(*BBOX)], crs=4326).to_crs(UTM).iloc[0]
terre = commune.intersection(terre_totale)

with rasterio.open(BRUT / "hauteurs_2023.tif") as s:
    H, P, T = s.read(2), s.read(3), s.transform


def masque(geoms):
    geoms = list(geoms)
    return rasterize(geoms, H.shape, transform=T).astype(bool) if geoms else np.zeros(H.shape, bool)


zone = masque([terre])
detecte = (P >= PRESENCE_MIN) & zone

# --- Bâtiments : Overture, puis complément Google --------------------------
bat = lire("building")
bat = bat[bat.representative_point().within(commune)].copy()
bat["source"] = bat.sources.map(lambda s: s[0]["dataset"]).map({
    "OpenStreetMap": "osm", "Google Open Buildings": "google", "Microsoft ML Buildings": "microsoft"})
bat["nom"] = bat.names.map(nom)
bat["classe"] = bat["class"]
bat = bat[["geometry", "source", "nom", "classe", "height", "num_floors"]].reset_index(drop=True)
couverture_overture = (detecte & masque(bat.geometry)).sum() / detecte.sum()

ggl = pd.read_csv(BRUT / "google_v3.csv")
ggl = gpd.GeoDataFrame(ggl[["confidence"]], geometry=gpd.GeoSeries.from_wkt(ggl.geometry), crs=4326).to_crs(UTM)
ggl = ggl[ggl.representative_point().within(commune)].reset_index(drop=True)
routes = lire("segment")
routes = routes[(routes.subtype == "road") & routes.intersects(commune)].copy()
routes["class"] = routes["class"].fillna("unknown")
axes_auto = routes[~routes["class"].isin(PIETON | {"service"})].geometry


def pixels(poly):
    """Pixels 2.5D (hauteur, présence) dont le centre tombe dans l'empreinte."""
    x0, y0, x1, y1 = poly.bounds
    c0, l0 = ~T * (x0, y1)
    c1, l1 = ~T * (x1, y0)
    l0, c0 = max(int(l0), 0), max(int(c0), 0)
    l1, c1 = min(int(l1) + 1, H.shape[0]), min(int(c1) + 1, H.shape[1])
    fen = rasterio.windows.Window(c0, l0, c1 - c0, l1 - l0)
    m = rasterize([poly], (l1 - l0, c1 - c0), transform=rasterio.windows.transform(fen, T)).astype(bool)
    return H[l0:l1, c0:c1][m], P[l0:l1, c0:c1][m]


# Un bâtiment Google n'est ajouté que si : confiance >= seuil officiel, bâti
# confirmé par le raster 2.5D, moins de 20 % de recouvrement avec l'existant
# et aucun axe de rue traversé.
inter = gpd.overlay(ggl.reset_index()[["index", "geometry"]], bat[["geometry"]], how="intersection")
recouvre = inter.area.groupby(inter["index"]).sum().reindex(ggl.index).fillna(0) / ggl.area
cand = ggl[(recouvre < 0.2) & (ggl.confidence >= CONFIANCE_MIN)]
cand = cand[[p.size > 0 and p.mean() >= PRESENCE_MIN for _, p in map(pixels, cand.geometry)]]
arbre = shapely.STRtree(axes_auto.values)
cand = cand[[len(arbre.query(g, predicate="intersects")) == 0 for g in cand.geometry]]
bat = pd.concat([bat, cand[["geometry"]].assign(source="google+")], ignore_index=True)

# --- Hauteurs --------------------------------------------------------------


def hauteur(poly):
    h, p = pixels(poly)
    h = h[p >= PRESENCE_MIN]
    v = np.percentile(h, 75) if h.size >= 8 else np.nan
    return v if v >= 2 else np.nan


bat["h25"] = [hauteur(g) for g in bat.geometry]
bat["h"] = bat.height.fillna(bat.h25)
bat["hsrc"] = np.where(bat.height.notna(), "osm", np.where(bat.h25.notna(), "2.5d", "inconnue"))

# --- Bâti détecté mais sans empreinte --------------------------------------
couvert = masque(bat.geometry)
trous = binary_opening(detecte & ~couvert, np.ones((9, 9)))  # retire les liserés de moins de 4,5 m
manquants = [shape(g).simplify(0.7) for g, v in shapes(trous.astype("uint8"), mask=trous, transform=T)]
manquants = [m for m in manquants if m.area >= 40]

# Tables intermédiaires pour 03_ville.py
bat.to_parquet(BRUT / ("batiments_tout.parquet" if TOUT else "batiments.parquet"))
gpd.GeoDataFrame({"h": [hauteur(m) for m in manquants]}, geometry=manquants, crs=UTM).to_parquet(BRUT / ("manquants_tout.parquet" if TOUT else "manquants.parquet"))
if TOUT:
    sys.exit(print(f"{len(bat)} bâtiments, {len(manquants)} volumes sans empreinte"))

# --- Routes ----------------------------------------------------------------


def interdit(regles, sens):
    return any(r["access_type"] == "denied" and (r["when"] or {}).get("heading") == sens
               and all(v is None for k, v in r["when"].items() if k != "heading")
               for r in (regles if regles is not None else []))


def drapeaux(d):
    return {v for x in (d if d is not None else []) for v in x["values"]}


routes["nom"] = routes.names.map(nom)
routes["sens"] = [1 if interdit(a, "backward") else -1 if interdit(a, "forward") else 0
                  for a in routes.access_restrictions]
routes["ouvrage"] = [("tunnel" if "is_tunnel" in f else "pont" if "is_bridge" in f else None)
                     for f in map(drapeaux, routes.road_flags)]
routes["osm"] = routes.sources.map(lambda s: next((x["record_id"].split("@")[0] for x in s
                                                  if x["dataset"] == "OpenStreetMap"), None))
routes["coupe"] = routes.geometry.intersection(commune)
routes["km"] = routes.coupe.length / 1000

# --- Mesures de couverture --------------------------------------------------
auto = routes[~routes["class"].isin(PIETON)]
rues = auto[auto["class"] != "service"]
km = lambda d: round(float(d.km.sum()), 1)
pct = lambda a, b: round(100 * float(a) / float(b), 1)

graphe = nx.Graph()
for r in rues.itertuples():
    ids = [c["connector_id"] for c in r.connectors]
    nx.add_path(graphe, ids)
compo = sorted((len(c) for c in nx.connected_components(graphe)), reverse=True)

ref = bat[bat.num_floors.notna() & bat.h25.notna() & (bat.num_floors >= 4)]
par_etage = ref.h25 / ref.num_floors

with rasterio.open(BRUT / "copernicus.tif") as s:
    pts = bat.sample(1500, random_state=1).representative_point().to_crs(4326)
    alt = np.array([v[0] for v in s.sample([(p.x, p.y) for p in pts])])

b_src = bat.source.value_counts()
traverses = sum(len(arbre.query(g.buffer(-0.5), predicate="intersects")) > 0 for g in bat.geometry)
rapport = {
    "perimetre": {"commune": COMMUNE, "terre_km2": round(terre.area / 1e6, 2)},
    "versions": {"overture": OVERTURE, "osm": "2026-12-05", "google_2_5d": "2023-06-30",
                 "google_empreintes": "v3 (mai 2023)", "relief": "Copernicus DEM GLO-30"},
    "routes": {
        "km_total": km(routes), "km_rues": km(rues), "km_service": km(auto[auto["class"] == "service"]),
        "km_pieton": km(routes[routes["class"].isin(PIETON)]),
        "rues_nommees_pct": pct(km(rues[rues.nom.notna()]), km(rues)),
        "rues_sens_unique_pct": pct(km(rues[rues.sens != 0]), km(rues)),
        "rues_vitesse_connue_pct": pct(km(rues[rues.speed_limits.notna()]), km(rues)),
        "largeurs_connues": int(routes.width_rules.notna().sum()),
        "ponts": int((routes.ouvrage == "pont").sum()), "tunnels": int((routes.ouvrage == "tunnel").sum()),
        "carrefours_relies_pct": pct(compo[0], sum(compo)), "troncons_isoles": len(compo) - 1,
    },
    "batiments": {
        "total": len(bat), "par_source": {k: int(v) for k, v in b_src.items()},
        "surface_km2": round(bat.union_all().area / 1e6, 2),
        "nommes": int(bat.nom.notna().sum()),
        "couverture_overture_pct": pct(couverture_overture, 1),
        "couverture_finale_pct": pct((detecte & couvert).sum(), detecte.sum()),
        "bati_detecte_ha": round(detecte.sum() * abs(T.a * T.e) / 1e4, 1),
        "sans_empreinte": len(manquants),
        "sans_empreinte_ha": round(sum(m.area for m in manquants) / 1e4, 1),
        "traverses_par_un_axe_de_rue": traverses,
    },
    "hauteurs": {
        "connues_pct": pct(bat.h.notna().sum(), len(bat)),
        "connues_surface_pct": pct(bat[bat.h.notna()].area.sum(), bat.area.sum()),
        "inconnues": int(bat.h.isna().sum()),
        "mediane_m": round(float(bat.h.median()), 1), "max_m": round(float(bat.h.max()), 1),
        "controle_etages_osm": {
            "batiments": len(ref), "metres_par_etage_median": round(float(par_etage.median()), 2),
            "p10": round(float(par_etage.quantile(.1)), 2), "p90": round(float(par_etage.quantile(.9)), 2)},
    },
    "relief": {"altitude_sous_batiments_m": [round(float(np.percentile(alt, q)), 1) for q in (5, 50, 95)],
               "utilise": False},
}
(RACINE / "docs").mkdir(exist_ok=True)
(RACINE / "docs" / "couverture.json").write_text(json.dumps(rapport, ensure_ascii=False, indent=2) + "\n")
print(json.dumps(rapport, ensure_ascii=False, indent=1))

# --- Export navigateur ------------------------------------------------------
emprise = shapely.box(*commune.buffer(1200).bounds)
sols = lire("land_use")
sols = sols[sols["class"].isin(["park", "garden", "village_green", "pitch", "grass"])]
sols["nom"] = sols.names.map(nom)
places = sols[sols.nom.notna() & sols.representative_point().within(terre)]
sortie = {
    "origine_utm28n": ORIGINE,
    "commune": [anneaux(p) for p in polygones(terre.simplify(0.3))],
    "contexte": [anneaux(p) for p in polygones(terre_totale.intersection(emprise).simplify(1))],
    "verts": [anneaux(p) for g in sols.geometry for p in polygones(g.intersection(terre).simplify(0.3))],
    "places": [[r.nom, *dm([r.geometry.centroid.coords[0]])] for r in places.itertuples()],
    "batiments": [
        # [anneaux, hauteur dm ou null, source, nom, étages OSM]
        [anneaux(p), None if pd.isna(r.h) else round(r.h * 10), r.source, texte(r.nom),
         None if pd.isna(r.num_floors) else int(r.num_floors)]
        for r in bat.itertuples() for p in polygones(r.geometry.simplify(0.15))],
    "routes": [
        [dm(l.coords), r.classe, texte(r.nom), r.sens, texte(r.ouvrage), LARGEURS.get(r.classe, 5), texte(r.osm)]
        for r in routes.rename(columns={"class": "classe"}).itertuples() for l in lignes(r.coupe)
        if l.length > 0.5],
    "manquants": [anneaux(p) for m in manquants for p in polygones(m)],
    "rapport": rapport,
}
PUBLIC.mkdir(parents=True, exist_ok=True)
fichier = PUBLIC / "plateau.json"
fichier.write_text(json.dumps(sortie, ensure_ascii=False, allow_nan=False, separators=(",", ":")))
print(f"{fichier} : {fichier.stat().st_size / 1e6:.2f} Mo")
