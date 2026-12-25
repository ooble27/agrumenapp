// Ce qui bouge : circulation et passants autour du joueur. Densités inventées,
// sans rapport avec le trafic réel (aucun comptage disponible).
import * as THREE from 'three';
import { alea, choix } from './outils.js';
import * as M from './modeles.js';

const AUTO = new Set(['primary', 'trunk', 'secondary', 'tertiary', 'residential', 'unclassified']);
const POIDS = { trunk: 6, primary: 5, secondary: 4, tertiary: 3, residential: 1, unclassified: 1 };

export function animer(scene, D, W, deco, mobile) {
  const r = alea(77), sorties = new Map();
  const long = (p) => p.reduce((t, q, i) => t + (i ? q.distanceTo(p[i - 1]) : 0), 0);
  D.aretes.forEach((a, i) => {
    a.l = long(a.p); a.auto = AUTO.has(a[3]);
    for (const [n, sens] of [[a[0], 1], [a[1], -1]]) (sorties.get(n) ?? sorties.set(n, []).get(n)).push([i, sens]);
  });
  const peutPrendre = (i, s) => { const a = D.aretes[i]; return a.auto && (!a[4] || a[4] === s) && a[6] >= 4; };
  /** Position à s mètres dans le sens donné, décalée à droite de `o`. */
  const point = (i, sens, s, o, sortie) => {
    const p = D.aretes[i].p, n = p.length; let k = 1, d = 0, A, B, l;
    for (; k < n; k++) { A = sens > 0 ? p[k - 1] : p[n - k]; B = sens > 0 ? p[k] : p[n - 1 - k]; l = A.distanceTo(B); if (d + l >= s || k === n - 1) break; d += l; }
    const dx = (B.x - A.x) / (l || 1), dy = (B.y - A.y) / (l || 1), t = Math.min(s - d, l);
    sortie.x = A.x + dx * t + dy * o; sortie.y = A.y + dy * t - dx * o; sortie.dx = dx; sortie.dy = dy; return sortie;
  };
  const suite = (i, sens) => {
    const a = D.aretes[i], n = sens > 0 ? a[1] : a[0], c = sorties.get(n).filter(([j, s]) => j !== i && peutPrendre(j, s));
    if (!c.length) return null; let t = c.reduce((q, [j]) => q + POIDS[D.aretes[j][3]], 0) * r();
    for (const e of c) if ((t -= POIDS[D.aretes[e[0]][3]]) <= 0) return e; return c[0];
  };

  // --- Véhicules ---
  const N = mobile ? 26 : 54, cr = M.carRapide(), autos = [];
  const types = [[deco.gb, deco.peinture, 0.34, 2.2], [deco.gt, deco.peinture, 0.4, 2.2], [deco.gq, deco.peinture, 0.14, 2.4], [cr.geo, cr.mat, 0.12, 3]];
  const feux = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.1, 0.06), new THREE.MeshBasicMaterial({ color: '#ffe9b0' }), N); feux.frustumCulled = false; feux.visible = false; scene.add(feux);
  types.forEach(([g, m, part, demi], t) => {
    const n = Math.max(2, Math.round(N * part)), o = new THREE.InstancedMesh(g, m, n); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; scene.add(o);
    for (let k = 0; k < n; k++) { if (t < 3) o.setColorAt(k, new THREE.Color(t === 1 ? '#f2bd14' : choix(r, deco.tons))); if (autos.length < N) autos.push({ o, k, demi, i: -1, sens: 1, s: 0, v: 0, a: 0, x: 0, y: -9e3, dx: 1, dy: 0, attente: 0, vmax: 7 + r() * 4 }); else o.setMatrixAt(k, new THREE.Matrix4().makeTranslation(0, -90, 0)); }
  });
  const routes = D.aretes.map((a, i) => [a, i]).filter(([a]) => a.auto && a[6] >= 4 && a.l > 18);
  const naitre = (v, j, pres) => {
    for (let e = 0; e < 40; e++) {
      const [a, i] = choix(r, routes), m = a.p[a.p.length >> 1], d = Math.hypot(m.x - j.x, m.y - j.y);
      if (d > 330 || d < (pres ? 25 : 130)) continue;
      const sens = a[4] || (r() < 0.5 ? 1 : -1), s = r() * a.l; point(i, sens, s, 0, tmp);
      if (autos.some((w) => w !== v && Math.hypot(w.x - tmp.x, w.y - tmp.y) < 11)) continue;
      Object.assign(v, { i, sens, s, v: 4, attente: 0 }); point(i, sens, s, a[4] ? 0 : a[6] / 4, tmp); v.x = tmp.x; v.y = tmp.y; v.dx = tmp.dx; v.dy = tmp.dy; v.a = Math.atan2(tmp.dx, -tmp.dy); return;
    }
    v.i = -1; v.y = -9e3;
  };
  const tmp = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), un = new THREE.Vector3(1, 1, 1), p3 = new THREE.Vector3();

  function rouler(dt, j) {
    for (const v of autos) {
      if (v.i < 0 || Math.hypot(v.x - j.x, v.y - j.y) > 380) { naitre(v, j, false); }
      if (v.i >= 0) {
        const a = D.aretes[v.i]; let cible = v.vmax * (a[6] < 6 ? 0.62 : 1), gene = false;
        if (a.l - v.s < 14) cible = Math.min(cible, 4.2);
        const regarder = (x, y, demi) => { const X = x - v.x, Y2 = y - v.y, av = X * v.dx + Y2 * v.dy, la = Math.abs(X * v.dy - Y2 * v.dx), ec = av - v.demi - demi; if (av > 0 && la < 1.7 && ec < 9) { cible = Math.min(cible, Math.max(0, (ec - 1.6) * 0.9)); gene = true; } };
        regarder(j.x, j.y, 0.9);
        if (v.attente < 5) for (const w of autos) if (w !== v && w.i >= 0 && Math.abs(w.x - v.x) < 16 && Math.abs(w.y - v.y) < 16) regarder(w.x, w.y, w.demi);
        v.attente = gene && v.v < 0.4 ? v.attente + dt : v.attente > 5 ? (v.attente > 8 ? 0 : v.attente + dt) : 0;
        v.v += Math.max(-9 * dt, Math.min(2.6 * dt, cible - v.v)); v.s += v.v * dt;
        if (v.s >= a.l) { const n = suite(v.i, v.sens); if (n) { v.s -= a.l; [v.i, v.sens] = n; } else naitre(v, j, false); }
        if (v.i >= 0) {
          const b = D.aretes[v.i]; point(v.i, v.sens, v.s, b[4] ? 0 : Math.min(b[6] / 4, 2.6), tmp);
          const k = 1 - Math.exp(-dt * Math.max(2.2, v.v * 0.75)); v.x += (tmp.x - v.x) * k; v.y += (tmp.y - v.y) * k;
          let da = Math.atan2(tmp.dx, -tmp.dy) - v.a; da = Math.atan2(Math.sin(da), Math.cos(da)); v.a += da * (1 - Math.exp(-dt * 3.4 * Math.min(1, v.v / 3))); v.dx = Math.sin(v.a); v.dy = -Math.cos(v.a);
        }
      }
      v.o.setMatrixAt(v.k, m4.compose(p3.set(v.x, 0.06, -v.y), q.setFromAxisAngle(Y, v.a), un)); v.o.instanceMatrix.needsUpdate = true;
    }
    if (feux.visible) { autos.forEach((v, i) => feux.setMatrixAt(i, m4.compose(p3.set(v.x + v.dx * (v.demi + 0.02), 0.74, -v.y - v.dy * (v.demi + 0.02)), q.setFromAxisAngle(Y, v.a), un))); feux.instanceMatrix.needsUpdate = true; }
  }

  // --- Passants ---
  const P = mobile ? 40 : 90, g = M.passant(), mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const piece = (geo, n) => { const o = new THREE.InstancedMesh(geo, mat, n); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; scene.add(o); return o; };
  const pc = { robe: piece(g.robe, P), buste: piece(g.buste, P), tete: piece(g.tete, P), coiffe: piece(g.coiffe, P), jambe: piece(g.jambe, P * 2), bras: piece(g.bras, P * 2) };
  const tissus = ['#f4efe2', '#2f6db3', '#e0a21c', '#8d2f6b', '#1f8a70', '#d9532c', '#5b3a8c', '#c7d9e8', '#b3262e', '#26384f', '#f0d9a0', '#3c7f3a'], peaux = ['#3b2418', '#4a2d1d', '#5a3825', '#2f1c13'], pantalons = ['#26303f', '#3a3a3a', '#59483a', '#8c8571'];
  const gens = Array.from({ length: P }, (_, k) => {
    const robe = r() < 0.5, c = new THREE.Color(choix(r, tissus)), peau = new THREE.Color(choix(r, peaux));
    pc.robe.setColorAt(k, c); pc.buste.setColorAt(k, c); pc.tete.setColorAt(k, peau); pc.coiffe.setColorAt(k, robe && r() < 0.6 ? c : new THREE.Color(r() < 0.8 ? '#14100e' : '#f2ede0'));
    for (const s of [0, 1]) { pc.jambe.setColorAt(k * 2 + s, robe ? peau : new THREE.Color(choix(r, pantalons))); pc.bras.setColorAt(k * 2 + s, robe ? c : peau); }
    return { robe, t: 0.93 + r() * 0.14, i: -1, sens: 1, s: 0, cote: 1, ph: r() * 6, v: 0.9 + r() * 0.6, x: 0, y: -9e3, a: 0, ec: 0 };
  });
  const trottoirs = routes.filter(([a]) => a[3] !== 'trunk');
  const placer = (h, j, pres) => {
    for (let e = 0; e < 30; e++) {
      const [a, i] = choix(r, trottoirs), m = a.p[a.p.length >> 1], d = Math.hypot(m.x - j.x, m.y - j.y); if (d > 170 || (!pres && d < 55)) continue;
      h.i = i; h.sens = r() < 0.5 ? 1 : -1; h.cote = r() < 0.5 ? 1 : -1; h.s = r() * a.l; h.ec = 0.7 + r() * 1.1; h.x = -1e9; return;
    } h.i = -1;
  };
  const e = new THREE.Euler(), corps = new THREE.Matrix4(), loc = new THREE.Matrix4(), cache = new THREE.Matrix4().makeScale(0, 0, 0);
  function marcher(dt, j) {
    gens.forEach((h, k) => {
      if (h.i < 0 || (h.x > -1e8 && Math.hypot(h.x - j.x, h.y - j.y) > 190)) placer(h, j, false);
      const cacher = () => { for (const n of ['robe', 'buste', 'tete', 'coiffe']) pc[n].setMatrixAt(k, cache); for (const s of [0, 1]) { pc.jambe.setMatrixAt(k * 2 + s, cache); pc.bras.setMatrixAt(k * 2 + s, cache); } };
      if (h.i < 0) return cacher();
      const a = D.aretes[h.i]; h.s += h.v * dt; if (h.s > a.l) { h.s = a.l; h.sens *= -1; h.cote *= -1; h.s = 0; }
      point(h.i, h.sens, h.s, h.cote * (a[6] / 2 + h.ec), tmp);
      if (h.x < -1e8) { h.x = tmp.x; h.y = tmp.y; h.a = Math.atan2(tmp.dx, -tmp.dy); }
      // Contourne murs, poteaux et étals.
      let X = tmp.x, Yy = tmp.y;
      for (const o of deco.obstacles.autour(h.x, h.y, 1.6)) { const dx = h.x - o[0], dy = h.y - o[1], d = Math.hypot(dx, dy) || 1, m = o[2] + 0.45; if (d < m) { X += (dx / d) * (m - d) * 4; Yy += (dy / d) * (m - d) * 4; } }
      const f = 1 - Math.exp(-dt * 2.5), ax = h.x, ay = h.y; h.x += (X - h.x) * f; h.y += (Yy - h.y) * f;
      const bx = j.x - h.x, by = j.y - h.y, bd = Math.hypot(bx, by); if (bd < 1.1) { h.x -= (bx / (bd || 1)) * (1.1 - bd); h.y -= (by / (bd || 1)) * (1.1 - bd); }
      if (W.dans(h.x, h.y)) { h.x = ax; h.y = ay; if (W.dans(ax, ay)) { h.i = -1; return cacher(); } }
      let da = Math.atan2(tmp.dx, -tmp.dy) - h.a; da = Math.atan2(Math.sin(da), Math.cos(da)); h.a += da * Math.min(1, dt * 5);
      h.ph += dt * h.v * 4.6; const b = Math.sin(h.ph) * 0.5, sol = deco.bord(h.x, h.y) > 0 ? 0.19 : 0.06;
      corps.compose(p3.set(h.x, sol + Math.abs(Math.cos(h.ph)) * 0.025, -h.y), q.setFromAxisAngle(Y, h.a), un).scale(p3.set(h.t, h.t, h.t));
      pc.robe.setMatrixAt(k, h.robe ? corps : cache); pc.buste.setMatrixAt(k, h.robe ? cache : corps); pc.tete.setMatrixAt(k, corps); pc.coiffe.setMatrixAt(k, corps);
      for (const s of [0, 1]) {
        const g = s ? 1 : -1, am = h.robe ? 0.5 : 1;
        loc.makeRotationFromEuler(e.set(b * g * am, 0, 0)).setPosition(g * 0.09, 0.86, 0); pc.jambe.setMatrixAt(k * 2 + s, loc.premultiply(corps));
        loc.makeRotationFromEuler(e.set(-b * g * 0.7, 0, g * 0.12)).setPosition(g * 0.215, 1.38, 0); pc.bras.setMatrixAt(k * 2 + s, loc.premultiply(corps));
      }
    });
    for (const n in pc) pc[n].instanceMatrix.needsUpdate = true;
  }
  return {
    autos, gens, sorties, point, peutPrendre,
    peupler(j) { autos.forEach((v) => { v.i = -1; v.y = -9e3; }); autos.forEach((v) => naitre(v, j, true)); gens.forEach((h) => placer(h, j, true)); },
    avancer(dt, j) { rouler(dt, j); marcher(dt, j); },
    nuit(k) { feux.visible = k > 0.2; },
  };
}
