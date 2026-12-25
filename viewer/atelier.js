// Atelier : pièces d'architecture servant à modeler les bâtiments publics d'après photo.
// Repère d'un modèle, en mètres : x vers la droite de la façade, y vers le haut, z vers celui qui regarde.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const T3 = `vec3 nf=normalize(cross(dFdx(vMonde),dFdy(vMonde)));vec3 an=abs(nf);vec2 tq=an.y>.6?vMonde.xz:vec2(an.x>an.z?vMonde.z:vMonde.x,vMonde.y);
float pas=length(fwidth(tq)),pres=1.-smoothstep(.01,.12,pas);`;
const grain = (couche, taille, f, bosse) => `if(reel>.5){${T3}vec3 m=matiere(${couche}.,tq/${taille.toFixed(1)});float t=fbm(tq*.35);
float cou=an.y>.6?0.:bruit(vec2(tq.x*2.,tq.y*.12));diffuseColor.rgb*=mix(1.,m.z,${f.toFixed(2)}*pres)*(.93+.12*t)*(1.-.09*smoothstep(.5,.95,cou));
gBosse=(an.y>.6?vec3(m.x,0.,m.y):an.x>an.z?vec3(0.,m.y,m.x):vec3(m.x,m.y,0.))*${bosse.toFixed(2)}*pres;}`;

export function fabriquer(eclairer) {
  const base = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  return {
    enduit: eclairer(base(), { bruits: true, couleur: grain(2, 2.6, .8, .3) }),
    pierre: eclairer(base(), { bruits: true, couleur: grain(3, 2.6, 1, .5) }),
    pave: eclairer(base(), { bruits: true, couleur: grain(1, 2, 1, .6) }),
    lisse: eclairer(base(), {}),
    panneau: (map) => eclairer(new THREE.MeshLambertMaterial({ map, alphaTest: .4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), {}),
    herbe: eclairer(base(), { bruits: true, couleur: grain(5, 2, 1, .5) }),
    verre: eclairer(base(), { bruits: true, fin: `{vec3 V=normalize(cameraPosition-vMonde),N=normalize(cross(dFdx(vMonde),dFdy(vMonde)));if(dot(N,V)<0.)N=-N;vec3 R=reflect(-V,normalize(N+(bruit(vMonde.xy*.7+vMonde.z)-.5)*.03));
float F=.1+.8*pow(1.-abs(dot(N,V)),4.);vec3 ref=mix(vec3(.3,.27,.23)*horizon,cielVers(vec3(R.x,max(R.y,.02),R.z)),smoothstep(-.05,.25,R.y))+halo*pow(max(dot(R,astre),0.),600.)*8.;outgoingLight+=ref*F;}` }),
  };
}

const C = new THREE.Color(), DEG = Math.PI / 180;
export class Piece {
  constructor() { this.g = {}; this.panneaux = []; this.pile = [new THREE.Matrix4()]; }
  get m() { return this.pile[this.pile.length - 1]; }
  /** Exécute f dans un repère déplacé, tourné (degrés autour de y) et mis à l'échelle. */
  dans(x, y, z, tour, f, ech = 1) {
    const e = Array.isArray(ech) ? ech : [ech, ech, ech];
    this.pile.push(this.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tour * DEG), new THREE.Vector3(...e)))); f(this); this.pile.pop(); return this;
  }
  /** Même geste à gauche et à droite de l'axe. */
  miroir(f) { f(this); this.dans(0, 0, 0, 0, f, [-1, 1, 1]); return this; }
  poser(geo, mat, couleur) {
    let g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(this.m);
    if (this.m.determinant() < 0) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i += 3) for (const a of [p, n]) { const t = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)]; a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, ...t); } }
    C.set(couleur); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.toArray(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); (this.g[mat] ??= []).push(g); return this;
  }
  /** Panneau peint : dessin(ctx, L, H) sur une toile de l × h mètres, face vers +z, centré en x, posé à y. Les zones vides restent ajourées. */
  panneau(x, y, z, l, h, res, dessin, rep = 1) {
    const g = new THREE.PlaneGeometry(l, h).translate(x, y + h / 2, z); g.applyMatrix4(this.m); this.panneaux.push([g, l / rep, h, res, dessin, rep]); return this;
  }
  /** Texte réel relevé sur la façade. */
  texte(t, x, y, z, l, h, c, fond = null, police = '600 PXpx "Arial Narrow", Arial, sans-serif') {
    return this.panneau(x, y, z, l, h, 60, (k, L, H) => { if (fond) { k.fillStyle = fond; k.fillRect(0, 0, L, H); } k.fillStyle = c; k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = police.replace('PX', H * .8); k.fillText(t, L / 2, H * .54, L * .97); });
  }
  /** Boîte : centre en x et z, posée à y. */
  boite(x, y, z, l, h, p, mat, c) { return this.poser(new THREE.BoxGeometry(l, h, p).translate(x, y + h / 2, z), mat, c); }
  cyl(x, y, z, r, h, mat, c, r2 = r, n = 24) { return this.poser(new THREE.CylinderGeometry(r2, r, h, n).translate(x, y + h / 2, z), mat, c); }
  sphere(x, y, z, r, mat, c, haut = 1, part = 1) { return this.poser(new THREE.SphereGeometry(r, 32, 16, 0, 6.2832, 0, Math.PI * part).scale(1, haut, 1).translate(x, y, z), mat, c); }
  /** Volume de révolution : profil [[r, y], …]. */
  tour(x, y, z, profil, mat, c, n = 32) { return this.poser(new THREE.LatheGeometry(profil.map((p) => new THREE.Vector2(...p)), n).translate(x, y, z), mat, c); }
  /** Prisme vertical : plan [[x, z], …] monté de y à y + h. */
  prisme(plan, y, h, mat, c) { return this.poser(new THREE.ExtrudeGeometry(new THREE.Shape(plan.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0), mat, c); }
  /** Profil dessiné dans le plan de la façade [[x, y], …], d'épaisseur p, face avant à z. */
  decoupe(profil, z, p, mat, c, trous = []) {
    const s = profil.getPoints ? profil : new THREE.Shape(profil.map((q) => new THREE.Vector2(...q))); for (const t of trous) s.holes.push(t);
    return this.poser(new THREE.ExtrudeGeometry(s, { depth: p, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, z - p), mat, c);
  }
  /** Toit à croupes sur un rectangle ; faite = longueur du faîtage. */
  croupe(x, y, z, l, p, h, faite, mat, c) {
    const a = l / 2, b = p / 2, f = faite / 2, S = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b], [-f, h, 0], [f, h, 0]], F = [[0, 1, 5], [0, 5, 4], [1, 2, 5], [2, 3, 4], [2, 4, 5], [3, 0, 4]];
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(F.flat().flatMap((i) => [S[i][0] + x, S[i][1] + y, S[i][2] + z]), 3)); g.computeVertexNormals(); return this.poser(g, mat, c);
  }
  /** Mur percé dans le plan z : ouvertures {x, y, l, h, arc, type}, x au centre, y depuis le pied du mur. */
  mur(x0, x1, y0, y1, z, e, mat, c, ouv = [], opt = {}) {
    const trous = ouv.map((o) => baie(o, 0, y0));
    this.decoupe([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z, e, mat, c, trous);
    for (const o of ouv) { if (o.vide) continue; const r = Math.min(o.retrait ?? .25, e - .02), s = new THREE.Shape(baie(o, 0, y0).getPoints(12)); // vitre en retrait, puis menuiserie
      this.poser(new THREE.ShapeGeometry(s).translate(0, 0, z - r), 'verre', o.verre ?? opt.verre ?? '#26333b');
      const bois = o.cadre ?? opt.cadre; if (bois) { const k = .07, nx = o.nx ?? opt.nx ?? 2, ny = o.ny ?? opt.ny ?? 1;
        for (let i = 0; i <= nx; i++) this.boite(o.x - o.l / 2 + o.l * i / nx, y0 + o.y, z - r + .04, k, o.h - (o.arc ? o.l * .12 : 0), .08, 'lisse', bois);
        for (let i = 0; i <= ny; i++) this.boite(o.x, y0 + o.y + (o.h - (o.arc ? o.l / 2 : k)) * i / ny, z - r + .04, o.l, k, .08, 'lisse', bois); } }
    return this;
  }
  /** Volume rectangulaire à quatre murs percés. Chaque face reçoit une fonction (longueur) → ouvertures. */
  bloc(x, z, l, p, y0, y1, e, mat, c, faces = {}, opt = {}) {
    const f = (tour, long, dist, o) => this.dans(x, 0, z, tour, (q) => q.mur(-long / 2, long / 2, y0, y1, dist / 2, e, mat, c, o ? o(long) : [], opt));
    f(0, l, p, faces.avant); f(180, l, p, faces.arriere ?? faces.avant); f(90, p, l, faces.cote ?? faces.avant); f(-90, p, l, faces.cote2 ?? faces.cote ?? faces.avant); return this;
  }
  /** Marches descendant vers +z. */
  marches(x, z, l, n, mat, c, h = .16, g = .32) { for (let i = 0; i < n; i++) this.boite(x, 0, z + (n - i) * g / 2, l, h * (i + 1), (n - i) * g, mat, c); return this; }
  colonnes(xs, y, z, r, h, mat, c, r2 = r * .88) { for (const x of xs) { this.cyl(x, y, z, r, h, mat, c, r2, 20); this.boite(x, y, z, r * 2.5, .25, r * 2.5, mat, c); this.boite(x, y + h - .3, z, r * 2.5, .3, r * 2.5, mat, c); } return this; }
  monter(mats) {
    const o = new THREE.Group();
    for (const [k, l] of Object.entries(this.g)) { const m = new THREE.Mesh(mergeGeometries(l.map((g) => { for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(a)) g.deleteAttribute(a); return g; })), mats[k]); m.castShadow = k !== 'verre'; m.receiveShadow = true; o.add(m); }
    for (const [g, l, h, res, dessin, rep] of this.panneaux) {
      const c = document.createElement('canvas'), q = Math.min(res, 2048 / Math.max(l, h)); c.width = Math.max(8, Math.round(l * q)); c.height = Math.max(8, Math.round(h * q)); dessin(c.getContext('2d'), c.width, c.height);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep !== 1) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = rep; }
      const m = new THREE.Mesh(g, mats.panneau(t)); m.receiveShadow = true; o.add(m);
    }
    return o;
  }
}
/** Contour d'une baie rectangulaire, cintrée (arc: true) ou en arc brisé (arc: 'ogive', 'fer' pour l'arc outrepassé). */
export function baie(o, dx = 0, dy = 0) {
  const p = new THREE.Path(), a = o.x - o.l / 2 + dx, b = o.x + o.l / 2 + dx, y = o.y + dy, h = y + o.h, r = o.l / 2;
  p.moveTo(a, y); p.lineTo(b, y);
  if (o.arc === true) { p.lineTo(b, h - r); p.absarc(o.x + dx, h - r, r, 0, Math.PI, false); }
  else if (o.arc === 'ogive') { p.lineTo(b, h - r * 1.5); p.quadraticCurveTo(b, h - r * .55, o.x + dx, h); p.quadraticCurveTo(a, h - r * .55, a, h - r * 1.5); }
  else if (o.arc === 'fer') { const R = r * 1.18, cy = h - R; p.lineTo(b, cy - Math.sqrt(R * R - r * r)); p.absarc(o.x + dx, cy, R, -Math.acos(r / R), Math.PI + Math.acos(r / R), false); }
  else { p.lineTo(b, h); p.lineTo(a, h); }
  p.closePath(); return p;
}
/** n positions régulières entre a et b, bords exclus. */
export const rang = (n, a, b) => Array.from({ length: n }, (_, i) => a + (b - a) * (i + .5) / n);
/** Rangées de fenêtres : colonnes xs, étages ys. */
export const grille = (xs, ys, o) => ys.flatMap((y) => xs.map((x) => ({ x, y, ...o })));
