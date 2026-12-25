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
| Marquages au sol | pointillés des grandes rues à double sens. Les passages piétons sont ceux d'OSM |
| Lampadaires, feux, clôtures, poteaux d'arrêt | place réelle (OSM), forme générique |
| Arbres | un par pixel Sentinel-2 vert (NDVI > 0,3), à 10 m près ; forme et espèce imaginées |
| Hauteur inconnue | un rez-de-chaussée |
| Nuages | effet de rendu |

## Bâtiments publics modelés

`viewer/monuments.js` contient un modèle par bâtiment, construit avec les pièces de `viewer/atelier.js`. Il remplace le volume générique en mode Réaliste ; « Données seules » garde le volume mesuré.

| Partie | Origine |
|---|---|
| Position, emprise, orientation | contours Overture (OSM) |
| Hauteurs | raster Google 2.5D, puis proportions lues sur les photos pour les tours et coupoles, que le raster lisse |
| Façades, couleurs, inscriptions | photographies de Wikimedia Commons, créditées dans chaque modèle et dans « Sources » |
| Parties qu'aucune photo ne montre | déduites des parties visibles |

Aucune photo n'est distribuée avec la carte. Règle : sans photo exploitable, pas de modèle ; le bâtiment garde sa façade imaginée.

Pour en ajouter un : écrire une fonction dans `monuments.js` (x vers la droite de la façade, z vers la rue, mètres) et une ligne dans `MODELES` avec le centre, le cap, les volumes couverts et les crédits.

À vérifier avant une vente : la loi sénégalaise 2008-09 (article 46) limiterait l'usage commercial de l'image d'œuvres récentes placées dans l'espace public. Le Musée des Civilisations noires est concerné. Le Monument de la Renaissance n'est pas modelé.

## Quartiers

`07_quartiers.py` prépare 229 084 bâtiments hors du centre (48 dalles, 6,8 Mo). 89 % ont une hauteur mesurée (Google 2.5D, 2023) ; les autres sont montrés en rez-de-chaussée, hauteur inconnue. Sur 2 968 bâtiments du centre, la lecture à 1 m donne la même hauteur que celle à 0,5 m, à 0,5 m près dans 95 % des cas. `viewer/quartiers.js` ne monte que les blocs proches et retire les lointains.

Bas-côtés sableux, axe et rives des grandes voies sont une convention de dessin. Les pistes non revêtues viennent d'OSM.

## Conduite

`viewer/conduite.js` guide en trois vues (conducteur, suivi, dessus), avec le GPS ou en aperçu ; `viewer/voiture.js` dessine la voiture et le poste de conduite, sans marque.

- La trajectoire suit l'axe de la rue, décalée à droite sur les doubles sens et arrondie dans les virages. Contrôle sur 150 trajets tirés au hasard (1 508 km) : au plus 3,4 m de l'axe.
- Entre deux mesures GPS, la position est prolongée à la vitesse mesurée, 2,5 s au plus. À plus de 45 m du trajet, l'itinéraire est recalculé.
- L'allure de l'aperçu est imaginée : elle n'est jamais présentée comme une durée.
- La limite de vitesse n'apparaît que si OSM la donne.
- La position reste dans l'appareil. Aucun véhicule ni piéton n'est ajouté : il n'existe pas de données de trafic.
- Les ombres sont recalculées tous les 25 m, et la définition baisse seule si l'appareil peine.

## Réseau et itinéraires

`06_reseau.py` coupe les rues aux carrefours et garde ce qu'OpenStreetMap sait : sens uniques, accès, interdictions de tourner, revêtement, limites de vitesse. `viewer/reseau.js` calcule le trajet dans le navigateur (A* sur les couples tronçon + sens) ; aucune position ne part sur un serveur.

- 63 585 tronçons, 3 398 km ouverts aux voitures, dont 3 365 reliés entre eux dans les deux sens.
- Contrôle : 120 trajets tirés au hasard donnent le même coût qu'un Dijkstra indépendant (scipy).
- Sans limite connue (98 % des tronçons), une allure par type de rue sert à préférer les grands axes. Ce n'est pas une mesure : aucune durée n'est affichée.

Ce qui manque pour un guidage professionnel :

| Donnée | État dans OSM | Source possible |
|---|---|---|
| Interdictions de tourner | 8 relevées | relevé terrain, autorité routière |
| Feux | 59 relevés | relevé terrain |
| Limites de vitesse | 954 tronçons | relevé terrain |
| Nombre et largeur des voies | presque rien | relevé terrain, images à 30 cm ou drone |
| Tracé du couloir BRT | très partiel ; 23 stations placées | opérateur |
| Lignes et horaires de bus | aucun jeu ouvert trouvé | CETUD, Dakar Dem Dikk, AFTU |
| Trafic et travaux | rien | mesures GPS, puis calage |
