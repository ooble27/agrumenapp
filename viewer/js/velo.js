// Le vélo et sa cycliste : modèle articulé, conduite et collisions.
import * as THREE from 'three';
import { barre, boite, fondre, teinter } from './modeles.js';
import { proche } from './outils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mv = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 });
const mt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });

function roue() {
  const L = [teinter(new THREE.TorusGeometry(0.335, 0.021, 8, 40).rotateY(Math.PI / 2), '#17181a'), teinter(new THREE.TorusGeometry(0.31, 0.012, 6, 40).rotateY(Math.PI / 2), '#cfd2d4'), teinter(new THREE.CylinderGeometry(0.025, 0.025, 0.09, 10).rotateZ(Math.PI / 2), '#8c8f91')];
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; L.push(barre(V((i % 2 ? 1 : -1) * 0.03, 0, 0), V(0, Math.cos(a) * 0.31, Math.sin(a) * 0.31), 0.0022, '#c9cccd', 3)); }
  return new THREE.Mesh(fondre(L), mv);
}
/** Segment étiré entre deux points à chaque image. */
class Membre {
  constructor(parent, r1, r2, c, mat = mt) { this.o = new THREE.Mesh(teinter(new THREE.CapsuleGeometry(1, 1, 4, 10).scale(1, 1 / 3, 1).translate(0, 0.5, 0), c), mat); this.r = (r1 + r2) / 2; this.o.castShadow = true; parent.add(this.o); }
  entre(a, b) { const d = b.clone().sub(a), l = d.length(); this.o.position.copy(a); this.o.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(l)); this.o.scale.set(this.r, l, this.r); }
}
const genou = (h, p, l1, l2) => { const d = p.clone().sub(h), l = Math.min(d.length(), l1 + l2 - 1e-3), a = (l1 * l1 - l2 * l2 + l * l) / (2 * l), k = Math.sqrt(Math.max(0, l1 * l1 - a * a)); d.normalize(); return h.clone().addScaledVector(d, a).add(V(0, d.z, -d.y).normalize().multiplyScalar(k)); };

export function creerVelo(scene) {
  const corps = new THREE.Group(), pivot = new THREE.Group(); corps.add(pivot); scene.add(corps);
  const c = '#0f7a5a', E = 1.04, AR = V(0, 0.36, -0.5), AV = V(0, 0.36, AR.z + E), PED = V(0, 0.3, -0.06), SEL = V(0, 0.86, -0.24), DIR = V(0, 0.84, 0.36), DB = V(0, 0.7, 0.4);
  const cadre = [barre(PED, SEL, 0.017, c), barre(SEL.clone().lerp(PED, 0.08), DIR, 0.016, c), barre(PED, DB, 0.02, c), barre(DIR.clone().add(V(0, 0.05, -0.017)), DB.clone().add(V(0, -0.03, 0.01)), 0.022, c), barre(SEL, V(0, 0.97, -0.275), 0.014, '#b8bbbd')];
  for (const s of [-1, 1]) cadre.push(barre(V(s * 0.03, PED.y, PED.z), V(s * 0.055, AR.y, AR.z), 0.01, c, 6), barre(V(s * 0.02, 0.8, -0.225), V(s * 0.055, AR.y, AR.z), 0.009, c, 6), barre(V(s * 0.06, AR.y, AR.z), V(s * 0.06, 0.76, -0.62), 0.006, '#202224', 5));
  cadre.push(boite(0.14, 0.045, 0.25, 0, 0.99, -0.29, '#3a2418'), boite(0.13, 0.015, 0.42, 0, 0.765, -0.55, '#202224'), boite(0.27, 0.13, 0.27, 0, 0.84, -0.59, '#8f6a3c'), boite(0.05, 0.05, 0.03, 0, 0.72, -0.78, '#c3201a'));
  cadre.push(teinter(new THREE.TorusGeometry(0.36, 0.018, 4, 20, 2.3).scale(1, 1, 1).rotateZ(0.55).rotateY(-Math.PI / 2).translate(0, AR.y + 0.02, AR.z), '#202224'));
  const mc = new THREE.Mesh(fondre(cadre), mv); mc.castShadow = true; pivot.add(mc);
  const fourche = new THREE.Group(); fourche.position.copy(AV); pivot.add(fourche);
  const f = [barre(V(0, 0.34, -0.14), V(0, 0.66, -0.2), 0.015, '#b8bbbd')];
  for (const s of [-1, 1]) f.push(barre(V(s * 0.055, 0, 0), V(s * 0.045, 0.37, -0.13), 0.011, c, 6), barre(V(0, 0.66, -0.2), V(s * 0.2, 0.7, -0.17), 0.012, '#b8bbbd', 6), barre(V(s * 0.2, 0.7, -0.17), V(s * 0.27, 0.68, -0.36), 0.012, '#b8bbbd', 6), barre(V(s * 0.255, 0.683, -0.3), V(s * 0.275, 0.678, -0.42), 0.019, '#3a2418', 8));
  f.push(barre(V(0, 0.37, -0.13), V(0, 0.4, -0.145), 0.055, c, 10), teinter(new THREE.CylinderGeometry(0.045, 0.03, 0.07, 12).rotateX(Math.PI / 2).translate(0, 0.5, -0.06), '#e8e4d2'), teinter(new THREE.SphereGeometry(0.026, 10, 8).translate(0.13, 0.72, -0.18), '#d9b24a'));
  const mf = new THREE.Mesh(fondre(f), mv); mf.castShadow = true; fourche.add(mf);
  const rAv = roue(), rAr = roue(); rAv.castShadow = rAr.castShadow = true; fourche.add(rAv); rAr.position.copy(AR); pivot.add(rAr);
  const ped = new THREE.Group(); ped.position.copy(PED); pivot.add(ped);
  const mp = [teinter(new THREE.CylinderGeometry(0.095, 0.095, 0.008, 24).rotateZ(Math.PI / 2).translate(0.045, 0, 0), '#8c8f91')];
  for (const s of [-1, 1]) mp.push(barre(V(s * 0.06, 0, 0), V(s * 0.08, 0, s * 0.17), 0.009, '#8c8f91', 6)); ped.add(new THREE.Mesh(fondre(mp), mv));

  // Cycliste
  const peau = '#4a2d1d', wax = '#e2571e', jean = '#27384f', H = V(0, 1.02, -0.27), EP = V(0, 1.47, 0.0);
  const buste = new THREE.LatheGeometry([[0.001, -0.04], [0.15, 0], [0.155, 0.12], [0.145, 0.26], [0.18, 0.43], [0.14, 0.52], [0.05, 0.57]].map(([a, b]) => new THREE.Vector2(a, b)), 20).scale(1.05, 1, 0.72);
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'); x.fillStyle = wax; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const X = i * 64 + (j % 2) * 32, Y = j * 64 + 32; for (const [R, k] of [[27, '#123f6b'], [20, '#f4c430'], [13, '#123f6b'], [6, '#fff4dc']]) { x.fillStyle = k; for (const d of [0, 256]) { x.beginPath(); x.arc(X + d - (X > 128 ? 0 : 0), Y, R, 0, 7); x.fill(); x.beginPath(); x.arc(X - d, Y, R, 0, 7); x.fill(); } } }
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(3, 1.5);
  const mb = new THREE.Mesh(buste, new THREE.MeshStandardMaterial({ map: tx, roughness: 0.85 })); mb.position.copy(H).add(V(0, -0.02, 0)); mb.rotation.x = 0.5; mb.castShadow = true; pivot.add(mb);
  const tete = new THREE.Group(); tete.position.set(0, 1.68, 0.09); pivot.add(tete);
  const mh = new THREE.Mesh(fondre([teinter(new THREE.SphereGeometry(0.1, 16, 12).scale(0.9, 1.15, 1), peau), teinter(new THREE.CylinderGeometry(0.045, 0.055, 0.16, 8).translate(0, -0.14, -0.03), peau), teinter(new THREE.SphereGeometry(0.128, 18, 10, 0, 6.3, 0, 1.55).scale(0.95, 0.95, 1.18).translate(0, 0.025, -0.012), '#f3efe4'), boite(0.02, 0.012, 0.24, 0, 0.142, -0.01, '#0f7a5a'), boite(0.02, 0.012, 0.22, 0.05, 0.132, -0.01, '#0f7a5a'), boite(0.02, 0.012, 0.22, -0.05, 0.132, -0.01, '#0f7a5a')]), mt); mh.castShadow = true; tete.add(mh);
  const jambes = [-1, 1].map((s) => ({ s, cu: new Membre(pivot, 0.085, 0.06, jean), mo: new Membre(pivot, 0.055, 0.04, jean), pi: (() => { const o = new THREE.Mesh(boite(0.085, 0.07, 0.25, 0, 0.03, 0.05, '#f0ede6'), mt); pivot.add(o); return o; })(), ba: new Membre(pivot, 0.05, 0.045, wax), av: new Membre(pivot, 0.04, 0.032, peau) }));

  const phare = new THREE.SpotLight('#ffe6b8', 0, 45, 0.5, 0.6, 1.4); phare.position.set(0, 0.9, 0.7); phare.target.position.set(0, 0, 9); corps.add(phare, phare.target);

  const e = { x: 0, y: 0, a: 0, v: 0, dir: 0, pench: 0, saut: 0, vs: 0, tour: 0, sol: 0.06, choc: 0 };
  function articuler(dt) {
    rAv.rotation.x += (e.v * dt) / 0.35; rAr.rotation.x = rAv.rotation.x;
    ped.rotation.x = e.tour; fourche.rotation.y = e.dir * 0.8; pivot.rotation.z = -e.pench; tete.rotation.y = e.dir * 0.7;
    for (const j of jambes) {
      const pied = V(j.s * 0.115, PED.y - Math.sin(e.tour) * j.s * 0.17, PED.z + Math.cos(e.tour) * j.s * 0.17), ch = pied.clone().add(V(0, 0.085, -0.03)), ha = V(j.s * 0.085, H.y, H.z), ge = genou(ha, ch, 0.43, 0.43); ge.x += j.s * 0.02;
      j.cu.entre(ha, ge); j.mo.entre(ge, ch); j.pi.position.copy(pied);
      const main = V(j.s * 0.265, 1.05, 0.2).add(V(0, 0, -j.s * Math.sin(e.dir * 0.8) * 0.26)), ep = V(j.s * 0.19, EP.y - 0.04, EP.z - 0.03), co = ep.clone().lerp(main, 0.5).add(V(j.s * 0.05, -0.07, -0.05)); j.ba.entre(ep, co); j.av.entre(co, main);
    }
  }
  /** k : { av, fr, gd, vite } ; W, deco, vie : le monde. */
  function avancer(dt, k, W, deco, vie) {
    const max = k.vite ? 12.5 : 8;
    if (k.av > 0 && e.v < max) e.v += dt * 3.4 * k.av * (1 - e.v / (max * 1.15)); else e.v -= dt * (0.35 + e.v * 0.07);
    if (k.fr) e.v -= dt * (e.v > 0.1 ? 8 : 1.6); e.v = Math.max(k.fr ? -1.6 : 0, e.v);
    e.dir += (k.gd * (0.62 / (1 + Math.abs(e.v) * 0.17)) - e.dir) * (1 - Math.exp(-dt * 7));
    const w = (e.v * Math.tan(e.dir)) / 1.04; e.a += w * dt; e.pench += (Math.max(-0.5, Math.min(0.5, (e.v * w) / 9.81)) - e.pench) * (1 - Math.exp(-dt * 6));
    if (e.v > 0.3 && k.av > 0) e.tour += dt * Math.min(9, 2.5 + e.v * 0.75);
    const pas = Math.max(1, Math.ceil((Math.abs(e.v) * dt) / 0.2)); let touche = false;
    for (let i = 0; i < pas; i++) { e.x += (Math.sin(e.a) * e.v * dt) / pas; e.y += (-Math.cos(e.a) * e.v * dt) / pas; touche = pousser(W, deco, vie) || touche; }
    if (touche) { if (Math.abs(e.v) > 3) e.choc = 0.35; e.v *= Math.exp(-dt * 6); } e.choc = Math.max(0, e.choc - dt);
    e.vs -= 15 * dt; e.saut += e.vs * dt; if (e.saut <= 0) { e.saut = 0; e.vs = 0; }
    e.sol += ((deco.bord(e.x, e.y) > 0 ? 0.17 : 0.06) - e.sol) * (1 - Math.exp(-dt * 14));
    corps.position.set(e.x, e.sol + e.saut, -e.y); corps.rotation.y = e.a; corps.rotation.x = -e.vs * 0.035; articuler(dt);
  }
  function pousser(W, deco, vie) {
    let t = false; const R = 0.42;
    for (let k = 0; k < 3; k++) {
      let b = false;
      for (const s of W.murs.autour(e.x, e.y, 1)) { const [px, py, d] = proche(s, e.x, e.y); if (d < R) { const nx = d > 1e-4 ? (e.x - px) / d : s[3] - s[1], ny = d > 1e-4 ? (e.y - py) / d : s[0] - s[2], l = Math.hypot(nx, ny) || 1; e.x = px + (nx / l) * (R + 0.002); e.y = py + (ny / l) * (R + 0.002); b = true; } }
      if (!b) break; t = true;
    }
    const cercle = (x, y, r) => { const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy), m = r + 0.32; if (d < m && d > 1e-4) { const X = x + (dx / d) * m, Y = y + (dy / d) * m; if (!W.dans(X, Y)) { e.x = X; e.y = Y; } t = true; } };
    for (const o of deco.obstacles.autour(e.x, e.y, 2)) cercle(...o);
    for (const v of vie.autos) if (Math.abs(v.x - e.x) < 5 && Math.abs(v.y - e.y) < 5) for (const k of [-1.35, 0, 1.35]) cercle(v.x + v.dx * k, v.y + v.dy * k, 0.92);
    return t;
  }
  return { e, corps, avancer, phare, sauter() { if (!e.saut) e.vs = 4.3; }, placer(x, y, a) { Object.assign(e, { x, y, a, v: 0, dir: 0, pench: 0 }); }, tete };
}
