# Dakar numérique

Recréer Dakar en 3D à partir de données ouvertes, y circuler, puis simuler le trafic pour tester une décision avant de l'appliquer.

État : **étape 1**, carte 3D du Plateau (rues et bâtiments en volumes).

## Voir la carte

```bash
cd viewer && python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000. Une connexion est nécessaire (Three.js est chargé depuis un CDN). Les données préparées sont versionnées dans `viewer/data/plateau.json`.

## Refaire les données

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r pipeline/requirements.txt
python pipeline/01_telecharger.py   # environ 270 Mo dans data/brut
python pipeline/02_preparer.py      # viewer/data/plateau.json et docs/couverture.json
```

## Documents

- [Cahier de départ](docs/cahier.md)
- [Architecture](docs/architecture.md)
- [Couverture et données manquantes](docs/couverture.md)

## Licences des données

Routes et bâtiments : © contributeurs OpenStreetMap (ODbL), redistribués par Overture Maps, avec Google Open Buildings (CC BY 4.0 / ODbL) et Microsoft ML Buildings (ODbL). `plateau.json` en est une base dérivée, soumise à l'ODbL.
