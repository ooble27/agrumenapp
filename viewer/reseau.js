// Réseau de circulation : calcul d'itinéraire et consignes, sans dépendance ni serveur.
export const VOITURE = 1, PIED = 2;
const GRAND = { [VOITURE]: 128, [PIED]: 256 };
// Vitesses servant SEULEMENT à préférer les grands axes quand OSM ne donne pas de limite. Jamais affichées.
const ALLURE = [5, 15, 25, 35, 45, 60];
const PAS = 60;
/** Largeurs d'affichage des chaussées par classe, en mètres. */
export const LARG = [2.2, 4, 5.5, 7, 9, 11];

/** WGS84 → repère local en mètres (UTM 28N moins l'origine). */
export function versLocal(lat, lon, origine = [237600, 1622400]) {
  const r = Math.PI / 180, a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), ep = e2 / (1 - e2), p = lat * r;
  const s = Math.sin(p), c = Math.cos(p), t = Math.tan(p) ** 2, C = ep * c * c, A = c * (lon + 15) * r, N = a / Math.sqrt(1 - e2 * s * s);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - 35 * e2 ** 3 / 3072 * Math.sin(6 * p));
  const x = .9996 * N * (A + (1 - t + C) * A ** 3 / 6 + (5 - 18 * t + t * t + 72 * C - 58 * ep) * A ** 5 / 120) + 5e5;
  const y = .9996 * (M + N * Math.sqrt(t) * (A * A / 2 + (5 - t + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * t + t * t + 600 * C - 330 * ep) * A ** 6 / 720));
  return [x - origine[0], y - origine[1]];
}

export class Reseau {
  constructor(d) {
    this.d = d; this.t = d.troncons.map(([a, b, cls, dr, nom, vit, c]) => {
      const p = []; let x = 0, y = 0, l = 0;
      for (let i = 0; i < c.length; i += 2) { x += c[i]; y += c[i + 1]; if (i) l += Math.hypot(c[i], c[i + 1]) / 10; p.push([x / 10, y / 10]); }
      return { a, b, cls, dr, nom: nom < 0 ? '' : d.noms[nom], vit, p, l };
    });
    // Un état = un tronçon et son sens (2k : a→b ; 2k+1 : b→a).
    this.sort = Array.from({ length: d.noeuds }, () => []);
    this.t.forEach((t, k) => { this.sort[t.a].push(2 * k); this.sort[t.b].push(2 * k + 1); });
    this.interdit = new Set(d.interdits.map(([k, s, q, u]) => (2 * k + s) + '>' + (2 * q + u)));
    this.grille = new Map();
    this.t.forEach((t, k) => { for (let i = 1; i < t.p.length; i++) { const [a, b] = [t.p[i - 1], t.p[i]];
      for (let x = Math.floor(Math.min(a[0], b[0]) / PAS); x <= Math.floor(Math.max(a[0], b[0]) / PAS); x++) for (let y = Math.floor(Math.min(a[1], b[1]) / PAS); y <= Math.floor(Math.max(a[1], b[1]) / PAS); y++) { const c = x * 1e4 + y; (this.grille.get(c) ?? this.grille.set(c, []).get(c)).push(k, i); } } });
  }

  /** Point le plus proche sur un tronçon accepté. */
  proche(x, y, max, ok) {
    let m = null, d = max; const gx = Math.floor(x / PAS), gy = Math.floor(y / PAS);
    for (let n = 0; n <= Math.ceil(max / PAS) && (n - 1) * PAS < d; n++) for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j += Math.abs(i) === n || !n ? 1 : 2 * n) {
      const c = this.grille.get((gx + i) * 1e4 + gy + j); if (!c) continue;
      for (let q = 0; q < c.length; q += 2) {
        const t = this.t[c[q]]; if (!ok(t)) continue;
        const a = t.p[c[q + 1] - 1], b = t.p[c[q + 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, u = l ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
        const px = a[0] + dx * u, py = a[1] + dy * u, e = Math.hypot(px - x, py - y);
        if (e < d) { d = e; m = { k: c[q], i: c[q + 1], x: px, y: py, d: e, cap: Math.atan2(dx, dy), t }; }
      }
    }
    if (m) { let s = 0; for (let i = 1; i < m.i; i++) s += Math.hypot(m.t.p[i][0] - m.t.p[i - 1][0], m.t.p[i][1] - m.t.p[i - 1][1]); const a = m.t.p[m.i - 1]; m.s = Math.min(m.t.l, s + Math.hypot(m.x - a[0], m.y - a[1])); }
    return m;
  }
  accrocher(x, y, mode) { return this.proche(x, y, 1500, (t) => t.dr & GRAND[mode]); }

  permis(e, mode) { const d = this.t[e >> 1].dr; return mode === PIED ? d & 4 : d & (e & 1 ? 2 : 1); }
  cout(e, mode) { // secondes à vide, pour comparer des chemins entre eux
    const t = this.t[e >> 1]; if (mode === PIED) return 1;
    return 3.6 / (t.vit || ALLURE[t.cls]) / (t.dr & 64 && !t.vit ? .7 : 1) * (t.dr & 8 ? 6 : 1);
  }

  /** a, b : points accrochés. Renvoie {points, longueur, etapes, etats} ou null. */
  itineraire(a, b, mode) {
    const T = this.t, vmax = mode === PIED ? 1 : 3.6 / 120, but = [b.x, b.y], g = new Map(), avant = new Map(), clos = new Set(), tas = [];
    const h = (n) => vmax * Math.hypot(n[0] - but[0], n[1] - but[1]), fin = (e) => { const t = T[e >> 1]; return e & 1 ? t.p[0] : t.p[t.p.length - 1]; };
    const mettre = (f, e) => { let i = tas.push([f, e]) - 1; while (i) { const q = i - 1 >> 1; if (tas[q][0] <= tas[i][0]) break; [tas[q], tas[i]] = [tas[i], tas[q]]; i = q; } };
    const ote = () => { const r = tas[0], z = tas.pop(); if (tas.length) { tas[0] = z; let i = 0; for (;;) { let q = 2 * i + 1; if (q >= tas.length) break; if (q + 1 < tas.length && tas[q + 1][0] < tas[q][0]) q++; if (tas[i][0] <= tas[q][0]) break; [tas[q], tas[i]] = [tas[i], tas[q]]; i = q; } } return r; };
    const ARR = -1; let arr = Infinity, dernier = null;
    const arrivee = (e, c0, de) => { // le but est sur ce tronçon : coût jusqu'à lui
      if (e >> 1 !== b.k) return; const s = e & 1 ? T[b.k].l - b.s : b.s; if (s < de) return;
      const c = c0 + (s - de) * this.cout(e, mode); if (c < arr) { arr = c; dernier = e; mettre(c, ARR); }
    };
    for (const e of [2 * a.k, 2 * a.k + 1]) if (this.permis(e, mode)) {
      const s = e & 1 ? T[a.k].l - a.s : a.s; const c = (T[a.k].l - s) * this.cout(e, mode); arrivee(e, 0, s);
      g.set(e, c); avant.set(e, null); mettre(c + h(fin(e)), e);
    }
    const direct = arr; let boucle = false;
    while (tas.length) {
      const [f, e] = ote(); if (e === ARR) { if (f <= arr) break; continue; }
      if (clos.has(e)) continue; clos.add(e);
      const t = T[e >> 1], n = e & 1 ? t.a : t.b, c0 = g.get(e); let suite = this.sort[n].filter((q) => q !== (e ^ 1) && this.permis(q, mode) && !this.interdit.has(e + '>' + q));
      if (!suite.length && this.permis(e ^ 1, mode)) suite = [e ^ 1]; // demi-tour seulement au fond d'une impasse
      for (const q of suite) {
        const w = this.cout(q, mode), v = arr; arrivee(q, c0, 0); if (arr < v) { avant.set('fin', e); boucle = true; }
        const c = c0 + T[q >> 1].l * w; if (c < (g.get(q) ?? Infinity) && !clos.has(q)) { g.set(q, c); avant.set(q, e); mettre(c + h(fin(q)), q); }
      }
    }
    if (arr === Infinity) return null;
    const etats = [dernier]; if (boucle && arr < direct) for (let e = avant.get('fin'); e !== null && e !== undefined; e = avant.get(e)) etats.unshift(e);
    return this.decrire(etats, a, b);
  }

  decrire(etats, a, b) {
    const T = this.t, pts = [], bouts = [];
    etats.forEach((e, n) => {
      const t = T[e >> 1], s0 = n ? 0 : e & 1 ? t.l - a.s : a.s, s1 = n < etats.length - 1 ? t.l : e & 1 ? t.l - b.s : b.s, p = coupe(e & 1 ? [...t.p].reverse() : t.p, s0, s1);
      bouts.push(p); for (const q of p) { const z = pts[pts.length - 1]; if (!z || Math.hypot(z[0] - q[0], z[1] - q[1]) > .05) pts.push(q); }
    });
    const etapes = [], voies = []; let parcouru = 0; // voies : le tronçon suivi à chaque abscisse
    etats.forEach((e, n) => {
      const t = T[e >> 1], l = longueur(bouts[n]), der = etapes[etapes.length - 1];
      if (!n) etapes.push({ geste: 'depart', nom: t.nom, l, a: 0, cls: t.cls });
      else {
        const u = capDe([...bouts[n - 1]].reverse(), true), v = capDe(bouts[n]), ang = Math.atan2(Math.sin(v - u), Math.cos(v - u)) * 180 / Math.PI, abs = Math.abs(ang);
        const noeud = etats[n - 1] & 1 ? T[etats[n - 1] >> 1].a : T[etats[n - 1] >> 1].b, choix = this.sort[noeud].length > 2;
        if ((abs > 38 && choix) || abs > 150 || (t.nom && t.nom !== der.nom && choix)) etapes.push({ geste: geste(ang), nom: t.nom, l, a: parcouru, cls: t.cls });
        else { der.l += l; der.nom ||= t.nom; }
      }
      voies.push({ a: parcouru, l, cls: t.cls, dr: t.dr, vit: t.vit, nom: t.nom }); parcouru += l;
    });
    // Un carrefour dessiné en plusieurs petits bouts ne fait qu'une consigne : celle de la rue où l'on débouche.
    for (let i = 1; i < etapes.length - 1; i++) while (i < etapes.length - 1 && etapes[i].l < 25 && (!etapes[i].nom || etapes[i].nom === etapes[i + 1].nom)) {
      const [x, y] = [etapes[i], etapes[i + 1]], u = placer(pts, Math.max(0, x.a - 20)).cap, v = placer(pts, y.a + 2).cap;
      etapes.splice(i, 2, { ...y, a: x.a, l: x.l + y.l, geste: geste(Math.atan2(Math.sin(v - u), Math.cos(v - u)) * 180 / Math.PI) });
    }
    return { points: pts, longueur: parcouru, etapes, etats, voies };
  }
}
/** Manœuvre pour un angle en degrés, positif vers la droite. */
const geste = (a) => { const b = Math.abs(a); return b > 150 ? 'demi-tour' : b < 25 ? 'droit' : (b < 50 ? 'serre-' : '') + (a > 0 ? 'droite' : 'gauche'); };
const longueur = (p) => p.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
/** Portion d'une ligne entre deux abscisses. */
function coupe(p, s0, s1) {
  const r = [], L = longueur(p); let s = 0; s0 = Math.min(Math.max(0, s0), L - 1e-6); s1 = Math.max(s0, s1);
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), pt = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    if (l && s + l > s0 && s <= s1) { if (!r.length) r.push(pt(Math.max(0, s0 - s) / l)); r.push(pt(Math.min(1, (s1 - s) / l))); }
    s += l;
  }
  return r.length ? r : [p[0], p[0]];
}
/** Cap d'une ligne sur ses 15 premiers mètres. `inverse` : cap d'arrivée quand la ligne est donnée à rebours. */
function capDe(p, inverse = false) {
  const q = coupe(p, 0, 15), a = q[0], b = q[q.length - 1]; return inverse ? Math.atan2(a[0] - b[0], a[1] - b[1]) : Math.atan2(b[0] - a[0], b[1] - a[1]);
}
/** Avancement le long d'un tracé : {s, d (écart), x, y, cap}. */
export function situer(points, x, y, pres = null) { // pres : abscisse attendue, pour départager deux passages dans la même rue
  let m = { d: Infinity }, s = 0, mieux = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), u = l ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / l / l)) : 0, px = a[0] + dx * u, py = a[1] + dy * u, d = Math.hypot(px - x, py - y);
    const e = d + (pres === null ? 0 : Math.min(60, Math.abs(s + l * u - pres) * .05)); if (e < mieux) mieux = e, m = { d, s: s + l * u, x: px, y: py, cap: Math.atan2(dx, dy) }; s += l;
  }
  return m;
}
/** Position à l'abscisse s, avec un cap lissé. */
export function placer(points, s) {
  const p = coupe(points, s, s + 25), a = p[0], b = p[p.length - 1]; return { x: a[0], y: a[1], cap: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}
const m = (l) => l < 1000 ? `${Math.max(10, Math.round(l / 10) * 10)} m` : `${(l / 1000).toFixed(1).replace('.', ',')} km`;
export { m as distance };
const GESTES = { depart: 'Partez', droit: 'Continuez', droite: 'Tournez à droite', gauche: 'Tournez à gauche', 'serre-droite': 'Serrez à droite', 'serre-gauche': 'Serrez à gauche', 'demi-tour': 'Faites demi-tour' };
export const consigne = (e) => `${GESTES[e.geste]}${e.nom ? ` sur ${e.nom}` : ''}`;
