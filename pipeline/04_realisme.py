"""Données du mode « Réaliste » : viewer/data/{rues.png, realisme.json}.

Contrairement à 03_carte.py, ce qui suit est PLAUSIBLE, pas mesuré, et la carte le dit :
- largeur des chaussées : déduite de l'écart entre façades, plafonnée selon la classe OSM ;
- trottoirs : bande entre chaussée et façades ;
- marquages : pointillés des grandes rues à double sens, imaginés. Les passages piétons, eux, sont ceux d'OSM ;
- arbres : un par pixel Sentinel-2 assez vert (NDVI > 0,3), donc placés à 10 m près.

rues.png : distances signées, 1,5 m par pixel. Rouge : bord de chaussée ; vert : bord du sol revêtu.
"""
import json

import geopandas as gpd
import numpy as np
import pyarrow.parquet as pq
import rasterio
import rasterio.features
import shapely
from PIL import Image
from scipy import ndimage
from shapely.ops import substring

from config import BBOX, BRUT, ORIGINE, PIETON, PUBLIC, UTM

LARGEUR_MAX = {"motorway": 14, "trunk": 13, "primary": 13, "secondary": 11, "tertiary": 9.5,
               "residential": 7.5, "unclassified": 7.5, "unknown": 5, "service": 4.5, "track": 3.5}
TROTTOIR = {"trunk": 3, "primary": 3.5, "secondary": 3, "tertiary": 2.8, "residential": 2.2, "unclassified": 2.2}
GRANDES = {"trunk", "primary", "secondary", "tertiary"}
FIN, PORTEE = .75, 3.2  # m : maille de calcul, distance maximale codée


def lire(nom):
    t = pq.read_table(BRUT / f"overture_{nom}.parquet").to_pandas()
    geom = shapely.from_wkb(t.pop("geometry").values)
    return gpd.GeoDataFrame(t, geometry=geom, crs=4326).to_crs(UTM)


zone = gpd.GeoSeries([shapely.box(*BBOX)], crs=4326).to_crs(UTM).iloc[0]
land = lire("land")
terre = zone.intersection(land[land.subtype == "land"].union_all())
shapely.prepare(terre)
bat = gpd.read_parquet(BRUT / "batiments_tout.parquet")
manq = gpd.read_parquet(BRUT / "manquants_tout.parquet")
index = shapely.STRtree(bat.geometry.values)

# --- Tronçons coupés aux carrefours, largeur déduite ---------------------------
seg = lire("segment")
seg = seg[(seg.subtype == "road") & seg.intersects(terre)]
troncons = []
for ligne, classe, liens, drap, regles in zip(seg.geometry, seg["class"].fillna("unknown"), seg.connectors, seg.road_flags, seg.access_restrictions):
    if any("is_tunnel" in v["values"] for v in (drap if drap is not None else [])):
        continue
    unique = any(a["access_type"] == "denied" and (a["when"] or {}).get("heading") for a in (regles if regles is not None else []))
    cs = sorted(liens, key=lambda c: c["at"])
    for a, b in zip(cs, cs[1:]):
        g = substring(ligne, a["at"], b["at"], normalized=True)
        if g.geom_type != "LineString" or g.length < 1 or not terre.contains(g.interpolate(.5, True)):
            continue
        if classe in PIETON:
            w = 2.
        else:
            pts = [g.interpolate(d) for d in np.arange(0, g.length, 6)]
            _, dist = index.query_nearest(pts, return_distance=True, all_matches=False)
            w = float(np.clip(1.24 * np.percentile(dist, 35), 3.2, LARGEUR_MAX.get(classe, 5)))
        troncons.append((g, classe, w, unique))
auto = [t for t in troncons if t[1] not in PIETON]

# --- Surfaces, en raster -------------------------------------------------------
x0, y0, x1, y1 = terre.bounds
forme = (int((y1 - y0) / FIN) // 2 * 2, int((x1 - x0) / FIN) // 2 * 2)
tf = rasterio.transform.from_origin(x0, y1, FIN, FIN)
trace = lambda gs: rasterio.features.rasterize(gs, forme, transform=tf, dtype="uint8").astype(bool)
loin = lambda m: ndimage.distance_transform_edt(m).astype("float32") * FIN


def fermer(m, r):
    return (loin(loin(~m) <= r) > r) | m


chaussee = fermer(trace([g.buffer(w / 2) for g, _, w, *_ in auto]), 2.5)
bati = trace(list(bat.geometry) + list(manq.geometry))
bande = trace([g.buffer(w / 2 + TROTTOIR[c]) for g, c, w, *_ in auto if c in TROTTOIR]
              + [g.buffer(1) for g, c, *_ in troncons if c in PIETON])
pres = trace([g.buffer(w / 2 + 11) for g, c, w, *_ in auto if c != "service"])
revetu = chaussee | bande
revetu |= pres & (fermer(revetu | bati, 4.5) | bati)


def signe(m):
    d = np.clip(loin(m) - loin(~m), -PORTEE, PORTEE)
    return d.reshape(forme[0] // 2, 2, forme[1] // 2, 2).mean((1, 3))


sd = [np.round((signe(m) / PORTEE + 1) * 127.5).astype("uint8") for m in (chaussee, revetu)]
Image.fromarray(np.dstack([*sd, np.zeros_like(sd[0])])).save(PUBLIC / "rues.png", optimize=True)

# --- Marquages : [x, y, direction en millièmes de radian, longueur, largeur] ----
marques = []


def marque(x, y, dx, dy, longueur, largeur):
    marques.extend([round((x - ORIGINE[0]) * 10), round((y - ORIGINE[1]) * 10), round(np.arctan2(dy, dx) * 1000),
                    round(longueur * 10), round(largeur * 100)])


for g, c, w, unique in auto:
    if c not in GRANDES:
        continue
    if w >= 6.5 and not unique:
        for d in np.arange(9, g.length - 11, 6):
            p, q = g.interpolate(d), g.interpolate(d + 2.4)
            n = np.hypot(q.x - p.x, q.y - p.y) or 1
            marque(p.x, p.y, (q.x - p.x) / n, (q.y - p.y) / n, 2.4, .13)

# Passages piétons relevés dans OSM, à leur vraie place, quand un marquage y est indiqué.
infra = pq.read_table(BRUT / "ville_infrastructure.parquet", filters=[("class", "=", "crossing")]).to_pylist()
arbre_auto = shapely.STRtree([t[0] for t in auto])
for r in infra:
    e = dict(r["source_tags"] or [])
    if e.get("crossing:markings", "") in ("", "no") and e.get("crossing") not in ("marked", "uncontrolled"):
        continue
    pt = gpd.GeoSeries([shapely.from_wkb(r["geometry"])], crs=4326).to_crs(UTM).iloc[0]
    if not terre.contains(pt):
        continue
    g, _, w, *_ = auto[arbre_auto.nearest(pt)]
    if g.distance(pt) > 1:
        continue
    d = g.project(pt)
    p, q = g.interpolate(max(0, d - 2)), g.interpolate(min(g.length, d + 2))
    n = np.hypot(q.x - p.x, q.y - p.y) or 1
    dx, dy = (q.x - p.x) / n, (q.y - p.y) / n
    for o in np.arange(-w / 2 + .6, w / 2 - .3, 1):
        marque(pt.x - dy * o - dx * 1.3, pt.y + dx * o - dy * 1.3, dx, dy, 2.6, .48)

# --- Végétation ----------------------------------------------------------------
with rasterio.open(BRUT / "sentinel2.tif") as f:
    s2, ts = f.read().astype("float32"), f.transform
ndvi = (s2[3] - s2[0]) / np.maximum(s2[3] + s2[0], 1)
libre = ~(chaussee | bati)
libre = loin(libre) > 1.2
hasard = np.random.default_rng(14)
(c0, l0), (c1, l1) = (np.array(~ts * p, int) for p in ((x0, y1), (x1, y0)))
arbres = [p for p in land[land["class"] == "tree"].geometry if terre.contains(p)]
pris = shapely.STRtree(arbres)
verts = []
for l, c in zip(*np.nonzero(ndvi[l0:l1, c0:c1] > .3)):
    for _ in range(6):
        x, y = ts * (c0 + c + hasard.random(), l0 + l + hasard.random())
        i, j = int((y1 - y) / FIN), int((x - x0) / FIN)
        p = shapely.Point(x, y)
        if 0 <= i < forme[0] and 0 <= j < forme[1] and libre[i, j] and terre.contains(p) and not len(pris.query(p, "dwithin", 6)):
            verts.extend([round((x - ORIGINE[0]) * 10), round((y - ORIGINE[1]) * 10), round(float(ndvi[l0 + l, c0 + c]) * 100)])
            break

f = PUBLIC / "realisme.json"
f.write_text(json.dumps({"cadre": [round(x0 - ORIGINE[0], 2), round(y1 - ORIGINE[1], 2), forme[1] * FIN, forme[0] * FIN],
                         "portee": PORTEE, "marques": marques, "arbres": verts}, separators=(",", ":")))
print(sd[0].shape, f"rues.png {(PUBLIC / 'rues.png').stat().st_size / 1e6:.1f} Mo ; realisme.json {f.stat().st_size / 1e6:.2f} Mo ; "
      f"{len(marques) // 5} marques ; {len(verts) // 3} arbres ; chaussée {chaussee.sum() * FIN**2 / 1e4:.0f} ha")
