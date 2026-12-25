"""Réseau de circulation de toute la presqu'île : viewer/data/reseau.json.

Tout vient d'OpenStreetMap par Overture : tracés, sens uniques, accès, interdictions de tourner,
revêtement, arrêts, passages piétons, feux. Rien n'est deviné ; ce qui manque dans OSM manque ici.

troncons : [noeud a, noeud b, classe, drapeaux, nom, vitesse limite ou 0, [x0, y0, dx, dy, …] en décimètres]
drapeaux : 1 voiture a→b, 2 voiture b→a, 4 à pied, 8 accès privé ou réservé aux riverains, 16 pont,
           32 tunnel, 64 non revêtu, 128 dans le grand réseau voiture, 256 dans le grand réseau à pied, 512 réservé aux bus
"""
import collections
import json

import networkx as nx
import numpy as np
import pyarrow.parquet as pq
import shapely
from pyproj import Transformer
from shapely.ops import substring

from config import BRUT, LARGE, ORIGINE, PIETON, PUBLIC, UTM

CLASSES = ["pedestrian", "service", "residential", "tertiary", "secondary", "primary"]
RANG = {"footway": 0, "path": 0, "steps": 0, "pedestrian": 0, "cycleway": 0, "service": 1, "track": 1, "residential": 2,
        "unclassified": 2, "unknown": 2, "tertiary": 3, "secondary": 4, "primary": 5, "trunk": 5, "motorway": 5}
VOITURE = {"car", "motor_vehicle", "vehicle"}
vers = Transformer.from_crs(4326, UTM, always_xy=True).transform
lire = lambda n: pq.read_table(BRUT / f"ville_{n}.parquet").to_pylist()
geom = lambda r: shapely.transform(shapely.from_wkb(r["geometry"]), vers, interleaved=False)
nom = lambda r: (r["names"] or {}).get("primary")
cadre = shapely.box(*LARGE)


def dm(coords):
    p = np.round((np.asarray(coords)[:, :2] - ORIGINE) * 10).astype(int)
    return np.vstack([p[:1], np.diff(p, axis=0)]).ravel().tolist()


def couvre(regle, t):
    e = regle.get("between")
    return not e or e[0] <= t <= e[1]


def acces(r, t):
    """(voiture aller, voiture retour, à pied, privé, bus seul) au point t du segment."""
    c = r["class"]
    v, pied = [c not in PIETON and c != "cycleway"] * 2, c not in ("motorway", "cycleway")
    prive = bus = False
    for a in r["access_restrictions"] or []:
        if not couvre(a, t):
            continue
        w = a["when"] or {}
        if w.get("vehicle") or w.get("during"):
            continue  # gabarit ou horaire : ne concerne pas toutes les voitures
        modes, ok = set(w.get("mode") or []), a["access_type"] != "denied"
        if w.get("using") or w.get("recognized"):
            prive |= ok
            continue
        sens = [0, 1] if not w.get("heading") else [int(w["heading"] == "backward")]
        if modes == {"bus"}:
            bus |= ok
        if not modes or modes & VOITURE:
            for s in sens:
                v[s] = ok if ok or not modes or modes & VOITURE else v[s]
        if (not modes and not w.get("heading")) or "foot" in modes:
            pied = ok
    if c in PIETON and not any("motor_vehicle" in ((a["when"] or {}).get("mode") or []) for a in r["access_restrictions"] or []):
        v = [False, False]
    if bus:
        v = [False, False]
    return v[0], v[1], pied, prive, bus


segments = [r for r in lire("segment") if r["subtype"] == "road" and not (r["road_flags"] and any("is_under_construction" in f["values"] for f in r["road_flags"]))]
usage = collections.Counter(c["connector_id"] for r in segments for c in r["connectors"])
noeuds, noms, troncons, morceaux = {}, {}, [], collections.defaultdict(list)
num = lambda d, k: d.setdefault(k, len(d))
for r in segments:
    g = geom(r)
    cs = sorted(r["connectors"], key=lambda c: c["at"])
    cs = [c for i, c in enumerate(cs) if i in (0, len(cs) - 1) or usage[c["connector_id"]] > 1]
    for a, b in zip(cs, cs[1:]):
        if b["at"] - a["at"] < 1e-9:
            continue
        s = substring(g, a["at"], b["at"], normalized=True)
        if s.length < .05 or not s.intersects(cadre):
            continue
        t = (a["at"] + b["at"]) / 2
        va, vr, pied, prive, bus = acces(r, t)
        etat = {f for x in r["road_flags"] or [] if couvre(x, t) for f in x["values"]}
        sol = next((x["value"] for x in r["road_surface"] or [] if couvre(x, t)), None)
        lim = next((x["max_speed"]["value"] for x in r["speed_limits"] or [] if couvre(x, t) and x["max_speed"] and not (x["when"] or {}).get("heading")), 0)
        d = va | vr << 1 | pied << 2 | prive << 3 | ("is_bridge" in etat) << 4 | ("is_tunnel" in etat) << 5 | (sol in ("unpaved", "dirt", "gravel")) << 6 | bus << 9
        morceaux[r["id"]].append((len(troncons), a["connector_id"], b["connector_id"]))
        troncons.append([num(noeuds, a["connector_id"]), num(noeuds, b["connector_id"]), RANG[r["class"]], d,
                         num(noms, nom(r)) if nom(r) else -1, lim, s])

# Grand réseau : d'où l'on peut aller partout et revenir. Départ et arrivée s'y accrochent.
for bit, sens in ((128, lambda d: (d & 1, d & 2)), (256, lambda d: (d & 4, d & 4))):
    G = nx.DiGraph()
    for a, b, _, d, *_ in troncons:
        s = sens(d)
        if s[0]: G.add_edge(a, b)
        if s[1]: G.add_edge(b, a)
    grand = max(nx.strongly_connected_components(G), key=len)
    for t in troncons:
        if any(sens(t[3])) and t[0] in grand and t[1] in grand:
            t[3] |= bit

# Interdictions de tourner : [tronçon, sens d'arrivée (0 a→b), tronçon interdit, sens]
interdits, perdus = [], 0
for r in segments:
    for i in r["prohibited_transitions"] or []:
        s, h = i["sequence"], (i["when"] or {}).get("heading")
        if len(s) != 1:
            perdus += 1
            continue
        c, avant = s[0]["connector_id"], len(interdits)
        for k, a, b in morceaux[r["id"]]:
            for q, u, v in morceaux[s[0]["segment_id"]]:
                sa, sq = (0 if b == c else 1 if a == c else None), (0 if u == c else 1 if v == c else None)
                if None in (sa, sq) or h and h != ("backward" if sa else "forward") or i["final_heading"] != ("backward" if sq else "forward"):
                    continue
                interdits.append([k, sa, q, sq])
        perdus += len(interdits) == avant

# Équipements
infra = [(r, geom(r)) for r in lire("infrastructure")]
infra = [(r, g) for r, g in infra if g.intersects(cadre)]
lignes = [t[6] for t in troncons]
autos = [i for i, t in enumerate(troncons) if t[2] > 0]
arbre = shapely.STRtree([lignes[i] for i in autos])
xy = lambda p: dm([(p.x, p.y)])


def etiquettes(r):
    return dict(r["source_tags"] or [])


arrets, vus = [], collections.defaultdict(list)
for r, g in infra:
    e, c = etiquettes(r), r["class"]
    reseau = f"{e.get('network', '')} {e.get('operator', '')}".lower()
    if c == "stop_position" and "sunubrt" in reseau and nom(r):
        vus[1, {"Petersen": "Papa Gueye Fall"}.get(nom(r), nom(r))].append(g)  # deux noms pour le même terminus
    elif c == "railway_station":
        vus[2, nom(r).replace("Gare de ", "")].append(g.centroid)
    elif c == "bus_stop":
        qui = "Dakar Dem Dikk" if "dem di" in reseau or "ddd" in reseau else "AFTU (Tata)" if "aftu" in reseau or "tata" in reseau else ""
        arrets.append([nom(r) or "", *xy(g.centroid), 0, qui, e.get("route_ref", "")])
for (genre, n), ps in vus.items():
    assert max(a.distance(b) for a in ps for b in ps) < 700, n
    arrets.append([n, *xy(min(ps, key=lambda a: sum(a.distance(b) for b in ps))), genre, "", ""])  # le point relevé le plus central, pas une moyenne

passages, feux, lampes, clotures = [], [], [], []
for r, g in infra:
    c, e = r["class"], etiquettes(r)
    if c == "crossing":
        k = autos[arbre.nearest(g)]
        l = lignes[k]
        if l.distance(g) > 1:
            continue
        d = l.project(g)
        p, q = l.interpolate(max(0, d - 2)), l.interpolate(min(l.length, d + 2))
        peint = e.get("crossing:markings", "") not in ("", "no") or e.get("crossing") in ("marked", "uncontrolled")
        passages.append([*xy(g), round(np.arctan2(q.y - p.y, q.x - p.x) * 1000), int(peint), troncons[k][2]])
    elif c == "traffic_signals":
        feux.append(xy(g.centroid))
    elif c == "street_lamp":
        lampes.append(xy(g.centroid))
    elif c in ("wall", "fence", "retaining_wall") and g.geom_type != "Point":
        for l in shapely.get_parts(g.boundary if "Polygon" in g.geom_type else g):
            clotures.append(dm(l.simplify(.2).coords))
rails = [dm(geom(r).intersection(cadre).coords) for r in lire("segment") if r["subtype"] == "rail" and geom(r).intersection(cadre).geom_type == "LineString"]

# Adresses de recherche : une rue par quartier quand le même nom revient ailleurs, et les lieux les plus sûrs.
quartiers = [(q[0], q[1] / 10, q[2] / 10) for q in json.loads((PUBLIC / "ville.json").read_text())["quartiers"]]
proche = lambda x, y: min(quartiers, key=lambda q: (q[1] - x) ** 2 + (q[2] - y) ** 2)[0]
par_nom = collections.defaultdict(list)
for t in troncons:
    if t[4] >= 0:
        par_nom[t[4]].append(t[6])
liste, rues = list(noms), []
for k, ls in par_nom.items():
    tampon = shapely.unary_union([l.buffer(150) for l in ls])
    groupes = shapely.get_parts(tampon)
    pris = set()
    for z in sorted(groupes, key=lambda z: -z.area):
        l = max((l for l in ls if l.intersects(z)), key=lambda l: l.length)
        p = l.interpolate(.5, normalized=True)
        x, y = p.x - ORIGINE[0], p.y - ORIGINE[1]
        n = liste[k] if len(groupes) == 1 else f"{liste[k]} ({proche(x, y)})"
        if n not in pris:
            pris.add(n)
            rues.append([n, round(x * 10), round(y * 10)])
lieux = {}
for r in lire("place"):
    if r["confidence"] >= .8 and nom(r) and "closed" not in (r["operating_status"] or "") and geom(r).intersects(cadre):
        lieux.setdefault(nom(r).strip(), [nom(r).strip(), *xy(geom(r))])

f = PUBLIC / "reseau.json"
f.write_text(json.dumps({"noeuds": len(noeuds), "noms": liste, "troncons": [[*t[:6], dm(t[6].coords)] for t in troncons], "interdits": interdits,
                         "arrets": arrets, "passages": passages, "feux": feux, "lampes": lampes, "clotures": clotures, "rails": rails,
                         "rues": rues, "lieux": list(lieux.values())}, ensure_ascii=False, separators=(",", ":")))
n = lambda b: sum(bool(t[3] & b) for t in troncons)
km = lambda b: sum(t[6].length for t in troncons if t[3] & b) / 1000
print(f"reseau.json {f.stat().st_size / 1e6:.1f} Mo ; {len(troncons)} tronçons, {len(noeuds)} noeuds ; voiture {km(3):.0f} km dont grand réseau {km(128):.0f} ; à pied {km(4):.0f} dont {km(256):.0f}")
print(f"sens uniques {sum((t[3] & 3) in (1, 2) for t in troncons)} ; privés {n(8)} ; bus seuls {n(512)} ; non revêtus {n(64)} ; vitesses {sum(t[5] > 0 for t in troncons)} ; interdits {len(interdits)}, perdus {perdus}")
print(f"arrêts {collections.Counter(a[3] for a in arrets)} ; passages {len(passages)} (peints {sum(p[3] for p in passages)}) ; feux {len(feux)} ; lampes {len(lampes)} ; clôtures {len(clotures)} ; rails {len(rails)} ; rues {len(rues)} ; lieux {len(lieux)}")
print([a[0] for a in arrets if a[3]])
