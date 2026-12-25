// Décor posé une fois : arbres, éclairage, balcons, enseignes, étals, voitures garées.
// Hors arbres d'OSM, tout ce qui suit est une évocation, pas un relevé.
import * as THREE from 'three';
import { alea, choix, greffer, Grille } from './outils.js';
import * as M from './modeles.js';
import { U } from './monde.js';

const AXE = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), ps = new THREE.Vector3(), ec = new THREE.Vector3(1, 1, 1);
export const mat4 = (x, y, z, a, s = 1, sy = s) => m4.compose(ps.set(x, y, z), qt.setFromAxisAngle(AXE, a), ec.set(s, sy, s));

/** Instances réparties en dalles de 160 m, masquées au-delà de `portee`. */
export class Semis {
  constructor(scene) { this.scene = scene; this.l = []; this.d = []; }
  semer(geo, mat, liste, portee, ombre = true) {
    const t = new Map();
    for (const i of liste) { const k = Math.floor(i.x / 160) + ',' + Math.floor(i.z / 160); (t.get(k) ?? t.set(k, []).get(k)).push(i); }
    for (const l of t.values()) {
      const g = l[0].extra === undefined ? geo : geo.clone(), o = new THREE.InstancedMesh(g, mat, l.length);
      l.forEach((i, n) => { if (i.m) o.setMatrixAt(n, i.m); else o.setMatrixAt(n, mat4(i.x, i.y ?? 0, i.z, i.a ?? 0, i.s ?? 1, i.sy ?? i.s ?? 1)); if (i.c) o.setColorAt(n, new THREE.Color(i.c)); });
      if (l[0].extra !== undefined) g.setAttribute('aCase', new THREE.InstancedBufferAttribute(new Float32Array(l.map((i) => i.extra)), 1));
      o.castShadow = ombre; o.receiveShadow = true; o.computeBoundingSphere(); this.scene.add(o); this.d.push([o, o.boundingSphere.center, o.boundingSphere.radius, portee]);
    }
  }
  voir(c, k = 1) { for (const [o, p, r, d] of this.d) o.visible = Math.hypot(p.x - c.x, p.z - c.z) - r < d * k && c.y < d * k; }
}

const ENSEIGNES = ['BOUTIQUE', 'COIFFURE', 'TAILLEUR', 'PHARMACIE', 'DIBITERIE', 'RESTAURANT', 'QUINCAILLERIE', 'TISSUS WAX', 'TÉLÉPHONIE', 'BOULANGERIE', 'LIBRAIRIE', 'PRESSING', 'CAFÉ TOUBA', 'OPTIQUE', 'ALIMENTATION', 'COUTURE', 'IMPRIMERIE', 'BIJOUTERIE', 'CHAUSSURES', 'TRANSFERT', 'GALERIE', 'FRUITS', 'POISSONNERIE', 'MULTISERVICES'];
function atlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  const f = [['#0f6b46', '#fff'], ['#c9281c', '#fff'], ['#f3c21b', '#1a1a1a'], ['#1b4f9c', '#fff'], ['#f5f1e6', '#a3231a'], ['#e8762c', '#fff'], ['#222', '#f3c21b'], ['#f5f1e6', '#17466e']];
  ENSEIGNES.forEach((t, i) => {
    const X = (i % 3) * 341, Y = Math.floor(i / 3) * 128, [a, b] = f[(i * 5 + 1) % 8]; x.fillStyle = a; x.fillRect(X, Y, 341, 128); x.strokeStyle = b; x.lineWidth = 4; x.strokeRect(X + 8, Y + 8, 325, 112);
    x.fillStyle = b; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = 58; do x.font = `600 ${s--}px Outfit,Arial,sans-serif`; while (x.measureText(t).width > 295); x.fillText(t, X + 170, Y + 66);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Cercles à ne pas traverser : [x, y, rayon]. */
export class Obstacles extends Grille {
  push(o) { this.poser(o[0], o[1], o[0], o[1], o); }
  pres(x, y, d) { for (const q of this.autour(x, y, d)) if (Math.abs(q[0] - x) < d && Math.abs(q[1] - y) < d) return true; return false; }
}

export function decorer(scene, D, W) {
  const S = new Semis(scene), r = alea(2026), obstacles = new Obstacles(), lampes = [];
  const T = 0.19; // hauteur de trottoir
  const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const libre = (x, y, d) => { if (W.dans(x, y)) return false; for (const s of W.murs.autour(x, y, d)) { const dx = s[2] - s[0], dy = s[3] - s[1], l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((x - s[0]) * dx + (y - s[1]) * dy) / l)) : 0; if (Math.hypot(s[0] + dx * t - x, s[1] + dy * t - y) < d) return false; } return true; };
  /** Distance au bord de la chaussée la plus proche (négative = sur la chaussée). */
  const bord = (x, y) => { let m = 99; for (const s of W.rues.autour(x, y, 12)) { const a = D.aretes[s[4]]; if (W.pietonnes.has(a[3])) continue; const dx = s[2] - s[0], dy = s[3] - s[1], l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((x - s[0]) * dx + (y - s[1]) * dy) / l)) : 0; m = Math.min(m, Math.hypot(s[0] + dx * t - x, s[1] + dy * t - y) - a[6] / 2); } return m; };
  /** Parcourt un tronçon : rappelle f(x, y, dx, dy) tous les `pas` mètres. */
  const longer = (a, pas, marge, f) => { let s = 0; const tot = a.p.reduce((t, q, i) => t + (i ? q.distanceTo(a.p[i - 1]) : 0), 0); let cible = marge; for (let i = 1; i < a.p.length; i++) { const l = a.p[i].distanceTo(a.p[i - 1]); if (!l) continue; const dx = (a.p[i].x - a.p[i - 1].x) / l, dy = (a.p[i].y - a.p[i - 1].y) / l; for (; cible < s + l && cible < tot - marge; cible += pas) f(a.p[i - 1].x + dx * (cible - s), a.p[i - 1].y + dy * (cible - s), dx, dy); s += l; } };

  // Arbres : positions OSM d'abord, puis alignements évoqués le long des avenues et dans les jardins.
  const arbres = [], palmiers = [];
  const planter = (x, y, k) => { (k ? palmiers : arbres).push({ x, y: 0, z: -y, a: r() * 6.28, s: 0.8 + r() * 0.5 }); obstacles.push([x, y, 0.3]); };
  for (let i = 0; i < D.arbres.length; i += 2) planter(D.arbres[i] / 10, D.arbres[i + 1] / 10, false);
  const nReels = arbres.length;
  for (const a of D.aretes) {
    if (!['primary', 'trunk', 'secondary', 'tertiary', 'residential'].includes(a[3])) continue;
    const res = a[3] === 'residential';
    longer(a, res ? 23 : 15, 9, (x, y, dx, dy) => { for (const s of [-1, 1]) { if (r() > (res ? 0.3 : 0.55)) continue; const o = (a[6] / 2 + 0.9) * s, X = x - dy * o, Y = y + dx * o; if (bord(X, Y) > 0.6 && libre(X, Y, 1.7)) planter(X, Y, a[3] === 'trunk'); } });
  }
  for (const [c, anneaux] of D.verts) {
    if (c === 'pitch') continue; const p = anneaux[0]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    const n = Math.min(60, ((x1 - x0) * (y1 - y0)) / 100 / 190);
    for (let i = 0; i < n; i++) { const X = x0 + r() * (x1 - x0), Y = y0 + r() * (y1 - y0); let k = false; for (let a = 0, b = p.length - 2; a < p.length; b = a, a += 2) if (p[a + 1] > Y !== p[b + 1] > Y && X < ((p[b] - p[a]) * (Y - p[a + 1])) / (p[b + 1] - p[a + 1]) + p[a]) k = !k; if (k && bord(X / 10, Y / 10) > 1.5 && libre(X / 10, Y / 10, 2)) planter(X / 10, Y / 10, r() < 0.55); }
  }
  const mf = M.feuille(false), mp = M.feuille(true);
  const parts = (l, n) => Array.from({ length: n }, (_, k) => l.filter((_, i) => i % n === k));
  parts(arbres, 3).forEach((l, i) => { const g = M.arbre(11 + i * 7); S.semer(g.bois, vc, l, 420); S.semer(g.feuilles, mf, l.map((o) => ({ ...o, c: new THREE.Color().setHSL(0.15 + r() * 0.1, 0.22, 0.78 + r() * 0.2) })), 900); });
  parts(palmiers, 2).forEach((l, i) => { const g = M.palmier(3 + i * 5); S.semer(g.bois, vc, l, 420); S.semer(g.feuilles, mp, l, 900); });

  // Éclairage public
  const poteaux = [];
  for (const a of D.aretes) {
    if (!['primary', 'trunk', 'secondary', 'tertiary', 'residential'].includes(a[3])) continue; let k = 0;
    longer(a, 29, 13, (x, y, dx, dy) => { const s = k++ % 2 ? 1 : -1, o = (a[6] / 2 + 0.5) * s, X = x - dy * o, Y = y + dx * o; if (bord(X, Y) < 0.3 || !libre(X, Y, 0.45)) return; poteaux.push({ x: X, z: -Y, y: T, a: Math.atan2(dy * s, dx * s) }); lampes.push([X + dy * s * 1.9, Y - dx * s * 1.9]); obstacles.push([X, Y, 0.18]); });
  }
  const lamp = M.lampadaire(); S.semer(lamp.mat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.4 }), poteaux, 500);
  const tete = greffer(new THREE.MeshStandardMaterial({ color: '#d9d8cf' }), { entete: 'uniform float nuit;', couleur: 'fEmi=vec3(1.,.74,.42)*smoothstep(.2,1.,nuit)*9.;', uniformes: { nuit: U.nuit } });
  S.semer(lamp.tete, tete, poteaux, 1400, false);

  // Balcons, auvents, enseignes
  const dalles = [], gardes = [], auvents = [], enseignes = [], etals = [];
  const poser = (f, t, y, sor, w, h, d, c, plus) => { const x = f.ax + f.dx * t + f.nx * sor, yy = f.ay + f.dy * t + f.ny * sor; const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(f.dx, 0, -f.dy), new THREE.Vector3(0, 1, 0), new THREE.Vector3(f.nx, 0, -f.ny)); m.scale(new THREE.Vector3(w, h, d)); m.setPosition(x, y, -yy); return { x, z: -yy, m, c, ...plus }; };
  for (const f of W.facades) {
    const haut = f.h > 3.4 ? f.h - 0.75 : f.h, ne = Math.max(1, Math.floor(haut / 3.25 + 0.4)), eh = haut / ne;
    if ((f.st === 1 || (f.st === 0 && ne > 1)) && f.l > 5 && ne > 1 && f.g < 0.8) {
      const cw = f.st === 0 ? 2.7 : 3.3, nc = Math.floor(f.l / cw), cx = f.l / nc, continu = f.g < 0.3, fer = f.st === 0 || f.g > 0.55, c = fer ? '#3c3a37' : '#ded3bd';
      for (let e = 1; e < Math.min(ne, 14); e++) for (let i = 0; i < nc; i += continu ? nc : 1) {
        if (!continu && r() > 0.5) continue; const w = continu ? f.l - 0.4 : cx * 0.86, t = continu ? f.l / 2 : (i + 0.5) * cx, y = e * eh;
        dalles.push(poser(f, t, y, 0.5, w, 0.14, 1.05, '#cfc4b0')); gardes.push(poser(f, t, y + (fer ? 0.95 : 0.5), 1.0, w, fer ? 0.05 : 0.85, 0.06, c));
        if (fer) { gardes.push(poser(f, t, y + 0.5, 1.0, w, 0.025, 0.03, c)); const nb = Math.min(24, Math.round(w / 0.28)); if (e < 6) for (let b = 0; b <= nb; b++) gardes.push(poser(f, t - w / 2 + (w * b) / nb, y + 0.5, 1.0, 0.022, 0.9, 0.022, c)); }
        else for (const s of [-1, 1]) gardes.push(poser(f, t + (s * w) / 2, y + 0.5, 0.5, 0.06, 0.85, 1.0, c));
      }
    }
    if (f.st !== 3 && f.l > 4 && f.d < 16 && eh > 2.6) {
      const n = Math.floor(f.l / 5.5) || 1;
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) * f.l) / n, z = r();
        if (z < 0.4) enseignes.push(poser(f, t, Math.min(2.98, haut - 0.35), 0.09, Math.min(3.1, f.l * 0.8), 0.72, 1, null, { extra: Math.floor(r() * 24) }));
        if (z < 0.24 || z > 0.88) { const X = f.ax + f.dx * t + f.nx * 1.4, Y = f.ay + f.dy * t + f.ny * 1.4; if (bord(X, Y) > 0) auvents.push(poser(f, t, 2.62, 0.02, Math.min(3.4, f.l * 0.85), 1, 1, choix(r, ['#b8412d', '#2c6e8f', '#d9a441', '#3c7a4e', '#e9e2d0', '#8d3b52']))); }
        if (z > 0.4 && z < 0.56 && f.d < 13) { const X = f.ax + f.dx * t + f.nx * 1.25, Y = f.ay + f.dy * t + f.ny * 1.25; if (bord(X, Y) > 0.7 && libre(X, Y, 0.7)) { etals.push({ x: X, z: -Y, y: T, a: Math.atan2(f.nx, -f.ny), c: choix(r, ['#d23b2a', '#f0b429', '#2d7fb8', '#3f9b57', '#e96f2b', '#f2ede0', '#7a3f8c']) }); obstacles.push([X, Y, 0.9]); } }
      }
    }
  }
  const cube = new THREE.BoxGeometry(1, 1, 1), enduit = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  S.semer(cube, enduit, dalles, 420); S.semer(cube, enduit, gardes, 190, false);
  const pan = new THREE.PlaneGeometry(1, 1.35).rotateX(-1.15).translate(0, -0.18, 0.62); S.semer(pan, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.95 }), auvents, 320);
  const me = greffer(new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.6 }), {});
  me.onBeforeCompile = (s) => { s.uniforms.nuit = U.nuit; s.vertexShader = 'attribute float aCase;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=(uv+vec2(mod(aCase,3.),7.-floor(aCase/3.)))*vec2(.333,.125);'); s.fragmentShader = 'uniform float nuit;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*smoothstep(.2,1.,nuit)*.9;'); };
  S.semer(new THREE.PlaneGeometry(1, 1), me, enseignes, 330, false);
  const et = M.etal(); S.semer(et.table, vc, etals, 240); S.semer(et.toile, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), etals, 380);

  // Toits : citernes et édicules
  const citernes = [], edicules = [];
  for (const [x, y, h, w, d, bords, H] of W.toits) { if (H < 5 || !W.dans(x, y)) continue; if (r() < 0.45) citernes.push({ x, y: h, z: -y, s: 0.8 + r() * 0.5, c: r() < 0.6 ? '#23282b' : '#d6d8d4' }); if (H > 11 && Math.min(w, d) > 11 && W.dans(x + 3, y + 2) && W.dans(x - 3, y - 2)) edicules.push({ x: x + 2.4, y: h, z: -y, a: r() * 3, s: 1 }); }
  S.semer(new THREE.CylinderGeometry(0.62, 0.62, 1.5, 14).translate(0, 0.95, 0), new THREE.MeshStandardMaterial({ roughness: 0.6 }), citernes, 700);
  S.semer(new THREE.BoxGeometry(3.2, 2.5, 3.6).translate(0, 1.25, 0), new THREE.MeshStandardMaterial({ color: '#d2c6b0', roughness: 0.95 }), edicules, 1100);

  // Voitures garées
  const autos = { b: [], q: [], t: [] }, tons = ['#e9e9e6', '#e9e9e6', '#c3c6c8', '#8d9396', '#24282c', '#6d2320', '#23406b', '#cdbd9b', '#3d5a48'];
  for (const a of D.aretes) {
    if (!['residential', 'tertiary', 'unclassified'].includes(a[3])) continue; const large = a[6] >= (a[4] ? 6.4 : 8), cote = r() < 0.5 ? 1 : -1;
    longer(a, 5.7, 12, (x, y, dx, dy) => { if (r() > 0.42) return; const o = (large ? a[6] / 2 - 0.98 : a[6] / 2 + 0.75) * cote, X = x - dy * o, Y = y + dx * o; if (!libre(X, Y, 1.35) || !libre(X + dx * 2, Y + dy * 2, 1.1) || !libre(X - dx * 2, Y - dy * 2, 1.1)) return; if (!large && bord(X, Y) < 0.6) return; if (obstacles.pres(X, Y, 2.6)) return;
      const z = r(), l = z < 0.16 ? autos.t : z < 0.45 ? autos.q : autos.b; l.push({ x: X, y: large ? 0.06 : T - 0.04, z: -Y, a: Math.atan2(dx, -dy) + (r() < 0.12 ? Math.PI : 0) + (r() - 0.5) * 0.05, c: z < 0.16 ? '#f2bd14' : choix(r, tons) }); for (const k of [-1.35, 0, 1.35]) obstacles.push([X + dx * k, Y + dy * k, 0.86]); });
  }
  const peinture = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.15 });
  const gb = M.berline(false), gt = M.berline(true), gq = M.quatreQuatre();
  S.semer(gb, peinture, autos.b, 300); S.semer(gq, peinture, autos.q, 300); S.semer(gt, peinture, autos.t, 300);
  return { S, obstacles, lampes, bord, libre, peinture, gb, gt, gq, tons, compte: { arbresOSM: nReels, arbres: arbres.length + palmiers.length, garees: autos.b.length + autos.q.length + autos.t.length } };
}
