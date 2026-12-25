import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';

/* Repère : x = est, y = altitude, z = sud, en mètres. */
const $ = (id) => document.getElementById(id);
const pause = () => new Promise((f) => setTimeout(f));
const LAT = 14.67, LON = -17.44;
const tactile = matchMedia('(pointer:coarse)').matches;

const renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true, logarithmicDepthBuffer: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, tactile ? 1.75 : 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 5, 60000);
const controles = new MapControls(camera, renderer.domElement);
Object.assign(controles, { enableDamping: true, dampingFactor: .09, maxPolarAngle: 1.45, minDistance: 70, maxDistance: 19000, zoomToCursor: true, keyPanSpeed: 25 });
controles.listenToKeyEvents(renderer.domElement);

// ---------------------------------------------------------------- données
const lire = async (f) => { const r = await fetch('data/' + f); if (!r.ok) throw new Error(f); return r; };
const [D, relief, image, tEau, tCiel] = await Promise.all([
  lire('ville.json').then((r) => r.json()),
  lire('relief.json').then((r) => r.json()).then((z) => new Int16Array(z)),
  ...['satellite.jpg', 'eau.png', 'ciel.jpg'].map((f) => new THREE.TextureLoader().loadAsync('data/' + f)),
]).catch((e) => { $('attente').textContent = 'La carte n’a pas pu être chargée. Rechargez la page.'; throw e; });
const [IX, IY, IL, IH] = D.image, [NC, NL, PAS] = D.relief;
const points = (a) => { const p = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) p.push(new THREE.Vector2((x += a[i]) / 10, (y += a[i + 1]) / 10)); return p; };

/** Altitude du sol, interpolée sur les mêmes triangles que le maillage affiché. */
function alt(x, y) {
  const c = Math.min(NC - 1.001, Math.max(0, (x - IX) / PAS - .5)), l = Math.min(NL - 1.001, Math.max(0, (IY - y) / PAS - .5));
  const i = Math.floor(c), j = Math.floor(l), u = c - i, v = l - j, k = j * NC + i;
  const a = relief[k], b = relief[k + 1], d = relief[k + NC], e = relief[k + NC + 1];
  return (u + v <= 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v)) / 10;
}

// ---------------------------------------------------------------- lumière et ciel
const soleil = new THREE.DirectionalLight(), ciel = new THREE.HemisphereLight();
soleil.castShadow = true;
soleil.shadow.mapSize.setScalar(tactile ? 2048 : 4096);
soleil.shadow.radius = 2.5;
scene.add(soleil, soleil.target, ciel);
const versSoleil = new THREE.Vector3();
const uCiel = { zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, halo: { value: new THREE.Color() }, astre: { value: versSoleil },
  tCiel: { value: tCiel }, cadre: { value: new THREE.Vector4(...D.ciel) }, tEau: { value: tEau } };
const CIEL = `uniform vec3 zenith,horizon,halo,astre;
vec3 cielVers(vec3 d){float s=max(dot(d,astre),0.);return mix(horizon,zenith,pow(clamp(d.y,0.,1.),.5))+halo*(pow(s,6.)*.16+pow(s,48.)*.3);}`;
/** Lumière du ciel réduite là où les bâtiments le cachent (carte calculée d'après les volumes). */
function eclairer(mat, { entete = '', carte = '', fin = '', murs = false } = {}) {
  mat.customProgramCacheKey = () => entete.length + '|' + fin.length + '|' + murs;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uCiel);
    s.vertexShader = `varying vec3 vMonde;${murs ? 'attribute float niveau;varying float vNiveau;' : ''}\n` + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\nvMonde=(modelMatrix*vec4(transformed,1.)).xyz;${murs ? 'vNiveau=niveau;vMonde+=normal*3.;' : ''}`);
    s.fragmentShader = `varying vec3 vMonde;${murs ? 'varying float vNiveau;' : ''}uniform sampler2D tCiel,tEau;uniform vec4 cadre;${CIEL}\n${entete}\n` + s.fragmentShader
      .replace('#include <map_fragment>', carte || '#include <map_fragment>')
      .replace('#include <aomap_fragment>', `vec2 uc=vec2(vMonde.x-cadre.x,cadre.y+vMonde.z)/cadre.zw;float libre=1.;
if(all(greaterThan(uc,vec2(0.)))&&all(lessThan(uc,vec2(1.))))libre=texture2D(tCiel,vec2(uc.x,1.-uc.y)).r;
${murs ? 'libre=mix(libre*.62,1.,pow(clamp(vNiveau,0.,1.),.7));' : ''}
reflectedLight.indirectDiffuse*=mix(vec3(.5,.47,.45),vec3(1.),libre)*(.25+.75*libre);`)
      .replace('#include <opaque_fragment>', fin + '\n#include <opaque_fragment>');
  };
  return mat;
}
const voute = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: uCiel,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=0.;}',
  fragmentShader: 'varying vec3 d;' + CIEL + 'void main(){vec3 n=normalize(d);gl_FragColor=vec4(cielVers(n)+halo*smoothstep(.99985,.99995,dot(n,astre))*6.,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
}));
voute.renderOrder = -1; voute.frustumCulled = false;
scene.add(voute);
scene.fog = new THREE.Fog(0xffffff, 1, 2);

/** Position réelle du soleil à Dakar (UTC+0) aujourd'hui, à l'heure donnée. */
function placerSoleil(h) {
  const t = new Date(), jour = (Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - Date.UTC(t.getFullYear(), 0, 0)) / 864e5;
  const r = Math.PI / 180, b = 2 * Math.PI * (jour - 81) / 365;
  const decl = 23.45 * r * Math.sin(b), eq = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const H = (h + LON / 15 + eq / 60 - 12) * 15 * r, f = LAT * r;
  const haut = Math.sin(f) * Math.sin(decl) + Math.cos(f) * Math.cos(decl) * Math.cos(H);
  versSoleil.set(-Math.cos(decl) * Math.sin(H), haut, -(Math.cos(f) * Math.sin(decl) - Math.sin(f) * Math.cos(decl) * Math.cos(H))).normalize();
  const bas = 1 - THREE.MathUtils.smoothstep(haut, .05, .5);
  soleil.color.set('#fff6e8').lerp(new THREE.Color('#ffbd80'), bas * .85);
  soleil.intensity = 2.5 / Math.max(.42, haut) * (1 - .25 * bas);
  ciel.color.set('#dcebff').lerp(new THREE.Color('#c9cfe6'), bas); ciel.groundColor.set('#b7a58c');
  ciel.intensity = 1.6 - .35 * bas;
  uCiel.zenith.value.set('#4d86bb').lerp(new THREE.Color('#587aa6'), bas);
  uCiel.horizon.value.set('#cfdfe9').lerp(new THREE.Color('#f0d3b4'), bas);
  uCiel.halo.value.copy(soleil.color).multiplyScalar(.8 + .6 * bas);
  scene.fog.color.copy(uCiel.horizon.value);
  $('heure').textContent = `${Math.floor(h)} h ${String(Math.round(h % 1 * 60)).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- sol
image.colorSpace = THREE.SRGBColorSpace;
image.anisotropy = renderer.capabilities.getMaxAnisotropy();
{
  const pos = new Float32Array(NC * NL * 3), uv = new Float32Array(NC * NL * 2), idx = new Uint32Array((NC - 1) * (NL - 1) * 6);
  for (let j = 0, k = 0; j < NL; j++) for (let i = 0; i < NC; i++, k++) {
    const x = (i + .5) * PAS, y = (j + .5) * PAS;
    pos.set([IX + x, relief[k] / 10, -(IY - y)], k * 3); uv.set([x / IL, 1 - y / IH], k * 2);
  }
  for (let j = 0, q = 0; j < NL - 1; j++) for (let i = 0; i < NC - 1; i++) { const a = j * NC + i; for (const v of [a, a + NC, a + 1, a + 1, a + NC, a + NC + 1]) idx[q++] = v; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const m = eclairer(new THREE.MeshLambertMaterial({ map: image }), {
  // Interpolation bicubique : l'image de 10 m reste douce de près, sans escalier.
    entete: `vec4 cub(float v){vec4 n=vec4(1.,2.,3.,4.)-v,s=n*n*n;float x=s.x,y=s.y-4.*s.x,z=s.z-4.*s.y+6.*s.x;return vec4(x,y,z,6.-x-y-z)/6.;}
vec4 bicubique(sampler2D t,vec2 uv){vec2 T=vec2(textureSize(t,0)),p=uv*T-.5,f=fract(p);p-=f;vec4 a=cub(f.x),b=cub(f.y),c=p.xxyy+vec2(-.5,1.5).xyxy,s=vec4(a.xz+a.yw,b.xz+b.yw),o=(c+vec4(a.yw,b.yw)/s)/T.xxyy;float x=s.x/(s.x+s.y),y=s.z/(s.z+s.w);
return mix(mix(textureLod(t,o.yw,0.),textureLod(t,o.xw,0.),x),mix(textureLod(t,o.yz,0.),textureLod(t,o.xz,0.),x),y);}
float ha(vec2 p){p=fract(p*vec2(.1234,.4562)+.17);p+=dot(p,p.yx+3.345);return fract((p.x+p.y)*p.x*17.3);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ha(i),ha(i+vec2(1,0)),f.x),mix(ha(i+vec2(0,1)),ha(i+1.),f.x),f.y);}
float houle(vec2 p){return vn(p/23.)*1.1+vn(p.yx/9.+7.)*.45+vn(p/3.7+3.)*.16;}`,
    carte: `vec2 px=fwidth(vMapUv)*vec2(textureSize(map,0));
diffuseColor*=mix(bicubique(map,vMapUv),texture2D(map,vMapUv),smoothstep(.4,1.,max(px.x,px.y)));`,
    // Mer : la couleur reste celle du satellite, on y ajoute le reflet du ciel et du soleil.
    fin: `float mer=texture2D(tEau,vMapUv).r;if(mer>.01){
vec3 V=normalize(cameraPosition-vMonde);vec2 p=vMonde.xz;float pas=length(fwidth(p)),e=1.2,net=1.-smoothstep(1.,9.,pas);
vec2 g=vec2(houle(p+vec2(e,0.))-houle(p-vec2(e,0.)),houle(p+vec2(0.,e))-houle(p-vec2(0.,e)))/(2.*e)*net;
vec3 N=normalize(vec3(-g.x*.8,1.,-g.y*.8));float F=.02+.5*pow(1.-max(dot(N,V),0.),5.);
vec3 R=reflect(-V,N);R.y=abs(R.y);vec3 H=normalize(V+astre);float et=mix(60.,420.,net);
vec3 eclat=halo*pow(max(dot(N,H),0.),et)*(.25+net*1.1);
outgoingLight=mix(outgoingLight,outgoingLight*(1.-F)+cielVers(R)*F+eclat,mer);}`,
  });
  const sol = new THREE.Mesh(g, m); sol.receiveShadow = true; scene.add(sol);
}

// ---------------------------------------------------------------- bâtiments
const bati = new THREE.Group(), blocs = new Map();
scene.add(bati);
const cote = 600, toit = new THREE.Color(), blanc = new THREE.Color('#f4f1ea');
D.batiments.forEach((b, n) => {
  const bords = b[0].map(points);
  bords.forEach((p, i) => { if (THREE.ShapeUtils.isClockWise(p) === (i === 0)) p.reverse(); });
  b.bords = bords;
  let x = 0, y = 0, bas = 1e9; for (const p of bords[0]) { x += p.x; y += p.y; bas = Math.min(bas, alt(p.x, p.y)); }
  b.x = x / bords[0].length; b.y = y / bords[0].length; b.bas = bas;
  b.haut = (b[1] === null ? Math.max(...bords[0].map((p) => alt(p.x, p.y))) + .5 : bas + b[1] / 10);
  const cle = Math.floor(b.x / cote) + ',' + Math.floor(b.y / cote);
  (blocs.get(cle) ?? blocs.set(cle, []).get(cle)).push(n);
});
function volume(b, T, grossir = 0) {
  const { bords, haut } = b, pied = b.bas - 2;
  for (const p of bords) for (let i = 0; i < p.length; i++) {
    const a = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c.x - a.x, c.y - a.y); if (!l) continue;
    const nx = (c.y - a.y) / l, ny = -(c.x - a.x) / l, h = haut + grossir, gx = nx * grossir, gy = ny * grossir;
    T(a.x + gx, pied, a.y + gy, nx, 0, ny, 0); T(c.x + gx, pied, c.y + gy, nx, 0, ny, 0); T(c.x + gx, h, c.y + gy, nx, 0, ny, 1);
    T(a.x + gx, pied, a.y + gy, nx, 0, ny, 0); T(c.x + gx, h, c.y + gy, nx, 0, ny, 1); T(a.x + gx, h, a.y + gy, nx, 0, ny, 1);
  }
  const [c, ...t] = bords, tous = c.concat(...t);
  for (const f of THREE.ShapeUtils.triangulateShape(c, t)) for (const k of f) T(tous[k].x, haut + grossir, tous[k].y, 0, 1, 0, 2);
}
const matBati = eclairer(new THREE.MeshLambertMaterial({ vertexColors: true }), { murs: true });
let fait = 0;
for (const liste of blocs.values()) {
  const pos = [], nor = [], col = [], ids = [], niv = [];
  for (const n of liste) {
    const b = D.batiments[n];
    // Le pixel de 10 m mêle toit, ombre et rue : on garde la nuance, adoucie, et on resserre la clarté.
    toit.set(b[5]); const l = toit.r * .3 + toit.g * .6 + toit.b * .1, vise = .3 + .75 * Math.min(.5, l) , f = vise / Math.max(.03, l), s = Math.min(1, .75 * Math.min(1, l / .16));
    toit.setRGB(...[toit.r, toit.g, toit.b].map((v) => vise + (v * f - vise) * s));
    const mur = blanc.clone().multiplyScalar(.7);
    volume(b, (x, h, y, nx, nh, ny, z) => {
      pos.push(x, h, -y); nor.push(nx * 127, nh * 127, -ny * 127); ids.push(n);
      const c = z === 2 ? toit : mur; niv.push(z ? 1 : 0);
      col.push(...[c.r, c.g, c.b].map((v) => Math.min(255, v * 255)));
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col), 3, true));
  g.setAttribute('niveau', new THREE.BufferAttribute(new Uint8Array(niv), 1));
  g.ids = new Uint32Array(ids);
  const m = new THREE.Mesh(g, matBati); m.castShadow = m.receiveShadow = true; bati.add(m);
  if (++fait % 12 === 0) await pause();
}

// ---------------------------------------------------------------- rues : tracés OSM drapés sur le relief
const LARG = [2.2, 4, 5.5, 7, 9, 11];
const matRues = eclairer(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .94, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
const rues = new THREE.Group(); scene.add(rues);
{
  const pos = [], col = [], teintes = ['#bdb8ae', '#cbc7be', '#d6d2c8', '#dcd6c4', '#e4d9b4', '#e6d3a0'].map((c) => new THREE.Color(c));
  const tri = (c, ...p) => { for (const [x, y] of p) { pos.push(x, alt(x, y) + .45, -y); col.push(c.r, c.g, c.b); } };
  D.rues.sort((a, b) => a[1] - b[1]);
  for (const r of D.rues) {
    const brut = points(r[0]), p = [brut[0]], w = LARG[r[1]] / 2, c = teintes[r[1]];
    for (let i = 1; i < brut.length; i++) { const n = Math.ceil(brut[i].distanceTo(brut[i - 1]) / 15); for (let k = 1; k <= n; k++) p.push(brut[i - 1].clone().lerp(brut[i], k / n)); }
    r.p = p; r.l = p.reduce((s, v, i) => s + (i ? v.distanceTo(p[i - 1]) : 0), 0);
    const bord = p.map((v, i) => {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], d = b.clone().sub(a).normalize();
      const u = i && i < p.length - 1 ? v.clone().sub(a).normalize() : d, e = w / Math.max(.6, Math.abs(d.dot(u)));
      return [[v.x - d.y * e, v.y + d.x * e], [v.x + d.y * e, v.y - d.x * e]];
    });
    for (let i = 1; i < p.length; i++) { const [a, b] = bord[i - 1], [e, f] = bord[i]; tri(c, a, b, f); tri(c, a, f, e); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const m = new THREE.Mesh(g, matRues); m.receiveShadow = true; rues.add(m);
}

// ---------------------------------------------------------------- arbres relevés dans OSM
{
  const g = new THREE.IcosahedronGeometry(2.6, 1); g.scale(1, .85, 1); g.translate(0, 4.2, 0);
  const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: '#5c7a44' }), D.arbres.length), M = new THREE.Matrix4();
  D.arbres.forEach(([x, y], i) => m.setMatrixAt(i, M.makeTranslation(x / 10, alt(x / 10, y / 10), -y / 10)));
  m.castShadow = true; m.frustumCulled = false; scene.add(m);
}

// ---------------------------------------------------------------- noms
const noms = [];
const nommer = (texte, x, y, cls, prio, portee) => noms.push({ texte, v: new THREE.Vector3(x, alt(x, y) + (cls === 'l' ? 25 : 8), -y), cls, prio, portee });
for (const [t, x, y, g] of D.quartiers) nommer(t, x / 10, y / 10, 'q' + g, g ? 100 : 80, g ? 30000 : 8000);
for (const [t, x, y, a] of D.lieux) nommer(t, x / 10, y / 10, 'l', 40 + Math.min(30, a / 1000), a > 8000 ? 2600 : 900);
const voies = new Map();
for (const r of D.rues) if (r[2]) (voies.get(r[2]) ?? voies.set(r[2], []).get(r[2])).push(r);
for (const [t, l] of voies) {
  l.sort((a, b) => b.l - a.l);
  for (const r of l.slice(0, 1 + Math.floor(l.length / 14))) { const m = r.p[r.p.length >> 1]; nommer(t, m.x, m.y, 'r', 10 + r[1] * 5, 450 + r[1] * 420); }
}
noms.sort((a, b) => b.prio - a.prio);
const P = new THREE.Vector3(), rayon = new THREE.Raycaster();
function ecrire() {
  const L = innerWidth, H = innerHeight, pris = [], max = L < 700 ? 22 : 48, d0 = camera.position.distanceTo(controles.target);
  for (const n of noms) {
    const d = camera.position.distanceTo(n.v); let ok = $('c-noms').checked && d < n.portee && pris.length < max && !(n.cls[0] === 'q' && d0 < 500);
    if (ok) {
      P.copy(n.v).project(camera); const x = (P.x + 1) / 2 * L, y = (1 - P.y) / 2 * H, w = n.texte.length * (n.cls === 'q1' ? 4.8 : 3.8) + 8;
      ok = P.z < 1 && x > w && x < L - w && y > 70 && y < H - 70 && !pris.some((q) => Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - y) < 24 || q[3] === n.texte && Math.hypot(q[0] - x, q[1] - y) < 620);
      if (ok) {
        if (!n.e) { n.e = document.createElement('span'); n.e.className = n.cls; n.e.textContent = n.texte; $('noms').append(n.e); }
        pris.push([x, y, w, n.texte]); n.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
      }
    }
    if (n.e) n.e.hidden = !ok;
  }
}

// ---------------------------------------------------------------- choisir un bâtiment
const marque = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: '#f5b52e', emissive: '#5a3a00' }));
marque.visible = false; marque.frustumCulled = false; scene.add(marque);
const USAGES = { apartments: 'Immeuble d’habitation', house: 'Maison', residential: 'Habitation', school: 'École', university: 'Université', hospital: 'Hôpital', mosque: 'Mosquée', church: 'Église', cathedral: 'Cathédrale', hotel: 'Hôtel', commercial: 'Commerces', retail: 'Commerces', office: 'Bureaux', government: 'Administration', public: 'Bâtiment public', industrial: 'Industrie', warehouse: 'Entrepôt', train_station: 'Gare', stadium: 'Stade', roof: 'Auvent', garage: 'Garage' };
const SRC = ['Hauteur estimée par satellite (Google, 2023).', '', 'Hauteur saisie dans OpenStreetMap.', 'Bâtiment détecté par satellite : son contour est approximatif, comme sa hauteur (Google, 2023).'];
function choisir(n) {
  marque.visible = n !== null; $('fiche').hidden = n === null; redessiner();
  if (n === null) return;
  const b = D.batiments[n], pos = [], nor = [];
  volume(b, (x, h, y, nx, nh, ny) => { pos.push(x, h, -y); nor.push(nx, nh, -ny); }, .25);
  marque.geometry.dispose(); marque.geometry = new THREE.BufferGeometry();
  marque.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); marque.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const f = $('fiche').lastElementChild, e = (t, s) => { const x = document.createElement(t); x.textContent = s; f.append(x); return x; };
  f.replaceChildren(); e('h2', b[3] ?? USAGES[b[4]] ?? 'Bâtiment sans nom');
  if (b[1] === null) e('p', 'Hauteur inconnue. Seul le contour est affiché.');
  else { e('p', '').append(Object.assign(document.createElement('strong'), { textContent: Math.round(b[1] / 10) + ' m' })); e('p', SRC[b[2]]); }
}
let appui;
renderer.domElement.addEventListener('pointerdown', (e) => { appui = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!appui || Math.hypot(e.clientX - appui[0], e.clientY - appui[1]) > 5 || !bati.visible) return;
  rayon.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const t = rayon.intersectObject(bati)[0]; choisir(t ? t.object.geometry.ids[t.face.a] : null);
});

// ---------------------------------------------------------------- déplacements
let vol = null, sale = true;
const redessiner = () => { sale = true; };
/** Vole vers (x, y) ; cap en degrés, inclinaison en degrés depuis la verticale. */
function aller(x, y, distance, cap = null, incl = null, direct = false) {
  const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controles.target)), arr = new THREE.Vector3(x, alt(x, y), -y);
  const th = cap === null ? s.theta : -cap * Math.PI / 180, ecart = Math.atan2(Math.sin(th - s.theta), Math.cos(th - s.theta));
  vol = { t: direct || matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 0, c0: controles.target.clone(), c1: arr, s0: s, s1: new THREE.Spherical(distance, incl === null ? s.phi : Math.max(.001, incl * Math.PI / 180), s.theta + ecart) };
  redessiner();
}
function suivreVol(dt) {
  if (!vol) return;
  vol.t = Math.min(1, vol.t + dt / 1.6); const k = vol.t * vol.t * (3 - 2 * vol.t), { s0, s1 } = vol, mix = THREE.MathUtils.lerp;
  controles.target.lerpVectors(vol.c0, vol.c1, k);
  const bosse = Math.sin(Math.PI * k) * vol.c0.distanceTo(vol.c1) * .35;
  camera.position.setFromSpherical(new THREE.Spherical(Math.exp(mix(Math.log(s0.radius), Math.log(s1.radius), k)) + bosse, mix(s0.phi, s1.phi, k), mix(s0.theta, s1.theta, k))).add(controles.target);
  if (vol.t === 1) vol = null; redessiner();
}
controles.addEventListener('start', () => { vol = null; });
controles.addEventListener('change', redessiner);
const zoomer = (f) => { const d = camera.position.distanceTo(controles.target); aller(controles.target.x, -controles.target.z, THREE.MathUtils.clamp(d * f, 70, 19000)); };
$('plus').onclick = () => zoomer(.55); $('moins').onclick = () => zoomer(1.8);
$('nord').onclick = () => aller(controles.target.x, -controles.target.z, camera.position.distanceTo(controles.target), 0);
$('incliner').onclick = () => { const plat = controles.getPolarAngle() < .1; aller(controles.target.x, -controles.target.z, camera.position.distanceTo(controles.target), null, plat ? 58 : 0); };

// ---------------------------------------------------------------- recherche
const lieux = new Map();
for (const [t, l] of voies) { const m = l[0].p[l[0].p.length >> 1]; lieux.set(t, [m.x, m.y, 420]); }
for (const [t, x, y] of D.quartiers) lieux.set(t, [x / 10, y / 10, 1500]);
for (const [t, x, y, a] of D.lieux) lieux.set(t, [x / 10, y / 10, Math.max(380, Math.sqrt(a) * 4)]);
$('liste').append(...[...lieux.keys()].sort((a, b) => a.localeCompare(b, 'fr')).map((t) => new Option(t, t)));
const plat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ').trim();
const index = [...lieux.keys()].map((t) => [plat(t), t]).sort((a, b) => a[0].length - b[0].length);
function chercher() {
  const q = plat($('q').value); if (!q) return;
  const t = (index.find((i) => i[0] === q) ?? index.find((i) => i[0].startsWith(q)) ?? index.find((i) => q.split(/\s+/).every((m) => i[0].includes(m))))?.[1];
  $('reponse').textContent = t ? '' : 'Aucun nom correspondant dans les données.';
  if (t) { $('q').value = t; $('q').blur(); aller(...lieux.get(t), null, 55); }
}
$('recherche').onsubmit = (e) => { e.preventDefault(); chercher(); };
$('q').oninput = (e) => { $('reponse').textContent = ''; if (lieux.has(e.target.value) && e.inputType !== 'insertText') chercher(); };

// ---------------------------------------------------------------- réglages
$('h').oninput = () => { placerSoleil(+$('h').value); redessiner(); };
$('c-rues').onchange = (e) => { rues.visible = e.target.checked; redessiner(); };
$('c-bati').onchange = (e) => { bati.visible = e.target.checked; if (!e.target.checked) choisir(null); redessiner(); };
$('c-noms').onchange = redessiner;
$('infos').onclick = () => { $('sources').hidden = false; $('sources').querySelector('button').focus(); };
$('fiche').querySelector('button').onclick = () => choisir(null);
$('sources').querySelector('button').onclick = () => { $('sources').hidden = true; $('infos').focus(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('sources').hidden = true; choisir(null); } });

// ---------------------------------------------------------------- boucle : on ne redessine que si quelque chose change
function dimensionner() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); redessiner(); }
addEventListener('resize', dimensionner);
const ombreAxe = new THREE.Vector3();
function preparerVue() {
  const c = controles.target, sol = alt(c.x, -c.z), mini = alt(camera.position.x, -camera.position.z) + 12;
  if (camera.position.y < mini) camera.position.y = mini;
  const d = camera.position.distanceTo(c), haut = camera.position.y;
  camera.near = Math.max(2, Math.min(haut - 95, d) * .3); camera.far = Math.max(16000, d * 4); camera.updateProjectionMatrix();
  scene.fog.near = Math.max(1500, d * 1.2); scene.fog.far = Math.max(17000, d * 5);
  // Ombres nettes là où on regarde : l'emprise suit la distance.
  const e = THREE.MathUtils.clamp(d * .95, 220, 4200), o = soleil.shadow.camera, pas = 2 * e / soleil.shadow.mapSize.x;
  ombreAxe.set(Math.round(c.x / pas / 8) * pas * 8, sol, Math.round(c.z / pas / 8) * pas * 8);
  soleil.target.position.copy(ombreAxe); soleil.position.copy(ombreAxe).addScaledVector(versSoleil, 5000);
  Object.assign(o, { left: -e, right: e, top: e, bottom: -e, near: 100, far: 10000 }); o.updateProjectionMatrix();
  soleil.shadow.bias = -.00015; soleil.shadow.normalBias = Math.max(.3, pas * 1.2);
  $('nord').firstElementChild.style.transform = `rotate(${controles.getAzimuthalAngle()}rad)`;
  $('incliner').textContent = controles.getPolarAngle() < .1 ? '3D' : '2D';
}
let avant = performance.now();
function image_(t) {
  const dt = Math.min(.4, (t - avant) / 1000); avant = t;
  suivreVol(dt); controles.update();
  if (sale) { sale = false; preparerVue(); renderer.render(scene, camera); ecrire(); }
  requestAnimationFrame(image_);
}
placerSoleil(+$('h').value); dimensionner();
camera.position.set(0, 100, 100);
aller(330, 700, innerWidth < 700 ? 1900 : 1500, 20, 60, true);
suivreVol(1);
document.body.dataset.etat = 'pret';
requestAnimationFrame(image_);
window.carte = { D, aller, choisir, renderer, redessiner, camera, controles, lieux, bati };
