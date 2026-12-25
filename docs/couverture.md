# Couverture des données : le Plateau

Périmètre : commune de Dakar-Plateau, 5,36 km² de terre, sans Gorée (hors de l'emprise téléchargée). Chiffres bruts régénérés dans [`couverture.json`](couverture.json).

## Routes (OpenStreetMap, décembre 2026)

| Mesure | Valeur |
|---|---|
| Rues | 80,7 km, plus 37 km de voies de service |
| Rues avec un nom | 83 % |
| Rues marquées à sens unique | 43 % |
| Vitesse limite renseignée | 8 % |
| Largeur renseignée | aucune |
| Carrefours reliés au réseau principal | 99,6 % |

Une rue sans indication de sens est supposée à double sens dans OSM. Cela peut aussi être un oubli : à vérifier sur le terrain avant l'étape 3.

## Bâtiments

7 061 empreintes : 4 061 Google, 1 335 OpenStreetMap, 1 262 Microsoft, et 403 bâtiments Google absents d'Overture, ajoutés parce qu'ils passent quatre contrôles (confiance d'au moins 0,744, seuil publié par Google pour 80 % de précision à Dakar ; bâti confirmé par le raster 2.5D ; moins de 20 % de recouvrement ; aucune rue traversée).

**Trous.** Le raster 2.5D de Google voit du bâti à 1 425 endroits sans empreinte, soit 31 ha sur 150 ha détectés, surtout dans le damier dense entre Sandaga et la place de l'Indépendance. Ils sont dessinés en rouge, au sol, sans volume.

**Obstacles pour l'étape 2.** Aucune empreinte ne coupe l'axe d'une rue ; 18 coupent une voie de service.

## Hauteurs

Estimations satellite de 2023 (résolution effective d'environ 4 m). On retient le 75e centile des pixels bâtis de chaque empreinte.

- Hauteur connue pour 69 % des bâtiments, soit 90 % de la surface bâtie.
- 2 166 bâtiments sans hauteur, en majorité petits : posés à plat, en gris. Le marché Sandaga en fait partie.
- Contrôle sur 59 bâtiments dont OSM donne les étages (4 ou plus) : 3,5 m par étage en médiane, ce qui est plausible, mais de 2,6 à 4,6 m du 10e au 90e centile. Bon pour une silhouette, insuffisant pour une mesure.
- Une seule hauteur vient d'OSM.

## Relief

Téléchargé mais **non utilisé**. Copernicus GLO-30 est un modèle de surface à 30 m : il inclut les bâtiments, qui seraient comptés deux fois. L'altitude sous les bâtiments va d'environ 3 à 39 m, donc le sol plat est une vraie simplification.

## À obtenir

1. Empreintes manquantes du damier central (relevé ou contribution OSM).
2. Largeurs de rues et nombre de voies.
3. Contrôle des sens uniques et des interdictions de tourner.
4. Terrain nu précis.
5. Comptages et temps de trajet réels : sans eux, aucune simulation ne sera crédible.
