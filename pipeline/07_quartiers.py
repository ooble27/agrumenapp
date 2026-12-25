"""Bâtiments et arbres de tous les quartiers hors du centre : viewer/data/quartiers/*.bin et index.json.

Contours : Overture (OSM, Google, Microsoft). Hauteurs : Google 2.5D, millésime 2023, 75e centile
des pixels bâtis de l'empreinte. Sans mesure, la hauteur reste inconnue (0). Couleur du toit : Sentinel-2.
Arbres : un par pixel Sentinel-2 assez vert, donc placés à 10 m près.

Dalle de 2 km, entiers petit-boutistes : nombre de bâtiments (u32), nombre d'arbres (u32), puis
  bâtiment : hauteur dm (u16), couleur RVB 565 (u16), sommets (u8), source (u8), puis x, y en dm depuis le coin (i16) ;
  arbre : x, y (i16).
"""
import json
import struct
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

import geopandas as gpd
import numpy as np
import rasterio
import rasterio.features
import requests
import shapely
from rasterio.enums import Resampling
from rasterio.windows import from_bounds

from config import BRUT, CONFIANCE_MIN, LARGE, ORIGINE, PRESENCE_MIN, PUBLIC, UTM

COTE = 2000
RACINE = "https://storage.googleapis.com/open-buildings-temporal-data/"
CACHE = BRUT / "h25"
SORTIE = PUBLIC / "quartiers"


def sources():
    r = []
    for zone in ("0d", "0f"):
        m = requests.get(f"{RACINE}v1/manifests/{zone}_EPSG_32628_2023_06_30.json", timeout=60).json()
        prefixe = m["uriPrefix"].removeprefix("gs://open-buildings-temporal-data/")
        for t in m["tilesets"]:
            for s in t["sources"]:
                a, d = s["affineTransform"], s["dimensions"]
                x0, y1 = a["translateX"], a["translateY"]
                b = (x0, y1 + a["scaleY"] * d["height"], x0 + a["scaleX"] * d["width"], y1)
                r += [("/vsicurl/" + RACINE + prefixe + u, b) for u in s["uris"]]
    return r


def mesures(cle):
    """Hauteur et présence à 1 m sur une dalle, gardées en cache."""
    f = CACHE / f"{cle[0]}_{cle[1]}.npz"
    if not f.exists():
        x0, y0 = ORIGINE[0] + cle[0] * COTE, ORIGINE[1] + cle[1] * COTE
        h = np.zeros((2, COTE, COTE), "float32")
        for u, b in SRC:
            if b[0] < x0 + COTE and b[2] > x0 and b[1] < y0 + COTE and b[3] > y0:
                with rasterio.open(u) as s:
                    v = s.read([2, 3], window=from_bounds(x0, y0, x0 + COTE, y0 + COTE, s.transform), boundless=True,
                               fill_value=0, out_shape=(2, COTE, COTE), resampling=Resampling.nearest)
                h = np.maximum(h, np.nan_to_num(v))
        np.savez_compressed(f, h=(np.clip(h[0], 0, 250) * 100).astype("uint16"), p=(np.clip(h[1], 0, 1) * 250).astype("uint8"))
    z = np.load(f)
    return z["h"] / 100, z["p"] / 250


def dalle(cle):
    g = groupes[cle]
    h, p = mesures(cle)
    x0, y0 = ORIGINE[0] + cle[0] * COTE, ORIGINE[1] + cle[1] * COTE
    t = rasterio.transform.from_origin(x0, y0 + COTE, 1, 1)
    ids = rasterio.features.rasterize([(geo[i], k + 1) for k, i in enumerate(g)], (COTE, COTE), transform=t, dtype="int32")
    ok = (ids > 0) & (p >= PRESENCE_MIN)
    k, v = ids[ok], h[ok]
    o = np.lexsort((v, k))
    k, v = k[o], v[o]
    deb, fin = np.searchsorted(k, np.arange(1, len(g) + 1)), np.searchsorted(k, np.arange(1, len(g) + 1), "right")
    corps, n, connues = [], 0, 0
    for q, i in enumerate(g):
        m = fin[q] - deb[q]
        z = float(v[deb[q] + int(.75 * (m - 1))]) if m >= 3 else 0
        z = z if z >= 1.5 else 0
        if not z and confiance[i] < CONFIANCE_MIN:
            continue  # ni mesure, ni détection sûre
        c = np.round((shapely.get_coordinates(simple[i].exterior)[:-1] - (x0, y0)) * 10).astype(int)
        if len(c) < 3 or len(c) > 255 or np.abs(c).max() > 32000:
            continue
        r, vv, b = rvb[:, li[i], co[i]]
        corps.append(struct.pack("<HHBB", round(z * 10), int(r) >> 3 << 11 | int(vv) >> 2 << 5 | int(b) >> 3, len(c), osm[i]) + c.astype("<i2").tobytes())
        n += 1
        connues += z > 0
    # Arbres : pixels verts, hors bâti et hors chaussée.
    libre = (ids == 0) & (p < .3)
    a = []
    (c0, l0), (c1, l1) = (np.array(~ts * q, int) for q in ((x0, y0 + COTE), (x0 + COTE, y0)))
    hasard = np.random.default_rng(abs(cle[0]) * 100 + abs(cle[1]))
    for l, c in zip(*np.nonzero(ndvi[l0:l1, c0:c1] > .3)):
        for _ in range(4):
            x, y = ts * (c0 + c + hasard.random(), l0 + l + hasard.random())
            i, j = int(y0 + COTE - y), int(x - x0)
            if 0 <= i < COTE and 0 <= j < COTE and libre[i, j]:
                a.append((x, y))
                break
    if a:
        pts = shapely.points(a)
        q, w = routes.query(pts, "dwithin", 6)
        garde = np.setdiff1d(np.arange(len(a)), q)
        hasard.shuffle(garde)
        a = np.round((np.array(a)[garde] - (x0, y0)) * 10).astype("<i2")
    (SORTIE / f"{cle[0]}_{cle[1]}.bin").write_bytes(struct.pack("<II", n, len(a)) + b"".join(corps) + (a.tobytes() if len(a) else b""))
    return cle, n, connues, len(a)


CACHE.mkdir(exist_ok=True)
SORTIE.mkdir(exist_ok=True)
SRC = sources()
bat = gpd.read_parquet(BRUT / "ville_building.parquet", columns=["geometry", "sources"]).to_crs(UTM)
bat = bat[(bat.geom_type == "Polygon") & (bat.area > 8)]
centre = shapely.STRtree(gpd.read_parquet(BRUT / "batiments_tout.parquet").geometry.values)
bat = bat.drop(bat.index[np.unique(centre.query(bat.geometry.values, "intersects")[0])]).reset_index(drop=True)
geo, simple = bat.geometry.values, shapely.simplify(bat.geometry.values, .35)
osm = [int(s[0]["dataset"] == "OpenStreetMap") for s in bat.sources]
confiance = [1 if s[0]["confidence"] is None else s[0]["confidence"] for s in bat.sources]
with rasterio.open(BRUT / "sentinel2.tif") as f:
    s2, ts = f.read().astype("float32"), f.transform
ndvi = (s2[3] - s2[0]) / np.maximum(s2[3] + s2[0], 1)
rvb = (np.clip(s2[:3] / 2900, 0, 1) ** (1 / 1.75) * 255).astype("uint8")
c = shapely.get_coordinates(shapely.point_on_surface(geo))
co = np.clip(((c[:, 0] - ts.c) / 10).astype(int), 0, rvb.shape[2] - 1)
li = np.clip(((ts.f - c[:, 1]) / 10).astype(int), 0, rvb.shape[1] - 1)
routes = shapely.STRtree(gpd.read_parquet(BRUT / "ville_segment.parquet", columns=["geometry"]).to_crs(UTM).geometry.values)
groupes = defaultdict(list)
for i, (x, y) in enumerate(c):
    if LARGE[0] < x < LARGE[2] and LARGE[1] < y < LARGE[3]:
        groupes[(int((x - ORIGINE[0]) // COTE), int((y - ORIGINE[1]) // COTE))].append(i)
with ThreadPoolExecutor(8) as e:
    r = list(e.map(dalle, groupes))
(SORTIE / "index.json").write_text(json.dumps({"cote": COTE, "dalles": sorted([*cle, n] for cle, n, _, _ in r)}, separators=(",", ":")))
print(f"{len(r)} dalles ; {sum(x[1] for x in r)} bâtiments dont {sum(x[2] for x in r)} de hauteur mesurée ; "
      f"{sum(x[3] for x in r)} arbres ; {sum(f.stat().st_size for f in SORTIE.iterdir()) / 1e6:.1f} Mo")
