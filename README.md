# Dakar numérique

Recréer Dakar en 3D à partir de données ouvertes, y circuler, puis simuler le trafic pour tester une décision avant de l'appliquer.

État : **carte 3D** de Dakar et de ses quartiers, avec guidage GPS en vue conducteur, posée sur l'image satellite et le relief de toute la presqu'île. Deux affichages : « Données seules », où ce qui manque reste vide ou neutre, et « Réaliste », qui habille les vrais volumes de façades, matières et arbres plausibles, signalés comme imaginés. Le bouton « Rue » descend à hauteur d'œil. « Itinéraire » calcule un trajet en voiture ou à pied sur toute la presqu'île, avec les sens uniques réels, et le suit au GPS.

## Voir la carte

```bash
cd viewer && python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000. Une connexion est nécessaire (Three.js est chargé depuis un CDN). `donnees.html` montre ce qui manque sur le Plateau.

## Refaire les données

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r pipeline/requirements.txt
python pipeline/01_telecharger.py      # environ 300 Mo dans data/brut
python pipeline/02_preparer.py         # plateau.json et docs/couverture.json
python pipeline/02_preparer.py --tout  # tables de toute l'emprise
python pipeline/03_carte.py            # ville.json, relief.json et images
python pipeline/04_realisme.py         # rues.png, realisme.json (déduit et plausible)
python pipeline/06_reseau.py           # reseau.json : rues, sens uniques, arrêts (OpenStreetMap)
python pipeline/07_quartiers.py        # quartiers/ : bâtiments et arbres hors du centre, dalles de 2 km
python pipeline/05_matieres.py         # matieres.jpg (photos Poly Haven, CC0)
```

## Documents

- [Cahier de départ](docs/cahier.md)
- [Architecture](docs/architecture.md)
- [Couverture et données manquantes](docs/couverture.md)

## Licences des données

Routes et bâtiments : © contributeurs OpenStreetMap (ODbL), redistribués par Overture Maps, avec des lieux Meta (CDLA Permissive 2.0), Google Open Buildings (CC BY 4.0 / ODbL) et Microsoft ML Buildings (ODbL). `plateau.json`, `ville.json` et `reseau.json` en sont des bases dérivées, soumises à l'ODbL.

Image : contient des données Copernicus Sentinel modifiées (2026). Relief : Copernicus DEM, © DLR e.V. 2010-2014 et © Airbus Defence and Space GmbH 2014-2018, fourni par l'Union européenne et l'ESA.

Matières du mode Réaliste : Poly Haven (CC0).
