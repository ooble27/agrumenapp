// Modèles construits par code : véhicules, arbres, mobilier, passants.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { alea } from './outils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Teinte une géométrie par sommets et la rend fusionnable. */
export function teinter(g, c) {
  g = g.index ? g.toNonIndexed() : g; const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) k.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); g.deleteAttribute('uv1'); return g;
}
export const boite = (w, h, d, x, y, z, c) => teinter(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
export function barre(a, b, r, c, n = 8, r2 = r) {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return teinter(g, c);
}
export const fondre = (l) => mergeGeometries(l);

function roue(x, y, z, r, l) {
  const g = (R, L, c) => teinter(new THREE.CylinderGeometry(R, R, L, 18).rotateZ(Math.PI / 2).translate(x, y, z), c);
  return [g(r, l, '#141414'), g(r * 0.6, l + 0.02, '#9a9c9d'), g(r * 0.2, l + 0.04, '#3a3a3a')];
}
/** Profil latéral (z avant, y) extrudé sur la largeur. L'avant est vers +z. */
function profil(pts, w, c, biseau = 0.06) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * biseau, bevelEnabled: true, bevelThickness: biseau, bevelSize: biseau, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(w - 2 * biseau) / 2).rotateY(-Math.PI / 2); return teinter(g, c);
}
export function berline(taxi) {
  const c = '#ffffff', noir = '#1b1b1d', verre = '#0c1216', L = [];
  L.push(profil([[-2.05, 0.32], [2.0, 0.32], [2.08, 0.55], [2.0, 0.78], [1.0, 0.9], [-1.4, 0.94], [-2.05, 0.9], [-2.12, 0.6]], 1.68, c));
  L.push(profil([[0.98, 0.86], [0.3, 1.34], [-0.95, 1.36], [-1.55, 0.9]], 1.4, verre, 0.05));
  L.push(profil([[0.28, 1.31], [0.22, 1.39], [-0.9, 1.41], [-1.0, 1.33]], 1.36, c, 0.04));
  for (const s of [-1, 1]) {
    for (const [z0, y0, z1, y1] of [[0.98, 0.88, 0.28, 1.36], [-0.3, 0.9, -0.34, 1.37], [-1.5, 0.92, -0.94, 1.37]]) L.push(barre(V(-s * 0.71, y0, z0), V(-s * 0.66, y1, z1), 0.04, c, 5));
    L.push(boite(0.18, 0.12, 0.08, s * 0.92, 0.98, 0.72, noir), boite(0.34, 0.14, 0.06, s * 0.6, 0.68, 2.08, '#f6f2df'), boite(0.3, 0.14, 0.06, s * 0.62, 0.74, -2.14, '#a01712'));
    L.push(...roue(s * 0.78, 0.31, 1.25, 0.31, 0.2), ...roue(s * 0.78, 0.31, -1.25, 0.31, 0.2), boite(0.03, 0.03, 0.18, s * 0.87, 0.78, 0.15, noir), boite(0.03, 0.03, 0.18, s * 0.87, 0.78, -0.75, noir));
  }
  L.push(boite(1.7, 0.16, 0.12, 0, 0.42, 2.1, noir), boite(1.7, 0.16, 0.12, 0, 0.42, -2.14, noir), boite(0.7, 0.13, 0.05, 0, 0.6, 2.11, noir), boite(0.5, 0.11, 0.05, 0, 0.55, -2.17, '#dcdcd4'));
  if (taxi) { // ailes noires, caisse jaune : la livrée dakaroise
    L.push(profil([[1.0, 0.88], [1.98, 0.77], [1.98, 0.6], [1.0, 0.6]], 1.72, noir, 0.03), profil([[-1.45, 0.93], [-2.04, 0.89], [-2.06, 0.6], [-1.45, 0.6]], 1.72, noir, 0.03), boite(0.42, 0.14, 0.16, 0, 1.5, -0.2, '#f4f1e2'));
  }
  return fondre(L);
}
export function quatreQuatre() {
  const c = '#ffffff', verre = '#0c1216', L = [profil([[-2.2, 0.42], [2.1, 0.42], [2.2, 0.75], [2.12, 1.05], [1.05, 1.16], [-2.2, 1.16]], 1.84, c), profil([[1.02, 1.1], [0.45, 1.72], [-2.05, 1.74], [-2.15, 1.1]], 1.62, verre, 0.05), profil([[0.45, 1.7], [0.38, 1.8], [-2.02, 1.82], [-2.1, 1.7]], 1.6, c, 0.04)];
  for (const s of [-1, 1]) {
    for (const [a, b, d, e] of [[1.02, 1.1, 0.42, 1.74], [-0.3, 1.1, -0.32, 1.75], [-1.3, 1.1, -1.3, 1.75], [-2.14, 1.1, -2.05, 1.76]]) L.push(barre(V(s * 0.81, b, a), V(s * 0.79, e, d), 0.05, c, 5));
    L.push(...roue(s * 0.82, 0.4, 1.35, 0.4, 0.26), ...roue(s * 0.82, 0.4, -1.35, 0.4, 0.26), boite(0.34, 0.2, 0.06, s * 0.68, 0.88, 2.2, '#f6f2df'), boite(0.14, 0.34, 0.06, s * 0.8, 1.0, -2.26, '#a01712'), boite(0.2, 0.2, 0.1, s * 1.02, 1.25, 0.8, '#1b1b1d'));
  }
  L.push(boite(1.86, 0.22, 0.14, 0, 0.55, 2.22, '#1b1b1d'), boite(1.86, 0.22, 0.14, 0, 0.55, -2.26, '#1b1b1d'), boite(0.9, 0.2, 0.05, 0, 0.88, 2.22, '#26282a'));
  return fondre(L);
}
/** Car rapide : minibus peint à la main, bleu, jaune et blanc. */
export function carRapide() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const x = cv.getContext('2d');
  const flanc = (oy) => {
    x.fillStyle = '#f2c21a'; x.fillRect(0, oy, 1024, 200); x.fillStyle = '#1d5fb4'; x.fillRect(0, oy + 96, 1024, 70); x.fillStyle = '#f7f3e6'; x.fillRect(0, oy + 88, 1024, 9); x.fillRect(0, oy + 164, 1024, 8);
    x.fillStyle = '#12181c'; for (let i = 0; i < 6; i++) { x.beginPath(); x.roundRect(120 + i * 142, oy + 22, 122, 58, 8); x.fill(); }
    for (let i = 0; i < 9; i++) { const cx = 60 + i * 113, cy = oy + 131; x.fillStyle = ['#d8321f', '#f7f3e6', '#2f9a4b'][i % 3]; for (let k = 0; k < 6; k++) { x.beginPath(); x.ellipse(cx + Math.cos(k * 1.05) * 12, cy + Math.sin(k * 1.05) * 12, 10, 6, k * 1.05, 0, 7); x.fill(); } x.fillStyle = '#f2c21a'; x.beginPath(); x.arc(cx, cy, 7, 0, 7); x.fill(); }
    x.fillStyle = '#d8321f'; for (let i = 0; i < 52; i++) { x.beginPath(); x.moveTo(i * 20, oy + 200); x.lineTo(i * 20 + 10, oy + 180); x.lineTo(i * 20 + 20, oy + 200); x.fill(); }
  };
  flanc(0);
  x.fillStyle = '#1d5fb4'; x.fillRect(0, 212, 512, 300); x.fillStyle = '#f2c21a'; x.fillRect(0, 380, 512, 132); x.fillStyle = '#12181c'; x.beginPath(); x.roundRect(40, 268, 432, 106, 14); x.fill();
  x.fillStyle = '#f7f3e6'; x.font = '700 40px Outfit,Arial'; x.textAlign = 'center'; x.fillText('ALHAMDOULILAH', 256, 254);
  x.fillStyle = '#d8321f'; x.fillRect(150, 400, 212, 60); x.fillStyle = '#f7f3e6'; for (const e of [70, 442]) { x.beginPath(); x.arc(e, 430, 34, 0, 7); x.fill(); }
  x.fillStyle = '#1d5fb4'; x.fillRect(520, 212, 504, 300); x.fillStyle = '#f2c21a'; x.fillRect(520, 400, 504, 112); x.fillStyle = '#12181c'; x.fillRect(570, 250, 180, 120); x.fillRect(790, 250, 180, 120);
  x.fillStyle = '#f7f3e6'; x.fillText('DAKAR', 772, 470);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const L = [], uv = (g, u0, v0, u1, v1) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u0 + a.getX(i) * (u1 - u0), v0 + a.getY(i) * (v1 - v0)); return g.toNonIndexed(); };
  const f = (w, h, ry, px, py, pz, r) => L.push(uv(new THREE.PlaneGeometry(w, h).rotateY(ry).translate(px, py, pz), ...r));
  f(5.6, 1.9, Math.PI / 2, 1.0, 1.5, 0, [0, 1 - 200 / 512, 1, 1]); f(5.6, 1.9, -Math.PI / 2, -1.0, 1.5, 0, [0, 1 - 200 / 512, 1, 1]);
  f(2.0, 1.9, 0, 0, 1.5, 2.8, [0, 0, 0.5, 300 / 512]); f(2.0, 1.9, Math.PI, 0, 1.5, -2.8, [0.51, 0, 1, 300 / 512]);
  const pl = (g, u, v) => { g = g.index ? g.toNonIndexed() : g; const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u, v); L.push(g); };
  pl(new THREE.BoxGeometry(2.02, 0.1, 5.65).translate(0, 2.48, 0), 0.02, 0.95);
  pl(new THREE.BoxGeometry(1.96, 0.3, 5.5).translate(0, 0.5, 0), 0.14, 0.9);
  for (const s of [-1, 1]) { pl(new THREE.BoxGeometry(0.05, 0.12, 4).translate(s * 0.9, 2.66, -0.3), 0.02, 0.93); for (const z of [-1.7, 1.8]) pl(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 16).rotateZ(Math.PI / 2).translate(s * 0.86, 0.38, z), 0.14, 0.9); }
  return { geo: mergeGeometries(L), mat: new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, envMapIntensity: 0.8 }) };
}

/** Feuillage : touffes de feuilles sur cartes croisées, normales gonflées vers l'extérieur. */
export function feuille(palme) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), r = alea(palme ? 5 : 9);
  if (palme) {
    x.strokeStyle = '#8a8a4a'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 128); x.lineTo(256, 128); x.stroke();
    for (let i = 0; i < 90; i++) for (const s of [-1, 1]) { const t = i / 90, l = 112 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.85)) ** 0.7; x.strokeStyle = `hsl(${66 + r() * 22},${28 + r() * 12}%,${30 + r() * 20}%)`; x.lineWidth = 2.6; x.beginPath(); x.moveTo(t * 250, 128); x.lineTo(t * 250 + 26, 128 + s * l); x.stroke(); }
  } else for (let i = 0; i < 760; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * (86 + r() * 34); x.save(); x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); x.rotate(r() * 6.28);
    x.fillStyle = `hsl(${68 + r() * 26},${24 + r() * 16}%,${23 + r() * 24}%)`; x.beginPath(); x.ellipse(0, 0, 8 + r() * 4, 2.6 + r() * 1.6, 0, 0, 7); x.fill(); x.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 1.1 });
}
export function arbre(graine) {
  const r = alea(graine), bois = [], cartes = [], H = 6.2 + r() * 2.2, p = [V(0, 0, 0), V((r() - 0.5) * 0.5, H * 0.42, (r() - 0.5) * 0.5)];
  bois.push(barre(p[0], p[1], 0.24, '#6b5a48', 8, 0.17));
  const touffes = [];
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + r(), d = 1.3 + r() * 1.3, e = V(p[1].x + Math.cos(a) * d, H * (0.62 + r() * 0.24), p[1].z + Math.sin(a) * d); bois.push(barre(p[1], e, 0.11, '#6b5a48', 6, 0.05)); touffes.push([e, 1.5 + r() * 0.6]); }
  touffes.push([V(0, H * 0.94, 0), 1.7]);
  const c = V(0, H * 0.68, 0);
  for (const [o, R] of touffes) for (let k = 0; k < 10; k++) {
    const q = o.clone().add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(R * 1.5));
    const g = new THREE.PlaneGeometry(R * 1.35, R * 1.35).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r() * 3, r() * 6, r() * 3))).translate(q.x, q.y, q.z).toNonIndexed();
    const n = g.attributes.normal, P = g.attributes.position; for (let i = 0; i < n.count; i++) { const d = V(P.getX(i), P.getY(i), P.getZ(i)).sub(c).normalize(); n.setXYZ(i, d.x, d.y * 0.8 + 0.3, d.z); }
    cartes.push(g);
  }
  return { bois: fondre(bois), feuilles: mergeGeometries(cartes) };
}
export function palmier(graine) {
  const r = alea(graine), bois = [], cartes = [], H = 8 + r() * 2.5; let a = V(0, 0, 0);
  for (let i = 1; i <= 6; i++) { const b = V(Math.sin(i * 0.25) * 0.5, (H * i) / 6, 0); bois.push(barre(a, b, 0.21 - i * 0.012, i % 2 ? '#86765f' : '#7a6a54', 8)); a = b; }
  for (let k = 0; k < 18; k++) {
    const L = 3.1 + r() * 0.7, g = new THREE.PlaneGeometry(L, 1.25, 7, 1).rotateX(-Math.PI / 2).translate(L / 2, 0, 0), P = g.attributes.position, m = 0.55 - (k % 3) * 0.42;
    for (let i = 0; i < P.count; i++) { const t = P.getX(i) / L; P.setY(i, t * L * m - t * t * L * 0.62 - Math.abs(P.getZ(i)) * 0.35); P.setX(i, P.getX(i) * (1 - 0.18 * t)); }
    g.rotateY(k * 2.4 + r() * 0.3).translate(a.x, a.y, a.z); g.computeVertexNormals(); cartes.push(g.toNonIndexed());
  }
  return { bois: fondre(bois), feuilles: mergeGeometries(cartes) };
}
export function lampadaire() {
  const g = '#5c6467';
  return { mat: fondre([barre(V(0, 0, 0), V(0, 7.4, 0), 0.09, g, 8, 0.055), barre(V(0, 7.35, 0), V(0, 7.75, 1.7), 0.045, g, 6), boite(0.3, 0.5, 0.3, 0, 0.25, 0, g)]), tete: new THREE.BoxGeometry(0.26, 0.1, 0.62).translate(0, 7.74, 1.9) };
}
export function etal() {
  const b = '#7a5b3c', L = [boite(1.7, 0.06, 0.9, 0, 0.82, 0, b), barre(V(0, 0.8, -0.3), V(0, 2.35, -0.3), 0.025, '#cfcfca', 6)];
  for (const x of [-0.78, 0.78]) for (const z of [-0.38, 0.38]) L.push(boite(0.06, 0.8, 0.06, x, 0.4, z, b));
  const r = alea(4), f = ['#e8862a', '#d63a26', '#f0c53a', '#5a9a3c', '#8a3a5c'];
  for (let i = 0; i < 40; i++) L.push(teinter(new THREE.IcosahedronGeometry(0.075, 0).translate(-0.72 + (i % 10) * 0.16, 0.92 + r() * 0.03, -0.3 + Math.floor(i / 10) * 0.19), f[Math.floor((i % 10) / 2)]));
  return { table: fondre(L), toile: new THREE.ConeGeometry(1.45, 0.5, 8, 1, true).translate(0, 2.5, -0.3) };
}
/** Passant découpé en pièces instanciées. */
export function passant() {
  const lathe = (p, n = 12) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), n);
  return {
    robe: lathe([[0.3, 0.2], [0.27, 0.6], [0.2, 1.0], [0.215, 1.25], [0.2, 1.4], [0.07, 1.5], [0, 1.5]]),
    buste: lathe([[0.15, 0.82], [0.17, 0.95], [0.16, 1.1], [0.205, 1.32], [0.18, 1.43], [0.065, 1.5], [0, 1.5]]),
    tete: mergeGeometries([new THREE.SphereGeometry(0.105, 12, 10).scale(0.92, 1.18, 1).translate(0, 1.65, 0.01), new THREE.CylinderGeometry(0.048, 0.055, 0.14, 8).translate(0, 1.5, 0)]),
    coiffe: new THREE.SphereGeometry(0.117, 12, 8, 0, 6.3, 0, 1.75).scale(0.95, 1.12, 1.05).translate(0, 1.68, -0.012),
    jambe: mergeGeometries([new THREE.CylinderGeometry(0.075, 0.055, 0.8, 8).translate(0, -0.4, 0), new THREE.BoxGeometry(0.09, 0.07, 0.24).translate(0, -0.81, 0.05)]),
    bras: new THREE.CylinderGeometry(0.045, 0.034, 0.6, 7).translate(0, -0.3, 0),
  };
}
