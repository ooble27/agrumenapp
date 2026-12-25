# Architecture

## Vue d'ensemble

```
sources ouvertes ──> pipeline/ (Python) ──> viewer/data/ ──> viewer/ (navigateur)
                          │
                          └── étape 3 : réseau SUMO ──> api/ (FastAPI) ──> viewer/
```

| Dossier | Rôle | Étape |
|---|---|---|
| `pipeline/` | Téléchargement, croisement et contrôle des données | 1, fait |
| `viewer/` | Carte 3D (`index.html`) et état des données (`donnees.html`), sans étape de compilation | 1, fait |
| `docs/` | Cahier, architecture, couverture | 1, fait |
| `viewer/` (conduite) | Véhicule au clavier, collisions : prototype retiré, voir l'historique git | 2 |
| `simulation/` | Réseau SUMO, demande, scénarios avant/après | 3 |
| `api/` | FastAPI et PostGIS : scénarios, résultats | 3 |
| `calage/` | Temps simulés contre temps observés | 4 |

Les dossiers des étapes 2 à 5 ne sont pas créés.

## Choix

**Three.js plutôt que CesiumJS, pour l'instant.** À l'échelle d'un quartier de 5 km², il n'y a besoin ni de globe ni de tuiles, et la conduite (étape 2) demande un contrôle fin de la caméra et des collisions. CesiumJS redevient intéressant à l'étape 5, pour diffuser toute la ville en 3D Tiles. Les données sont indépendantes de l'afficheur, donc ce choix est réversible.

**Pas de PostGIS à l'étape 1.** Moins de 1 Mo de données : des fichiers suffisent. La base sera utile quand il faudra stocker des scénarios et des mesures.

**OpenStreetMap via Overture Maps.** Overture redistribue les routes OSM avec leur identifiant d'origine, conservé dans `plateau.json`. La version est figée dans `pipeline/config.py`. Pour SUMO, il faudra l'extrait OSM natif (interdictions de tourner, feux), à télécharger depuis Geofabrik.

**Repère local en mètres** (UTM 28N, origine dans `config.py`) : directement utilisable par le véhicule et par SUMO.

**Deux affichages, jamais confondus.** « Données seules » : murs gris clair, hauteurs inconnues à plat, arbres d'OSM. « Réaliste » : le même plan habillé de plausible. Aucune enseigne, voiture ou personne n'est inventée.

## Origine de chaque élément affiché

| Élément | Source | Précision |
|---|---|---|
| Sol, mer | Sentinel-2, 19 décembre 2026 | 10 m par pixel |
| Contours | Overture (OSM, Google, Microsoft) | tracés, sauf 2 992 volumes au contour approché |
| Hauteurs | Google 2.5D Temporal 2023 | estimation ; 5 876 volumes sur 23 225 sans hauteur |
| Couleur des toits | Sentinel-2 | moyenne du toit et de ses abords, adoucie |
| Rues | OSM | axes exacts, épaisseur du trait conventionnelle |
| Relief | Copernicus DEM moins le bâti, lissé | estimation, maille de 40 m |
| Lumière | calcul : position du soleil, ciel visible depuis chaque rue | dépend des hauteurs ci-dessus |
| Vagues, reflets | effet de rendu, sur l'eau détectée par Sentinel-2 | simulés |
| Façades | aucune source ouverte trouvée | non affichées en « Données seules » |

## Ce que le mode Réaliste imagine ou déduit

| Élément | Règle |
|---|---|
| Façades, fenêtres, balcons, couleurs de murs | tirées au sort selon la hauteur, fixes d'une visite à l'autre |
| Matières | photos Poly Haven (CC0), pas prises à Dakar |
| Largeur des chaussées, trottoirs | déduites de l'écart entre façades (`04_realisme.py`) |
| Marquages au sol | pointillés et passages piétons aux carrefours des grandes rues |
| Arbres | un par pixel Sentinel-2 vert (NDVI > 0,3), à 10 m près ; forme et espèce imaginées |
| Hauteur inconnue | un rez-de-chaussée |
| Nuages | effet de rendu |
