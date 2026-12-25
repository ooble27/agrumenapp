"""Paramètres communs du pipeline (étape 1 : le Plateau)."""
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
BRUT = RACINE / "data" / "brut"          # téléchargements, non versionnés
PUBLIC = RACINE / "viewer" / "data"  # données prêtes pour le navigateur

# Emprise de téléchargement (ouest, sud, est, nord), plus large que la commune.
BBOX = (-17.455, 14.645, -17.415, 14.700)

# Version d'Overture Maps figée pour que le résultat soit reproductible.
OVERTURE = "2026-12-16.0"

# Scène Sentinel-2 sans nuage (couleurs réelles, 10 m) et emprise large, en mètres UTM 28N.
SENTINEL = "sentinel-s2-l2a-cogs/28/P/BB/2026/12/S2A_28PBB_20261219_0_L2A"
LARGE = (223000, 1614000, 249400, 1636400)  # toute la presqu'île

# Projection métrique de Dakar.
UTM = "EPSG:32628"

COMMUNE = "Commune de Dakar-Plateau"

# Origine du repère local en mètres (est, nord UTM 28N), au centre de la commune.
ORIGINE = (237600.0, 1622400.0)

# Seuil publié par Google pour 80 % de précision dans la cellule S2 0ed (Dakar).
CONFIANCE_MIN = 0.744

# Présence de bâti (2.5D) à partir de laquelle un pixel est compté comme bâti.
PRESENCE_MIN = 0.5

# Largeurs d'AFFICHAGE par classe, en mètres. Convention de dessin, pas une mesure :
# OSM ne contient presque aucune largeur sur le Plateau.
LARGEURS = {
    "motorway": 14, "trunk": 12, "primary": 11, "secondary": 9, "tertiary": 8,
    "residential": 6, "unclassified": 6, "unknown": 5, "service": 4, "track": 3,
    "pedestrian": 4, "footway": 1.8, "path": 1.5, "steps": 1.8,
}
PIETON = {"pedestrian", "footway", "path", "steps"}
