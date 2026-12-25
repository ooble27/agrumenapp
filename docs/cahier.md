# Dakar numérique : cahier de départ pour Claude Code

## Vision
Recréer Dakar en 3D à partir de données ouvertes, y circuler avec un véhicule virtuel (vélo, moto, voiture, bus), puis simuler le trafic pour aider les entreprises de transport et les autorités à tester une décision avant de l'appliquer.

## Clients visés (à valider)
- Opérateurs de transport et de bus
- CETUD (autorité des transports de Dakar, qui dispose déjà d'un modèle de transport multimodal : proposer un complément)
- Entreprises de livraison et de logistique
- Entreprises de travaux (effet d'une déviation)

## Questions auxquelles le produit doit répondre
- Si je ferme cette rue, où va le trafic et combien de temps perd-on ?
- Quel trajet est le plus rapide à 8 h ?
- Où placer un arrêt ou un dépôt ?

## Données
| Besoin | Source | Remarque |
|---|---|---|
| Routes, sens uniques, carrefours | OpenStreetMap | Licence ODbL, à corriger sur le terrain |
| Bâtiments et hauteurs | Google Open Buildings (empreintes et 2.5D Temporal) | Données ouvertes ; hauteurs estimées, résolution d'environ 4 m, jusqu'en 2023 |
| Relief | Copernicus DEM | Vérifier la précision en ville |
| Trafic réel | Comptages, GPS de flottes partenaires | À obtenir : sans elles, la simulation n'est pas crédible |

Ne pas extraire de géométrie ni analyser les images de Google Maps ou des tuiles 3D de Google : leurs conditions l'interdisent.

## Outils proposés
- Préparation des données : Python, GeoPandas
- Base : PostgreSQL avec PostGIS
- Affichage 3D dans le navigateur : CesiumJS (comparer avec Three.js)
- Trafic : SUMO (simulateur libre)
- API : FastAPI

## Étapes (un seul quartier d'abord : le Plateau)
1. Carte 3D du quartier : routes et bâtiments en volumes. Réussi si on reconnaît les rues.
2. Véhicule pilotable au clavier, qui suit les routes. Réussi s'il roule sans traverser les bâtiments.
3. Trafic simulé avec SUMO, fermeture de rue et comparaison avant/après.
4. Calage avec des mesures réelles : temps de trajet simulés contre temps observés.
5. Extension à d'autres quartiers, puis à Dakar.

## Limites assumées
- La première version montre des volumes, pas les façades réelles. Le réalisme demandera des photos ou vidéos prises sur place.
- Aucun chiffre de trafic n'est présenté comme fiable avant le calage.
- Protéger les données GPS : anonymisation et accord des partenaires.

## Première demande à Claude Code
« Lis ce cahier. Propose l'architecture et la structure du dépôt, puis réalise seulement l'étape 1 pour le Plateau : télécharge les routes d'OpenStreetMap et les bâtiments ouverts, vérifie leur couverture, et affiche-les en 3D dans le navigateur. Signale les données manquantes au lieu de les inventer. Arrête-toi et montre-moi le résultat avant l'étape 2. »
