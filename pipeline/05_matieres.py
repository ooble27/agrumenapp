"""Matières du mode « Réaliste » : viewer/data/matieres.jpg.

Photographies de Poly Haven (CC0), empilées dans l'ordre attendu par viewer/realiste.js.
Rouge et vert : normale ; bleu : clarté rapportée à sa moyenne. La couleur vient d'ailleurs.
"""
import io
import json
import urllib.request

import numpy as np
from PIL import Image
from scipy import ndimage

from config import BRUT, PUBLIC

MATIERES = ["asphalt_02", "concrete_pavers_02", "painted_plaster_wall", "plastered_wall_04",
            "gravelly_sand", "sparse_grass", "painted_metal_shutter", "concrete_floor_worn_001"]
COTE = 512
ENTETE = {"User-Agent": "matieres-pipeline/1.0"}
cache = BRUT / "matieres"
cache.mkdir(parents=True, exist_ok=True)


def lire(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=ENTETE), timeout=30).read()


def image(nom, carte):
    f = cache / f"{nom}_{carte}.jpg"
    if not f.exists():
        fichiers = json.loads(lire(f"https://api.polyhaven.com/files/{nom}"))
        f.write_bytes(lire(fichiers[carte]["1k"]["jpg"]["url"]))
    return Image.open(io.BytesIO(f.read_bytes())).convert("RGB").resize((COTE, COTE), Image.LANCZOS)


couches = []
for nom in MATIERES:
    d = np.asarray(image(nom, "Diffuse")).astype("float32") / 255
    lum = (d ** 2.2) @ np.array([.3, .6, .1], "float32")
    lum /= ndimage.gaussian_filter(lum, COTE / 5, mode="wrap")  # retire les grandes taches, qui trahiraient la répétition
    n = np.asarray(image(nom, "nor_gl")).astype("float32")
    couches.append(np.dstack([n[..., 0], n[..., 1], np.clip(lum * 127.5, 0, 255)]))
f = PUBLIC / "matieres.jpg"
Image.fromarray(np.vstack(couches).astype("uint8")).save(f, quality=90, subsampling=0)
print(f"{len(couches)} matières, {f.stat().st_size / 1e6:.1f} Mo")
