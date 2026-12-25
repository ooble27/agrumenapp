// Voiture de guidage, dessinée ici, sans marque : carrosserie pour la vue suivie, poste de conduite pour la vue conducteur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const M = (c, o = {}) => new THREE.MeshPhongMaterial({ color: c, shininess: 30, specular: '#333333', ...o });
const forme = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
/** Profil de côté (z vers l'arrière, y) étiré sur la largeur. */
function flanc(pts, l, mat, biseau = .06) {
  const g = new THREE.ExtrudeGeometry(forme(pts), { depth: l - 2 * biseau, bevelEnabled: true, bevelThickness: biseau, bevelSize: biseau * .7, bevelSegments: 3, curveSegments: 10 });
  return new THREE.Mesh(g.translate(0, 0, -l / 2 + biseau).rotateY(-Math.PI / 2), mat);
}
const boite = (x, y, z, l, h, p, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), mat); m.position.set(x, y, z); return m; };

/** L'avant regarde vers −z. */
export function carrosserie() {
  const g = new THREE.Group(), peinture = M('#e9ebec', { shininess: 90, specular: '#666666' }), verre = M('#18232b', { shininess: 160, specular: '#9fb4c4' }), noir = M('#1b1d1f'), chrome = M('#a9afb3', { shininess: 120 });
  g.add(flanc([[-2.06, .42], [-2.14, .6], [-2.02, .76], [-1.6, .85], [-1.05, .92], [-.1, .96], [1.35, .98], [1.95, .97], [2.06, .88], [2.1, .62], [2.04, .42]], 1.72, peinture, .16));
  g.add(flanc([[-1.0, .93], [-.22, 1.38], [.2, 1.44], [.95, 1.4], [1.6, .97]], 1.42, verre, .16));
  g.add(flanc([[-.3, 1.44], [.2, 1.51], [1.02, 1.47], [1.05, 1.5], [.2, 1.56], [-.3, 1.48]], 1.3, peinture, .05));
  for (const s of [-1, 1]) { const p = boite(s * .74, 1.18, .42, .05, .5, .09, peinture); g.add(p, boite(s * .96, 1.02, -.62, .2, .13, .1, peinture)); }
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, .86, 8), peinture); m.position.set(s * .7, 1.24, 1.36); m.rotation.set(-.98, 0, s * .12); g.add(m); }
  g.add(flanc([[-2.12, .26], [-2.16, .5], [2.12, .52], [2.16, .3], [2.0, .22], [-2.0, .22]], 1.74, M('#3a3e42', { shininess: 12 }), .1), boite(0, .32, 0, 1.6, .16, 4.0, noir), boite(0, .55, -2.26, 1.1, .16, .06, noir), boite(0, .7, 2.2, .5, .11, .04, chrome));
  const phare = new THREE.MeshBasicMaterial({ color: '#f7f3e4' }), feu = new THREE.MeshBasicMaterial({ color: '#6d1210' }), cligno = [new THREE.MeshBasicMaterial({ color: '#5a3508' }), new THREE.MeshBasicMaterial({ color: '#5a3508' })];
  for (const s of [-1, 1]) { const c = cligno[+(s > 0)]; g.add(boite(s * .6, .68, -2.21, .34, .13, .1, phare), boite(s * .55, .85, 2.14, .3, .15, .1, feu), boite(s * .76, .85, 2.12, .12, .15, .12, c), boite(s * .82, .68, -2.16, .1, .11, .14, c)); }
  const roue = mergeGeometries([new THREE.CylinderGeometry(.32, .32, .22, 24).rotateZ(Math.PI / 2)]), jante = new THREE.CylinderGeometry(.2, .2, .235, 10).rotateZ(Math.PI / 2), roues = [];
  for (const [x, z] of [[-.8, -1.32], [.8, -1.32], [-.8, 1.32], [.8, 1.32]]) {
    const pivot = new THREE.Group(), r = new THREE.Group(); r.add(new THREE.Mesh(roue, noir), new THREE.Mesh(jante, chrome)); for (let k = 0; k < 5; k++) { const b = boite(Math.sign(x) * .118, 0, 0, .01, .34, .045, noir); b.rotation.x = k * Math.PI / 5; r.add(b); }
    pivot.position.set(x, .32, z); pivot.add(r); g.add(pivot); roues.push([pivot, r]);
  }
  // Ombre de contact : l'ombre portée réelle n'est recalculée que de temps en temps pendant le trajet.
  const cv = Object.assign(document.createElement('canvas'), { width: 64, height: 128 }), c = cv.getContext('2d'), d = c.createRadialGradient(32, 32, 6, 32, 32, 31); d.addColorStop(0, 'rgba(0,0,0,.75)'); d.addColorStop(.6, 'rgba(0,0,0,.45)'); d.addColorStop(1, 'rgba(0,0,0,0)'); c.scale(1, 2); c.fillStyle = d; c.fillRect(0, 0, 64, 64);
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -14, polygonOffsetUnits: -14 })); sol.position.y = .03; sol.renderOrder = 8; g.add(sol);
  return { groupe: g, animer({ braque, tours, frein, tourne, t }) {
    roues.forEach(([p, r], i) => { if (i < 2) p.rotation.y = -braque; r.rotation.x = -tours; });
    feu.color.set(frein ? '#ff2a1c' : '#6d1210'); const on = t % .8 < .45; cligno.forEach((m, i) => m.color.set(on && tourne === (i ? 1 : -1) ? '#ffa51f' : '#5a3508'));
  } };
}

/** Poste de conduite, vu depuis l'œil du conducteur placé à l'origine. Volant à gauche, comme au Sénégal. */
export function habitacle() {
  const scene = new THREE.Scene(), g = new THREE.Group(); scene.add(g);
  const jour = new THREE.DirectionalLight('#fff3dd', 2.2), ambiance = new THREE.HemisphereLight('#dce9f5', '#6a5f52', 1.5); scene.add(jour, jour.target, ambiance);
  const planche = M('#2b2d30', { shininess: 8 }), dessous = M('#1d1f21', { shininess: 5 }), capot = M('#e3e6e7', { shininess: 90, specular: '#777777' }), cuir = M('#17181a', { shininess: 25 }), garniture = M('#8d8a83', { shininess: 5 });
  // x : droite, y : haut, −z : avant. Le milieu de la voiture est à 38 cm à droite de l'œil.
  const mil = .38;
  const p = flanc([[-1.15, -.46], [-1.02, -.385], [-.86, -.365], [-.74, -.385], [-.66, -.45], [-.64, -.8], [-1.15, -.8]], 1.62, planche, .02); p.position.x = mil; g.add(p);
  const casq = new THREE.Mesh(new THREE.CylinderGeometry(.2, .22, .2, 28, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), dessous); casq.scale.set(1, .42, 1); casq.position.set(0, -.375, -.84); g.add(casq);
  const c = flanc([[-2.3, -.72], [-2.1, -.61], [-1.6, -.52], [-1.2, -.48], [-1.2, -.8], [-2.3, -.85]], 1.6, capot, .09); c.position.x = mil; g.add(c);
  const volant = new THREE.Group(), jante = new THREE.Mesh(new THREE.TorusGeometry(.185, .0155, 14, 60), cuir); volant.add(jante);
  for (const a of [0, Math.PI, -Math.PI / 2]) { const b = boite(Math.cos(a) * .1, Math.sin(a) * .1, -.012, .17, .034, .014, cuir); b.rotation.z = a; volant.add(b); }
  const moyeu = new THREE.Mesh(new THREE.CylinderGeometry(.062, .07, .03, 24).rotateX(Math.PI / 2), dessous); volant.add(moyeu);
  const axe = new THREE.Group(); axe.position.set(0, -.415, -.6); axe.rotation.x = -.42; axe.add(volant); g.add(axe);
  const barre = (a, b, r, m) => { const d = new THREE.Vector3().subVectors(b, a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m); o.scale.x = 1.5; o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); o.position.copy(a).addScaledVector(d, .5); return o; };
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  g.add(barre(v(mil - .8, -.38, -1.0), v(mil - .64, .3, -.3), .02, garniture), barre(v(mil + .8, -.38, -1.0), v(mil + .64, .3, -.3), .02, garniture), barre(v(mil - .66, .285, -.36), v(mil + .66, .285, -.36), .035, garniture));
  const retro = boite(mil, .2, -.6, .19, .046, .016, dessous), glace = boite(mil, .2, -.591, .182, .038, .002, M('#8fa6b5', { shininess: 200, specular: '#ffffff' })); retro.rotation.y = glace.rotation.y = -.35; g.add(retro, glace);
  const cam = new THREE.PerspectiveCamera(60, 1, .05, 10);
  return { scene, cam, regler({ braque, tangage, roulis, regard, haut, soleil, cap }) {
    volant.rotation.z = -braque * 9; g.rotation.set(tangage * .6, 0, roulis * .6); g.position.y = tangage * .1;
    cam.rotation.set(haut, -regard, 0, 'YXZ');
    const s = Math.sin(cap), k = Math.cos(cap); jour.position.set(soleil.x * k + soleil.z * s, soleil.y, -soleil.x * s + soleil.z * k).multiplyScalar(5);
  } };
}
