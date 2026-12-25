"""Télécharge les données ouvertes brutes couvrant le Plateau.

Usage : python 01_telecharger.py [overture] [google] [relief] [hauteurs] [satellite] [quartiers] [ville]   (tout par défaut)
"""
import csv
import gzip
import os
import sys

import numpy as np
import pyarrow.dataset as ds
import pyarrow.fs as pafs
import pyarrow.parquet as pq
import rasterio
import requests
import s2sphere
from pyproj import Transformer
from rasterio.merge import merge
from rasterio.warp import Resampling, reproject
from rasterio.windows import from_bounds

from config import BBOX, BRUT, LARGE, OVERTURE, SENTINEL, UTM

O, S, E, N = BBOX
csv.field_size_limit(10**9)


def overture():
    """Routes et bâtiments OSM redistribués par Overture Maps (S3 public)."""
    proxy = os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY")
    s3 = pafs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=proxy)
    filtre = (
        (ds.field("bbox", "xmin") < E) & (ds.field("bbox", "xmax") > O)
        & (ds.field("bbox", "ymin") < N) & (ds.field("bbox", "ymax") > S)
    )
    for theme, type_ in [
        ("transportation", "segment"),
        ("buildings", "building"),
        ("divisions", "division_area"),
        ("base", "water"),
        ("base", "land"),
        ("base", "land_use"),
    ]:
        base = f"overturemaps-us-west-2/release/{OVERTURE}/theme={theme}/type={type_}/"
        table = ds.dataset(base, filesystem=s3, format="parquet").to_table(filter=filtre)
        pq.write_table(table, BRUT / f"overture_{type_}.parquet")
        print(f"overture {type_} : {table.num_rows}", flush=True)
    quartiers()


def quartiers():
    """Noms des quartiers et communes sur toute la presqu'île (points Overture)."""
    proxy = os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY")
    s3 = pafs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=proxy)
    o, s, e, n = Transformer.from_crs(UTM, 4326, always_xy=True).transform_bounds(*LARGE)
    base = f"overturemaps-us-west-2/release/{OVERTURE}/theme=divisions/type=division/"
    b = lambda c: ds.field("bbox", c)
    table = ds.dataset(base, filesystem=s3, format="parquet").to_table(
        filter=(b("xmin") < e) & (b("xmax") > o) & (b("ymin") < n) & (b("ymax") > s))
    pq.write_table(table, BRUT / "overture_division.parquet")
    print(f"quartiers : {table.num_rows}", flush=True)


def ville():
    """Réseau routier, équipements de rue et lieux sur toute la presqu'île (pour 06_reseau.py)."""
    proxy = os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY")
    s3 = pafs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=proxy)
    o, s, e, n = Transformer.from_crs(UTM, 4326, always_xy=True).transform_bounds(*LARGE)
    b = lambda c: ds.field("bbox", c)
    for theme, type_ in [("transportation", "segment"), ("base", "infrastructure"), ("places", "place")]:
        base = f"overturemaps-us-west-2/release/{OVERTURE}/theme={theme}/type={type_}/"
        table = ds.dataset(base, filesystem=s3, format="parquet").to_table(
            filter=(b("xmin") < e) & (b("xmax") > o) & (b("ymin") < n) & (b("ymax") > s))
        pq.write_table(table, BRUT / f"ville_{type_}.parquet")
        print(f"ville {type_} : {table.num_rows}", flush=True)


def google():
    """Google Open Buildings v3 : empreintes de la cellule S2 couvrant Dakar."""
    centre = s2sphere.LatLng.from_degrees((S + N) / 2, (O + E) / 2)
    jeton = s2sphere.CellId.from_lat_lng(centre).parent(4).to_token()
    url = ("https://storage.googleapis.com/open-buildings-data/v3/"
           f"polygons_s2_level_4_gzip/{jeton}_buildings.csv.gz")
    archive = BRUT / f"{jeton}_buildings.csv.gz"
    if not archive.exists():
        tmp = archive.with_suffix(".part")
        with requests.get(url, stream=True, timeout=60) as r:
            r.raise_for_status()
            with open(tmp, "wb") as f:
                for bloc in r.iter_content(1 << 20):
                    f.write(bloc)
        tmp.rename(archive)
    n = 0
    with gzip.open(archive, "rt") as f, open(BRUT / "google_v3.csv", "w", newline="") as g:
        lecteur = csv.DictReader(f)
        sortie = csv.DictWriter(g, lecteur.fieldnames)
        sortie.writeheader()
        for ligne in lecteur:
            if S < float(ligne["latitude"]) < N and O < float(ligne["longitude"]) < E:
                sortie.writerow(ligne)
                n += 1
    print(f"google v3 : {n}", flush=True)


def relief():
    """Copernicus DEM GLO-30 (modèle de surface, 30 m)."""
    nom = "Copernicus_DSM_COG_10_N14_00_W018_00_DEM"
    url = f"https://copernicus-dem-30m.s3.amazonaws.com/{nom}/{nom}.tif"
    with rasterio.open(url) as src:
        fen = from_bounds(*BBOX, src.transform).round_offsets().round_lengths()
        profil = src.profile | dict(driver="GTiff", width=fen.width, height=fen.height,
                                    transform=src.window_transform(fen), tiled=False)
        profil.pop("blockxsize", None), profil.pop("blockysize", None)
        with rasterio.open(BRUT / "copernicus.tif", "w", **profil) as dst:
            dst.write(src.read(window=fen))
    print("relief : ok", flush=True)


def hauteurs():
    """Google Open Buildings 2.5D Temporal, millésime 2023 (bandes ci-dessous)."""
    racine = "https://storage.googleapis.com/open-buildings-temporal-data/"
    ouest, sud, est, nord = Transformer.from_crs(4326, UTM, always_xy=True).transform_bounds(*BBOX)
    sources = []
    for zone in ("0d", "0f"):  # cellules S2 présentes dans la zone UTM 28N
        r = requests.get(f"{racine}v1/manifests/{zone}_EPSG_32628_2023_06_30.json", timeout=60)
        r.raise_for_status()
        m = r.json()
        prefixe = m["uriPrefix"].removeprefix("gs://open-buildings-temporal-data/")
        for t in m["tilesets"]:
            for src in t["sources"]:
                a, d = src["affineTransform"], src["dimensions"]
                x0, y1 = a["translateX"], a["translateY"]
                x1, y0 = x0 + a["scaleX"] * d["width"], y1 + a["scaleY"] * d["height"]
                if x0 < est and x1 > ouest and y0 < nord and y1 > sud:
                    sources += ["/vsicurl/" + racine + prefixe + u for u in src["uris"]]
    print(f"tuiles 2.5D : {len(sources)}", flush=True)
    if not sources:
        raise SystemExit("Aucune tuile 2.5D sur l'emprise")
    ouverts = [rasterio.open(s) for s in sources]
    print(ouverts[0].descriptions, ouverts[0].dtypes, ouverts[0].nodata, flush=True)
    merge(ouverts, bounds=(ouest, sud, est, nord), dst_path=BRUT / "hauteurs_2023.tif",
          dst_kwds=dict(driver="GTiff", compress="deflate"))
    print("hauteurs : ok", flush=True)


def satellite():
    """Sentinel-2 (bandes rouge, vert, bleu, proche infrarouge) et relief sur toute la presqu'île."""
    racine = f"https://sentinel-cogs.s3.us-west-2.amazonaws.com/{SENTINEL}/"
    bandes = []
    for b in ("B04", "B03", "B02", "B08"):
        with rasterio.open(f"/vsicurl/{racine}{b}.tif") as src:
            fen = from_bounds(*LARGE, src.transform).round_offsets().round_lengths()
            bandes.append(src.read(1, window=fen))
            profil = src.profile | dict(driver="GTiff", count=4, width=fen.width, height=fen.height,
                                        transform=src.window_transform(fen), compress="deflate")
    with rasterio.open(BRUT / "sentinel2.tif", "w", **profil) as dst:
        dst.write(np.stack(bandes))
    nom = "Copernicus_DSM_COG_10_N14_00_W018_00_DEM"
    grille = np.zeros((int((LARGE[3] - LARGE[1]) / 20), int((LARGE[2] - LARGE[0]) / 20)), "float32")
    t = rasterio.transform.from_origin(LARGE[0], LARGE[3], 20, 20)
    with rasterio.open(f"/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{nom}/{nom}.tif") as src:
        reproject(rasterio.band(src, 1), grille, dst_transform=t, dst_crs=UTM, resampling=Resampling.bilinear)
    with rasterio.open(BRUT / "relief_large.tif", "w", driver="GTiff", dtype="float32", count=1, crs=UTM,
                       transform=t, width=grille.shape[1], height=grille.shape[0], compress="deflate") as dst:
        dst.write(grille, 1)
    print("satellite : ok", flush=True)


if __name__ == "__main__":
    BRUT.mkdir(parents=True, exist_ok=True)
    etapes = {"overture": overture, "google": google, "relief": relief,
              "hauteurs": hauteurs, "satellite": satellite, "quartiers": quartiers, "ville": ville}
    for nom in sys.argv[1:] or etapes:
        etapes[nom]()
