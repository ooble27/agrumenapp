"""Construit les données de la carte 3D : viewer/data/{ville,relief}.json, satellite.jpg, eau.png, ciel.jpg.

Rien n'est inventé. Chaque élément vient d'une source, et ce qui manque est marqué manquant :
- contours des bâtiments : Overture (OSM, Google, Microsoft) ;
- hauteurs : Google 2.5D Temporal 2023, ou OSM quand il la donne ; sinon null ;
- volumes sans contour : tracé approché du bâti détecté par le 2.5D ;
- rues : axes, noms et sens OSM, sans largeur (OSM n'en contient presque pas) ;
- arbres : ceux d'OSM seulement ;
- couleur des toits : pixel Sentinel-2 (10 m), donc moyenne du toit et de ses abords ;
- eau : pixels Sentinel-2 plus clairs en vert qu'en proche infrarouge ;
- lumière des rues : part de ciel visible, calculée d'après les volumes ci-dessus ;
- relief : ESTIMÉ, surface Copernicus 30 m moins la hauteur du bâti, puis lissée.
"""
import json

import geopandas as gpd
import numpy as np
import pandas as pd
import pyarrow.parquet as pq
import rasterio
import rasterio.features
import shapely
from PIL import Image, ImageFilter
from scipy import ndimage

from config import BBOX, BRUT, LARGE, ORIGINE, PUBLIC, UTM

PAS = 40  # m, maille du relief


def lire(nom):
    t = pq.read_table(BRUT / f"overture_{nom}.parquet").to_pandas()
    geom = shapely.from_wkb(t.pop("geometry").values)
    g = gpd.GeoDataFrame(t, geometry=geom, crs=4326).to_crs(UTM)
    g["nom"] = [n["primary"] if n else None for n in g.names]
    return g


def dm(coords):
    """Décimètres entiers : premier point absolu, puis écarts."""
    a = np.round((np.asarray(coords)[:, :2] - ORIGINE) * 10).astype(int)
    a[1:] -= a[:-1].copy()
    return a.ravel().tolist()


def anneaux(p):
    return [dm(p.exterior.coords[:-1])] + [dm(i.coords[:-1]) for i in p.interiors if len(i.coords) > 3]


def polygones(g):
    return [p for p in shapely.get_parts(shapely.get_parts(g)) if p.geom_type == "Polygon" and p.area > 2]


texte = lambda v: v if isinstance(v, str) else None
zone = gpd.GeoSeries([shapely.box(*BBOX)], crs=4326).to_crs(UTM).iloc[0]
land = lire("land")
terre = zone.intersection(land[land.subtype == "land"].union_all())
shapely.prepare(terre)

# --- Image satellite ---------------------------------------------------------
with rasterio.open(BRUT / "sentinel2.tif") as f:
    s2, ts = f.read().astype("float32"), f.transform
rvb = np.clip(s2[:3] / 2900, 0, 1) ** (1 / 1.75)
image = Image.fromarray((rvb.transpose(1, 2, 0) * 255).astype("uint8")).filter(ImageFilter.UnsharpMask(1.4, 70, 2))
image.save(PUBLIC / "satellite.jpg", quality=90)
pix = np.asarray(image).astype(int)
eau = (s2[1] - s2[3]) / np.maximum(s2[1] + s2[3], 1) > 0.05
zones, _ = ndimage.label(ndimage.binary_opening(eau))
tailles = np.bincount(zones.ravel())
eau = (tailles[zones] > 300) & (zones > 0)  # au moins 3 ha : ni ombres, ni bassins
Image.fromarray((ndimage.gaussian_filter(eau.astype("float32"), .7) * 255).astype("uint8")).save(PUBLIC / "eau.png", optimize=True)


def teinte(g):
    """Moyenne des pixels que recouvre le bâtiment (au moins un)."""
    x0, y0, x1, y1 = g.bounds
    (c0, l0), (c1, l1) = ~ts * (x0, y1), ~ts * (x1, y0)
    cs, ls = np.meshgrid(np.arange(int(c0), int(c1) + 1), np.arange(int(l0), int(l1) + 1))
    part = shapely.area(shapely.intersection(shapely.box(ts.c + cs * 10, ts.f - ls * 10 - 10, ts.c + cs * 10 + 10, ts.f - ls * 10), g))
    r, v, b = (pix[ls, cs] * part[..., None]).sum((0, 1)) / part.sum()
    return int(r) << 16 | int(v) << 8 | int(b)


# --- Relief : une maille de 40 m sur toute la presqu'île ----------------------
with rasterio.open(BRUT / "relief_large.tif") as f:
    mns, tr = f.read(1), f.transform
n, m = mns.shape
with rasterio.open(BRUT / "hauteurs_2023.tif") as f:
    ht, pt, th = f.read(2)[::4, ::4], f.read(3)[::4, ::4], f.transform * f.transform.scale(4)
masse = ndimage.uniform_filter(np.where(pt >= .5, np.maximum(ht, 0), 0).astype("float32"), 15)
gx, gy = np.meshgrid(tr.c + (np.arange(m) + .5) * 20, tr.f - (np.arange(n) + .5) * 20)
col, lig = ~th * (gx, gy)
bati20 = ndimage.map_coordinates(masse, [lig - .5, col - .5], order=1, cval=0)
rivage = land[land.subtype == "land"].geometry.values
sec = rasterio.features.rasterize(rivage, (n, m), transform=tr).astype(bool)
sol = mns - 0.8 * bati20
_, (il, ic) = ndimage.distance_transform_edt(~sec, return_indices=True)
sol = ndimage.percentile_filter(np.where(sec, sol, sol[il, ic]), 30, size=7)
sol = np.maximum(ndimage.gaussian_filter(sol, 1.6), 1)
sol = np.where(sec, sol * np.clip(ndimage.distance_transform_edt(sec) / 3, .3, 1), 0)
k = PAS // 20
sol = sol[:n // k * k, :m // k * k].reshape(n // k, k, m // k, k).mean((1, 3))
(PUBLIC / "relief.json").write_text(json.dumps(np.round(sol * 10).astype(int).ravel().tolist(), separators=(",", ":")))

# --- Bâtiments ---------------------------------------------------------------
# [anneaux, hauteur en dm ou null, source de la hauteur, nom, usage, couleur du toit]
SOURCES = {"2.5d": 0, "inconnue": 1}
bat = gpd.read_parquet(BRUT / "batiments_tout.parquet")
batiments = [[anneaux(p), None if pd.isna(r.h) else round(r.h * 10), SOURCES.get(r.hsrc, 2),
              texte(r.nom), texte(r.classe), teinte(p)]
             for r in bat.itertuples() for p in polygones(r.geometry.simplify(0.15))]
manq = gpd.read_parquet(BRUT / "manquants_tout.parquet").dropna(subset="h")
index = shapely.STRtree(bat.geometry.values)
for g, h in zip(manq.geometry, manq.h):
    voisins = bat.geometry.values[index.query(g, predicate="intersects")]
    if len(voisins):
        g = g.difference(shapely.union_all(voisins).buffer(.4))
    for p in polygones(g.buffer(-1).buffer(1, join_style="mitre").simplify(0.9)):
        if p.area >= 30:
            batiments.append([anneaux(p), round(h * 10), 3, None, None, teinte(p)])

# --- Part de ciel visible depuis chaque point du sol, maille de 2 m -----------
x0, y0, x1, y1 = bat.total_bounds + np.array([-100, -100, 100, 100])
tc = rasterio.transform.from_origin(x0, y1, 2, 2)
taille = (int((y1 - y0) / 2), int((x1 - x0) / 2))
formes = sorted(((g, h) for g, h in [*zip(bat.geometry, bat.h), *zip(manq.geometry, manq.h)] if h > 0), key=lambda v: v[1])
volumes = rasterio.features.rasterize(formes, taille, transform=tc, dtype="float32")
ouvert = np.zeros(taille, "float32")
for a in np.arange(16) * np.pi / 8:
    pente = np.zeros(taille, "float32")
    for d in (1, 2, 3, 4, 6, 8, 11, 15, 20, 28, 40):
        i, j = round(d * np.sin(a)), round(d * np.cos(a))
        pente = np.maximum(pente, np.roll(volumes, (i, j), (0, 1)) / (2 * np.hypot(i, j)))
    ouvert += 1 / (1 + pente ** 2)  # cos² de l'angle d'horizon
ouvert /= 16
_, (il, ic) = ndimage.distance_transform_edt(volumes > 0, return_indices=True)
ouvert = ndimage.gaussian_filter(ouvert[il, ic], .8)  # sous un bâtiment : la valeur de la rue voisine
Image.fromarray((ouvert * 255).astype("uint8")).save(PUBLIC / "ciel.jpg", quality=82)

# --- Rues, noms, arbres ------------------------------------------------------
RANG = {"motorway": 5, "trunk": 5, "primary": 4, "secondary": 3, "tertiary": 2, "residential": 1, "unclassified": 1,
        "living_street": 1, "pedestrian": 1}
seg = lire("segment")
seg = seg[seg.subtype == "road"]
rues = []
for r in seg.itertuples():
    for l in shapely.get_parts(r.geometry.intersection(terre)):
        if l.geom_type == "LineString" and l.length > 2:
            rues.append([dm(l.simplify(.3).coords), RANG.get(r[seg.columns.get_loc("class") + 1], 0), texte(r.nom)])

arbres = [g for g in land[land["class"] == "tree"].geometry if terre.contains(g)]

sols = lire("land_use")
lieux = {}
for r in pd.concat([sols[["nom", "geometry"]], bat[["nom", "geometry"]]]).itertuples():
    p = r.geometry.representative_point()
    if isinstance(r.nom, str) and terre.contains(p):
        lieux.setdefault(r.nom, [r.nom, *dm([p.coords[0]]), round(r.geometry.area)])

quart = lire("division")
quart = quart[quart.subtype.isin(["macrohood", "neighborhood", "locality"]) & quart.nom.notna()]
quart = quart[~quart.nom.str.contains(r"Commune|[A-Z]{4}|Cit[eé]|Unite|HLM |^Dakar$| I+$|Extension|Quartier|\d")]
quartiers = [[r.nom, *dm([r.geometry.coords[0]]), int(r.subtype != "neighborhood")]
             for r in quart.drop_duplicates("nom").itertuples()]

sortie = {
    "image": [ts.c - ORIGINE[0], ts.f - ORIGINE[1], pix.shape[1] * 10, pix.shape[0] * 10],
    "ciel": [round(x0 - ORIGINE[0], 1), round(y1 - ORIGINE[1], 1), taille[1] * 2, taille[0] * 2],
    "relief": [sol.shape[1], sol.shape[0], PAS],
    "batiments": batiments, "rues": rues, "quartiers": quartiers, "lieux": list(lieux.values()),
    "arbres": [dm([q.coords[0]]) for q in arbres],
}
f = PUBLIC / "ville.json"
f.write_text(json.dumps(sortie, ensure_ascii=False, allow_nan=False, separators=(",", ":")))
etats = [sum(b[2] == i for b in batiments) for i in range(4)]
print(f"{f.stat().st_size / 1e6:.2f} Mo ; {len(batiments)} volumes (2.5D {etats[0]}, inconnue {etats[1]}, OSM {etats[2]}, "
      f"sans contour {etats[3]}) ; {len(rues)} rues ; {len(arbres)} arbres ; {len(lieux)} lieux ; {len(quartiers)} quartiers")
alt = lambda x, y: float(sol[int((LARGE[3] - ORIGINE[1] - y) / PAS), int((x + ORIGINE[0] - LARGE[0]) / PAS)])
print("altitudes estimées :", {k: round(alt(*v), 1) for k, v in {"Indépendance": (469, 783), "gare": (337, 1455),
      "cap Manuel": (250, -1300)}.items()}, "max", round(float(sol.max())))
