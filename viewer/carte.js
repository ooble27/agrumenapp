import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { reperer, dresser } from './monuments.js';
import { alea, styleDe, matieres, habiller, BRUITS, FACADE, SOL } from './realiste.js';
import { Reseau } from './reseau.js';
import { dessiner, trajet, nomArret } from './circulation.js';
import { quartiers } from './quartiers.js';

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
Object.assign(controles, { enableDamping: true, dampingFactor: .09, maxPolarAngle: 1.45, minDistance: 45, maxDistance: 19000, zoomToCursor: true, keyPanSpeed: 25 });
controles.listenToKeyEvents(renderer.domElement);

// ---------------------------------------------------------------- données
const lire = async (f) => { const r = await fetch('data/' + f); if (!r.ok) throw new Error(f); return r; };
const [D, N, relief, R, tMat, image, tEau, tCiel, tRues] = await Promise.all([
  lire('ville.json').then((r) => r.json()),
  lire('reseau.json').then((r) => r.json()),
  lire('relief.json').then((r) => r.json()).then((z) => new Int16Array(z)),
  lire('realisme.json').then((r) => r.json()),
  matieres('data/matieres.jpg', renderer),
  ...['satellite.jpg', 'eau.png', 'ciel.jpg', 'rues.png'].map((f) => new THREE.TextureLoader().loadAsync('data/' + f)),
]).catch((e) => { $('attente').textContent = 'La carte n’a pas pu être chargée. Rechargez la page.'; throw e; });
const [IX, IY, IL, IH] = D.image, [NC, NL, PAS] = D.relief;
const net = new Reseau(N);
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
  tCiel: { value: tCiel }, cadre: { value: new THREE.Vector4(...D.ciel) }, tEau: { value: tEau },
  tRues: { value: tRues }, cadreR: { value: new THREE.Vector4(...R.cadre) }, matieres: { value: tMat }, reel: { value: 1 }, relais: { value: 1 } }; // relais : lumière renvoyée par les murs et le sol
for (const t of [tEau, tCiel, tRues]) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
const CIEL = `uniform vec3 zenith,horizon,halo,astre;
vec3 cielVers(vec3 d){float s=max(dot(d,astre),0.);return mix(horizon,zenith,pow(clamp(d.y,0.,1.),.5))+halo*(pow(s,6.)*.16+pow(s,48.)*.3);}`;
/** Lumière du ciel réduite là où les bâtiments le cachent (carte calculée d'après les volumes). */
function eclairer(mat, { entete = '', carte = '', couleur = '', fin = '', murs = false, bruits = false, voie = false } = {}) {
  const cle = 'e' + (eclairer.n = (eclairer.n ?? 0) + 1); // sans clé propre, three partagerait un seul programme
  mat.customProgramCacheKey = () => cle;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uCiel);
    s.vertexShader = `varying vec3 vMonde;${voie ? 'attribute vec4 aVoie;varying vec4 vVoie;' : ''}${murs ? 'uniform float reel;attribute vec4 aMur;attribute vec3 aBat;attribute float aHaut;varying vec4 vMur;flat varying vec3 vBat;varying vec3 vNorM,vPied;varying float vNiveau;' : ''}\n` + s.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + (murs ? '\ntransformed.y+=aHaut*reel;' : ''))
      .replace('#include <project_vertex>', `#include <project_vertex>\nvMonde=(modelMatrix*vec4(transformed,1.)).xyz;${voie ? 'vVoie=aVoie;' : ''}${murs ? 'vNiveau=(transformed.y-aMur.y)/max(aBat.y,1.);vPied=vMonde+normal*3.;vNorM=normal;vMur=aMur;vBat=aBat;' : ''}`);
    s.fragmentShader = `varying vec3 vMonde;${murs ? 'varying float vNiveau;varying vec3 vNorM,vPied;' : ''}uniform sampler2D tCiel,tEau,tRues;uniform vec4 cadre,cadreR;uniform float relais;${CIEL}\n${bruits ? BRUITS : ''}${entete}\n` + s.fragmentShader
      .replace('#include <map_fragment>', carte || '#include <map_fragment>')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + couleur)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (bruits ? '\nnormal=normalize(normal+(viewMatrix*vec4(gBosse,0.)).xyz);' : ''))
      .replace('#include <aomap_fragment>', `vec3 pc=${murs ? 'vPied' : 'vMonde'};vec2 uc=vec2(pc.x-cadre.x,cadre.y+pc.z)/cadre.zw;float libre=1.;
if(all(greaterThan(uc,vec2(0.)))&&all(lessThan(uc,vec2(1.))))libre=texture2D(tCiel,vec2(uc.x,1.-uc.y)).r;
${murs ? 'libre=mix(libre*.62,1.,pow(clamp(vNiveau,0.,1.),.7));' : ''}
reflectedLight.indirectDiffuse*=mix(mix(vec3(.5,.47,.45),vec3(.92,.86,.78),relais),vec3(1.),libre)*mix(.25+.75*libre,.5+.5*libre,relais);`)
      .replace('#include <opaque_fragment>', fin + '\n#include <opaque_fragment>');
  };
  return mat;
}
const voute = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: uCiel,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=0.;}',
  fragmentShader: 'varying vec3 d;' + CIEL + 'float hc(vec2 p){p=fract(p*vec2(.1234,.4562)+.17);p+=dot(p,p.yx+3.345);return fract((p.x+p.y)*p.x*17.3);}float nc(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hc(i),hc(i+vec2(1,0)),f.x),mix(hc(i+vec2(0,1)),hc(i+1.),f.x),f.y);}float fb(vec2 p){return nc(p)*.5+nc(p*2.1+3.)*.27+nc(p*4.3+9.)*.15+nc(p*9.1)*.08;}void main(){vec3 n=normalize(d);gl_FragColor=vec4(cielVers(n)+halo*smoothstep(.99985,.99995,dot(n,astre))*6.,1.);if(n.y>.02){vec2 p=n.xz/(n.y+.12)*1.1;float c=smoothstep(.5,.86,fb(p*1.3)+.12*fb(p*5.))*smoothstep(.02,.2,n.y);gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(horizon*1.15+halo*.12,vec3(1.),.25),c*.62);}\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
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
    bruits: true, couleur: SOL,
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
function former(b, bords) {
  bords.forEach((p, i) => { if (THREE.ShapeUtils.isClockWise(p) === (i === 0)) p.reverse(); });
  b.bords = bords;
  let x = 0, y = 0, bas = 1e9; for (const p of bords[0]) { x += p.x; y += p.y; bas = Math.min(bas, alt(p.x, p.y)); }
  b.x = x / bords[0].length; b.y = y / bords[0].length; b.bas = bas;
  b.haut = (b[1] === null ? Math.max(...bords[0].map((p) => alt(p.x, p.y))) + .5 : bas + b[1] / 10);
}
D.batiments.forEach((b, n) => {
  former(b, b[0].map(points));
  const cle = Math.floor(b.x / cote) + ',' + Math.floor(b.y / cote);
  (blocs.get(cle) ?? blocs.set(cle, []).get(cle)).push(n);
});
// Les volumes remplacés par un bâtiment modelé sont mis à part : visibles seulement en « Données seules ».
const modeles = reperer(D.batiments);
for (const l of blocs.values()) for (let i = l.length; i--;) if (modeles.has(l[i])) l.splice(i, 1);
blocs.set('modeles', [...modeles.keys()]);
function volume(b, T, grossir = 0) {
  const { bords, haut } = b, pied = b.bas - 2;
  for (const p of bords) for (let i = 0; i < p.length; i++) {
    const a = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c.x - a.x, c.y - a.y); if (!l) continue;
    const nx = (c.y - a.y) / l, ny = -(c.x - a.x) / l, h = haut + grossir, gx = nx * grossir, gy = ny * grossir;
    const m = [l, a, c], A = [a.x + gx, a.y + gy], C = [c.x + gx, c.y + gy];
    T(A[0], pied, A[1], nx, 0, ny, 0, 0, m); T(C[0], pied, C[1], nx, 0, ny, 0, l, m); T(C[0], h, C[1], nx, 0, ny, 1, l, m);
    T(A[0], pied, A[1], nx, 0, ny, 0, 0, m); T(C[0], h, C[1], nx, 0, ny, 1, l, m); T(A[0], h, A[1], nx, 0, ny, 1, 0, m);
  }
  const [c, ...t] = bords, tous = c.concat(...t);
  for (const f of THREE.ShapeUtils.triangulateShape(c, t)) for (const k of f) T(tous[k].x, haut + grossir, tous[k].y, 0, 1, 0, 2);
}
const matBati = eclairer(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.FrontSide }), { murs: true, bruits: true, ...FACADE });
// L'ombre suit le même déplacement que le volume affiché (acrotère, rez-de-chaussée supposé).
const matOmbre = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
matOmbre.onBeforeCompile = (s) => { s.uniforms.reel = uCiel.reel; s.vertexShader = 'uniform float reel;attribute float aHaut;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y+=aHaut*reel;'); };

// Rue carrossable la plus proche.
const versRue = (x, y, max) => { const m = net.proche(x, y, max, (t) => t.cls && !(t.dr & 32)); return m && [m.x, m.y, m.d, m.cap]; };
const facades = [];
/** Monte un groupe de bâtiments. `loin` : quartier chargé en route, sans balcons. */
function construire(liste, cleBloc = '', loin = false) {
  const pos = [], nor = [], col = [], ids = [], aM = [], aB = [], aH = [];
  for (const n of liste) {
    const b = D.batiments[n];
    // Le pixel de 10 m mêle toit, ombre et rue : on garde la nuance, adoucie, et on resserre la clarté.
    toit.set(b[5]); const l = toit.r * .3 + toit.g * .6 + toit.b * .1, vise = .3 + .75 * Math.min(.5, l) , f = vise / Math.max(.03, l), s = Math.min(1, .75 * Math.min(1, l / .16));
    toit.setRGB(...[toit.r, toit.g, toit.b].map((v) => vise + (v * f - vise) * s));
    const mur = blanc.clone().multiplyScalar(.7);
    const inconnu = b[1] === null, H = inconnu ? 3.3 : b[1] / 10, r = alea(n * 7919 + 1), g = r(), st = styleDe(H, r()), leve = inconnu ? b.bas + 3.3 - b.haut : 0;
    let mur0 = null, face = 0;
    volume(b, (x, h, y, nx, nh, ny, z, u = 0, m = null) => {
      if (m && m !== mur0) {
        mur0 = m; face = 0;
        if (m[0] > 2.5) { const X = (m[1].x + m[2].x) / 2, Y = (m[1].y + m[2].y) / 2, s = versRue(X + nx * 6, Y + ny * 6, 13); if (s && (s[0] - X) * nx + (s[1] - Y) * ny > 0) { face = 1; if (!loin && !inconnu && cleBloc !== 'modeles') facades.push({ ax: m[1].x, ay: m[1].y, dx: (m[2].x - m[1].x) / m[0], dy: (m[2].y - m[1].y) / m[0], nx, ny, l: m[0], h: H, st, g, bas: b.bas }); } }
      }
      aM.push(u, b.bas, m ? m[0] : 0, m ? face : -1); aB.push(g, H, st); aH.push(z === 0 ? 0 : leve - (z === 2 && H > 3.4 ? .75 : 0));
      pos.push(x, h, -y); nor.push(nx * 127, nh * 127, -ny * 127); ids.push(n);
      const c = z === 2 ? toit : mur;
      col.push(...[c.r, c.g, c.b].map((v) => Math.min(255, v * 255)));
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col), 3, true));
  g.setAttribute('aMur', new THREE.Float32BufferAttribute(aM, 4)); g.setAttribute('aBat', new THREE.Float32BufferAttribute(aB, 3)); g.setAttribute('aHaut', new THREE.Float32BufferAttribute(aH, 1));
  g.ids = new Uint32Array(ids);
  const m = new THREE.Mesh(g, matBati); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = matOmbre; m.userData.remplace = cleBloc === 'modeles'; bati.add(m); return m;
}
let fait = 0;
for (const [cle, liste] of blocs) { if (liste.length) construire(liste, cle); if (++fait % 12 === 0) await pause(); }

// ---------------------------------------------------------------- réseau de circulation : toute la presqu'île
const zoneFine = (x, y) => x > R.cadre[0] && x < R.cadre[0] + R.cadre[2] && y < R.cadre[1] && y > R.cadre[1] - R.cadre[3];
const circ = await dessiner({ N, net, alt, eclairer, uCiel, dedans: zoneFine, tactile, pause });
scene.add(circ.groupe);
// Hors de la zone détaillée, les passages piétons relevés sont peints sur les rubans.
for (const [x, y, a, peint, cls] of N.passages) if (peint && !zoneFine(x / 10, y / 10)) {
  const w = [2.2, 4, 5.5, 7, 9, 11][cls], c = Math.cos(a / 1000), s = Math.sin(a / 1000);
  for (let o = -w / 2 + .5; o < w / 2 - .2; o += 1) R.marques.push(x - (s * o + c * 1.3) * 10, y + (c * o - s * 1.3) * 10, a, 26, 48);
}

// ---------------------------------------------------------------- mode réaliste : habillage plausible
const decor = habiller(R, facades, alt, eclairer, tactile);
scene.add(decor.groupe);
const publics = await dresser({ alt, eclairer, pause });
scene.add(publics.groupe);

// ---------------------------------------------------------------- arbres relevés dans OSM
const arbresOsm = new THREE.Group(); scene.add(arbresOsm);
{
  const g = new THREE.IcosahedronGeometry(2.6, 1); g.scale(1, .85, 1); g.translate(0, 4.2, 0);
  const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: '#5c7a44' }), D.arbres.length), M = new THREE.Matrix4();
  D.arbres.forEach(([x, y], i) => m.setMatrixAt(i, M.makeTranslation(x / 10, alt(x / 10, y / 10), -y / 10)));
  m.castShadow = true; m.frustumCulled = false; arbresOsm.add(m);
}

// ---------------------------------------------------------------- noms
const noms = [];
const nommer = (texte, x, y, cls, prio, portee) => noms.push({ texte, v: new THREE.Vector3(x, alt(x, y) + (cls === 'l' ? 25 : 8), -y), cls, prio, portee });
for (const [t, x, y, g] of D.quartiers) nommer(t, x / 10, y / 10, 'q' + g, g ? 100 : 80, g ? 30000 : 8000);
for (const [t, x, y, a] of D.lieux) nommer(t, x / 10, y / 10, 'l', 40 + Math.min(30, a / 1000), a > 8000 ? 2600 : 900);
const voies = new Map();
for (const t of net.t) if (t.nom) (voies.get(t.nom) ?? voies.set(t.nom, []).get(t.nom)).push(t);
for (const [t, l] of voies) {
  l.sort((a, b) => b.l - a.l); const mis = [];
  for (const r of l) { // un nom tous les 700 m au plus serré
    const m = r.p[r.p.length >> 1]; if (mis.length > 30 || mis.some((q) => Math.hypot(q[0] - m[0], q[1] - m[1]) < 700)) continue;
    mis.push(m); nommer(t, m[0], m[1], 'r', 10 + r.cls * 5, 450 + r.cls * 420);
  }
}
for (const a of N.arrets) if (a[3]) nommer(nomArret(a), a[1] / 10, a[2] / 10, 't', 75, 5200); else if (a[0]) nommer(a[0], a[1] / 10, a[2] / 10, 'b', 8, 420);
for (const m of publics.reperes) if (m.etiquette) nommer(m.nom, ...m.centre, 'l', 72, m.portee ?? 2600);
noms.sort((a, b) => b.prio - a.prio);
const P = new THREE.Vector3(), rayon = new THREE.Raycaster();
function ecrire() {
  const sol_ = pieton.actif || route.immersif;
  const L = innerWidth, H = innerHeight, pris = [], max = L < 700 ? 22 : 48, d0 = camera.position.distanceTo(controles.target);
  for (const n of noms) {
    const d = camera.position.distanceTo(n.v); let ok = $('c-noms').checked && ('tb'.includes(n.cls) ? $('c-trans').checked : true) && d < (sol_ ? (n.cls === 'r' ? 160 : n.cls === 'l' ? 110 : 0) : n.portee) && pris.length < max && !(n.cls[0] === 'q' && d0 < 500);
    if (ok) {
      P.copy(n.v).project(camera); const x = (P.x + 1) / 2 * L, y = (1 - P.y) / 2 * H, w = n.texte.length * (n.cls === 'q1' ? 4.8 : 3.8) + 8;
      ok = P.z < 1 && x > w && x < L - w && y > 70 && y < H - 70 && !pris.some((q) => Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - y) < 24 || q[3] === n.texte && Math.hypot(q[0] - x, q[1] - y) < 620);
      if (ok) {
        if (!n.e) { n.e = document.createElement('span'); n.e.className = n.cls + (n.texte.startsWith('TER ') ? ' ter' : ''); n.e.textContent = n.texte; $('noms').append(n.e); }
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
/** Premier bâtiment visible sous le rayon : { point, distance, n } ou { …, modele }. */
function viser() {
  if (!bati.visible) return null;
  for (const t of rayon.intersectObjects([bati, publics.groupe], true)) {
    let o = t.object, vu = true; while (o) { vu &&= o.visible; o = o.parent; } if (!vu) continue;
    const m = t.object.userData.modele; return { point: t.point, distance: t.distance, n: m ? m.n : t.object.geometry.ids[t.face.a], modele: m };
  }
  return null;
}
function choisir(n, modele = uCiel.reel.value ? modeles.get(n) : null) {
  marque.visible = n !== null && !modele; $('fiche').hidden = n === null && !modele; redessiner();
  if (modele) return montrerModele(modele, n);
  if (n === null) return;
  const b = D.batiments[n], pos = [], nor = [];
  volume(uCiel.reel.value && b[1] === null ? { ...b, bords: b.bords, haut: b.bas + 3.3 } : b, (x, h, y, nx, nh, ny) => { pos.push(x, h, -y); nor.push(nx, nh, -ny); }, .25);
  marque.geometry.dispose(); marque.geometry = new THREE.BufferGeometry();
  marque.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); marque.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const f = $('fiche').lastElementChild, e = (t, s) => { const x = document.createElement(t); x.textContent = s; f.append(x); return x; };
  f.replaceChildren(); e('h2', b[3] ?? USAGES[b[4]] ?? 'Bâtiment sans nom');
  if (b[1] === null) e('p', uCiel.reel.value ? 'Hauteur inconnue, représentée par un rez-de-chaussée.' : 'Hauteur inconnue. Seul le contour est affiché.');
  else { e('p', '').append(Object.assign(document.createElement('strong'), { textContent: Math.round(b[1] / 10) + ' m' })); e('p', SRC[b[2]]); }
  if (uCiel.reel.value) e('p', 'Façade imaginée.').className = 'note';
}
function montrerModele(m, n) {
  const f = $('fiche').lastElementChild, e = (t, s) => { const x = document.createElement(t); x.textContent = s; f.append(x); return x; }, b = n === null ? null : D.batiments[n];
  f.replaceChildren(); e('h2', m.nom); if (m.texte) e('p', m.texte);
  if (b?.[1]) { e('p', '').append(Object.assign(document.createElement('strong'), { textContent: Math.round(b[1] / 10) + ' m' })); e('p', SRC[b[2]].replace('Hauteur', 'Hauteur moyenne')); }
  e('p', m.note ?? 'Bâtiment modelé d’après photographies. Emprise relevée, détails approchés.').className = 'note';
  e('p', 'Photos de référence : ' + m.photos.map(([a, l]) => `${a} (${l})`).join(', ') + ', Wikimedia Commons.').className = 'note';
}
function montrerArret(a) {
  choisir(null); $('fiche').hidden = false; const f = $('fiche').lastElementChild, e = (t, s) => { const x = document.createElement(t); x.textContent = s; f.append(x); return x; };
  f.replaceChildren(); e('h2', a[0] || 'Arrêt de bus'); e('p', a[3] ? ['', 'Station du BRT', 'Gare du TER'][a[3]] : a[4] || 'Arrêt de bus, réseau non précisé');
  if (a[5]) e('p', `Lignes relevées : ${a[5].replace(/;/g, ', ')}`); e('p', 'Position relevée dans OpenStreetMap.').className = 'note';
  const b = e('button', 'Y aller'); b.className = 'action'; b.onclick = () => { $('fiche').hidden = true; if (!route.ouvert) route.ouvrir(true); route.fixer('a', [a[1] / 10, a[2] / 10], nomArret(a)); route.etat.champ = 'de'; };
}
let appui;
renderer.domElement.addEventListener('pointerdown', (e) => { appui = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!appui || Math.hypot(e.clientX - appui[0], e.clientY - appui[1]) > 5) return;
  rayon.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  if (route.guide) return;
  const t = viser(), ar = pieton.actif ? null : circ.toucher(e.clientX, e.clientY, camera);
  if (route.ouvert && !pieton.actif) { // panneau ouvert : le point touché devient le départ ou l'arrivée
    if (ar) return route.toucher([ar[1] / 10, ar[2] / 10], nomArret(ar));
    if (t) return route.toucher([t.point.x, -t.point.z], t.modele?.nom ?? D.batiments[t.n][3]);
    const { origin: o, direction: v } = rayon.ray; if (v.y > -.01) return; let z = 10; for (let i = 0; i < 12; i++) { const k = (z - o.y) / v.y; z = alt(o.x + v.x * k, -(o.z + v.z * k)); }
    const k = (z - o.y) / v.y; return route.toucher([o.x + v.x * k, -(o.z + v.z * k)]);
  }
  if (ar) return montrerArret(ar);
  if (pieton.actif) { // un clic au sol fait avancer jusque-là
    const { origin: o, direction: d } = rayon.ray, k = d.y < -.005 ? (alt(pieton.x, pieton.y) - o.y) / d.y : 1e9;
    if (k < 90 && !(t && t.distance < k)) { pieton.but = [o.x + d.x * k, -(o.z + d.z * k)]; choisir(null); return; }
  }
  if (t?.modele) choisir(t.n, t.modele); else choisir(t ? t.n : null);
});

// ---------------------------------------------------------------- déplacements
let vol = null, sale = true;
const redessiner = () => { sale = true; };
/** Vole vers (x, y) ; cap en degrés, inclinaison en degrés depuis la verticale. */
function aller(x, y, distance, cap = null, incl = null, direct = false) {
  if (pieton.actif) return descendre(x, y);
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

// ---------------------------------------------------------------- vue depuis la rue
const pieton = { actif: false, x: 0, y: 0, cap: 0, haut: 0, but: null, touches: new Set(), glisse: null };
const murs = new Map();
const murer = (b) => { const p = b.bords[0]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of p) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  for (let i = Math.floor(x0 / 40); i <= Math.floor(x1 / 40); i++) for (let j = Math.floor(y0 / 40); j <= Math.floor(y1 / 40); j++) { const k = i * 1e4 + j; (murs.get(k) ?? murs.set(k, []).get(k)).push(b); } };
D.batiments.forEach(murer);
const dedans = (x, y) => (murs.get(Math.floor(x / 40) * 1e4 + Math.floor(y / 40)) ?? []).some((b) => { let k = false; for (const p of b.bords) for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i].y > y) !== (p[j].y > y) && x < (p[j].x - p[i].x) * (y - p[i].y) / (p[j].y - p[i].y) + p[i].x) k = !k; return k; });
const passable = (x, y) => [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]].every(([a, b]) => !dedans(x + a, y + b));
function descendre(x, y, cap = null) {
  let s = null; for (const d of [60, 250, 900]) if ((s = versRue(x, y, d))) break;
  if (!s) return;
  vol = null; choisir(null); controles.enabled = false;
  Object.assign(pieton, { actif: true, x: s[0], y: s[1], cap: cap ?? s[3], haut: .04, but: null }); document.body.dataset.vue = 'rue'; redessiner();
}
function remonter() {
  if (!pieton.actif) return;
  pieton.actif = false; pieton.touches.clear(); controles.enabled = true; delete document.body.dataset.vue; camera.rotation.order = 'XYZ';
  const { x, y, cap } = pieton; controles.target.set(x, alt(x, y), -y);
  camera.position.set(x - Math.sin(cap) * 60, alt(x, y) + 45, -y + Math.cos(cap) * 60); aller(x, y, 420, cap * 180 / Math.PI, 58);
}
const SENS = { ArrowUp: 'av', KeyW: 'av', ArrowDown: 'ar', KeyS: 'ar', ArrowLeft: 'g', ArrowRight: 'd', KeyA: 'pg', KeyD: 'pd', ShiftLeft: 'vite', ShiftRight: 'vite' };
addEventListener('keydown', (e) => { if (pieton.actif && SENS[e.code] && e.target.tagName !== 'INPUT') { pieton.touches.add(SENS[e.code]); pieton.but = null; e.preventDefault(); redessiner(); } });
addEventListener('keyup', (e) => pieton.touches.delete(SENS[e.code]));
addEventListener('blur', () => pieton.touches.clear());
renderer.domElement.addEventListener('pointerdown', (e) => { if (pieton.actif && !route.guide) { pieton.glisse = [e.clientX, e.clientY]; renderer.domElement.setPointerCapture(e.pointerId); } });
renderer.domElement.addEventListener('pointermove', (e) => { if (!pieton.actif || !pieton.glisse) return; pieton.cap -= (e.clientX - pieton.glisse[0]) * .0032; pieton.haut = THREE.MathUtils.clamp(pieton.haut + (e.clientY - pieton.glisse[1]) * .0032, -1.1, 1.3); pieton.glisse = [e.clientX, e.clientY]; redessiner(); });
for (const t of ['pointerup', 'pointercancel']) renderer.domElement.addEventListener(t, () => { pieton.glisse = null; });
function marcher(dt) {
  const p = pieton, t = p.touches, v = (t.has('vite') ? 12 : 4.5) * dt; let mx = 0, my = 0;
  if (t.has('g')) p.cap -= 1.5 * dt; if (t.has('d')) p.cap += 1.5 * dt;
  const s = Math.sin(p.cap), c = Math.cos(p.cap), av = +t.has('av') - +t.has('ar'), co = +t.has('pd') - +t.has('pg');
  if (p.but) { const dx = p.but[0] - p.x, dy = p.but[1] - p.y, d = Math.hypot(dx, dy), q = Math.min(d, Math.max(6, d * 1.6) * dt); if (d < .3) p.but = null; else { mx = dx / d * q; my = dy / d * q; } }
  else { mx = (s * av + c * co) * v; my = (c * av - s * co) * v; }
  if (mx || my) { if (passable(p.x + mx, p.y + my)) { p.x += mx; p.y += my; } else if (passable(p.x + mx, p.y)) p.x += mx; else if (passable(p.x, p.y + my)) p.y += my; else p.but = null; }
  if (t.size || p.but || mx || my) redessiner();
  const z = alt(p.x, p.y) + 1.7; camera.position.set(p.x, z, -p.y); camera.rotation.set(p.haut, -p.cap, 0, 'YXZ');
  controles.target.set(p.x + s * 30, z - 1.7, -p.y - c * 30);
}
// ---------------------------------------------------------------- quartiers, chargés au fil du déplacement
const autour = await quartiers({ lire, tactile,
  ajouter(p, h, src, teinte) { const b = [null, h, src, null, null, teinte]; former(b, [p.map(([x, y]) => new THREE.Vector2(x, y))]); murer(b); return D.batiments.push(b) - 1; },
  construire: (ids) => ids.length ? construire(ids, '', true) : null,
  planter: (l) => decor.planter(l),
  jeter(l) { for (const o of l) { o.removeFromParent(); o.geometry?.dispose(); o.userData.jeter?.(); } } });
$('rue').onclick = () => (pieton.actif ? remonter() : descendre(controles.target.x, -controles.target.z));

// ---------------------------------------------------------------- recherche
const lieux = new Map();
for (const [t, x, y] of N.lieux) lieux.set(t, [x / 10, y / 10, 420]);
for (const [t, x, y] of N.rues) lieux.set(t, [x / 10, y / 10, 420]);
for (const a of N.arrets) if (a[0]) lieux.set(nomArret(a), [a[1] / 10, a[2] / 10, 420]);
for (const [t, x, y] of D.quartiers) lieux.set(t, [x / 10, y / 10, 1500]);
for (const [t, x, y, a] of D.lieux) lieux.set(t, [x / 10, y / 10, Math.max(380, Math.sqrt(a) * 4)]);
for (const m of publics.reperes) lieux.set(m.nom, [...m.centre, m.vue ?? 260]);
$('liste').append(...[...lieux.keys()].sort((a, b) => a.localeCompare(b, 'fr')).map((t) => new Option(t, t)));
const plat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ').trim();
$('credits').textContent = 'Emprise et position relevées, hauteurs tirées des mesures satellite et des photos, détails modelés à la main d’après des photographies de Wikimedia Commons. Les parties qu’aucune photo ne montre sont déduites. ' + publics.reperes.map((m) => `${m.nom} : ${m.photos.map(([a, l]) => `${a} (${l})`).join(', ')}`).join(' ; ') + '.';
const index = [...lieux.keys()].map((t) => [plat(t), t]).sort((a, b) => a[0].length - b[0].length);
function trouver(texte) {
  const q = plat(texte); if (!q) return null;
  const t = (index.find((i) => i[0] === q) ?? index.find((i) => i[0].startsWith(q)) ?? index.find((i) => q.split(/\s+/).every((m) => i[0].includes(m))))?.[1];
  return t ? { nom: t, p: lieux.get(t).slice(0, 2) } : null;
}
function chercher() {
  if (!$('q').value.trim()) return;
  const t = trouver($('q').value)?.nom;
  $('reponse').textContent = t ? '' : 'Aucun nom correspondant dans les données.';
  if (t) { $('q').value = t; $('q').blur(); aller(...lieux.get(t), null, 55); }
}
$('recherche').onsubmit = (e) => { e.preventDefault(); chercher(); };
$('q').oninput = (e) => { $('reponse').textContent = ''; if (lieux.has(e.target.value) && e.inputType !== 'insertText') chercher(); };

// ---------------------------------------------------------------- itinéraire
const qualite = (k) => { renderer.setPixelRatio(Math.min(devicePixelRatio, tactile ? 1.75 : 2) * k); dimensionner(); };
const route = trajet({ net, alt, toile: renderer.domElement, versSoleil, qualite, solRue: (x, y) => alt(x, y) + (uCiel.reel.value && zoneFine(x, y) ? .02 : .42), scene, camera, controles, redessiner, chercher: trouver, stopVol: () => { vol = null; if (pieton.actif) remonter(); vol = null; }, surMobile: () => innerWidth < 700,
  cadrer(p) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (pieton.actif) remonter(); const e = Math.max((x1 - x0) / Math.min(1.3, camera.aspect), y1 - y0, 200); const large = innerWidth > 700; // le panneau couvre la gauche, ou le haut sur téléphone
    aller((x0 + x1) / 2 - (large ? e * .32 : 0), (y0 + y1) / 2 + (large ? 0 : e * .55), e * (large ? 1.9 : 3), 0, 20); } });

// ---------------------------------------------------------------- réglages
$('h').oninput = () => { placerSoleil(+$('h').value); redessiner(); };
function changerMode() {
  const reel = $('m-reel').checked; uCiel.reel.value = uCiel.relais.value = +reel; choisir(null);
  decor.groupe.visible = publics.groupe.visible = reel && bati.visible; for (const m of bati.children) if (m.userData.remplace) m.visible = !reel; arbresOsm.visible = !reel; circ.rues[0].visible = !reel && $('c-rues').checked; circ.rues[1].visible = $('c-rues').checked; circ.mobilier.visible = reel;
  circ.arrets.visible = $('c-trans').checked; circ.fleches.forEach((g, i) => { g.visible = $('c-trans').checked; g.position.y = i || !reel ? 0 : -.44; });
  $('avis').hidden = !reel; redessiner();
}
$('m-reel').onchange = $('m-donnees').onchange = $('c-rues').onchange = changerMode;
$('c-bati').onchange = (e) => { bati.visible = e.target.checked; changerMode(); };
$('c-noms').onchange = redessiner; $('c-trans').onchange = changerMode;
$('infos').onclick = () => { $('sources').hidden = false; $('sources').querySelector('button').focus(); };
$('fiche').querySelector('button').onclick = () => choisir(null);
$('sources').querySelector('button').onclick = () => { $('sources').hidden = true; $('infos').focus(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('sources').hidden) $('sources').hidden = true; else if (route.guide) route.arreter(); else if (!$('fiche').hidden) choisir(null); else remonter(); } });

// ---------------------------------------------------------------- boucle : on ne redessine que si quelque chose change
function dimensionner() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); redessiner(); }
addEventListener('resize', dimensionner);
const ombreAxe = new THREE.Vector3(), ombre = { x: 1e9, z: 0, e: 0, neuf: true };
function preparerVue() {
  const c = controles.target, sol = alt(c.x, -c.z), mini = alt(camera.position.x, -camera.position.z) + 12;
  const sol_ = pieton.actif || route.immersif, o_ = route.guide && route.volant.optique;
  if (!sol_ && camera.position.y < mini) camera.position.y = mini;
  const d = camera.position.distanceTo(c), haut = camera.position.y;
  renderer.toneMappingExposure = sol_ ? 1.3 : 1; // l'œil s'habitue à l'ombre des rues
  camera.near = o_ ? o_.near : pieton.actif ? .25 : Math.max(2, Math.min(haut - 95, d) * .3); camera.fov = o_ ? o_.fov : pieton.actif ? 62 : 42; camera.far = Math.max(16000, d * 4); camera.updateProjectionMatrix();
  scene.fog.near = Math.max(1500, d * 1.2); scene.fog.far = Math.max(17000, d * 5);
  if (route.immersif) { scene.fog.near = 260; scene.fog.far = tactile ? 1500 : 2200; } // brume au-delà des quartiers chargés
  // Ombres nettes là où on regarde : l'emprise suit la distance.
  const e = THREE.MathUtils.clamp(d * .95, sol_ ? 130 : 220, 4200), o = soleil.shadow.camera, pas = 2 * e / soleil.shadow.mapSize.x;
  // Pendant un trajet, les ombres ne sont recalculées que tous les 25 m : l'image reste fluide.
  const fige = route.guide && e === ombre.e && !ombre.neuf && Math.hypot(c.x - ombre.x, c.z - ombre.z) < 25;
  renderer.shadowMap.autoUpdate = false; if (!fige) {
  renderer.shadowMap.needsUpdate = true; Object.assign(ombre, { x: c.x, z: c.z, e, neuf: false });
  ombreAxe.set(Math.round(c.x / pas / 8) * pas * 8, sol, Math.round(c.z / pas / 8) * pas * 8);
  soleil.target.position.copy(ombreAxe); soleil.position.copy(ombreAxe).addScaledVector(versSoleil, 5000);
  Object.assign(o, { left: -e, right: e, top: e, bottom: -e, near: 100, far: 10000 }); o.updateProjectionMatrix();
  soleil.shadow.bias = -.00015; soleil.shadow.normalBias = Math.max(.3, pas * 1.2); }
  circ.voir(camera.position, d, route.immersif ? 2 : pieton.actif); route.tailler(innerHeight);
  if (decor.groupe.visible) decor.voir(camera.position, sol_ ? .8 : 1);
  $('nord').firstElementChild.style.transform = `rotate(${controles.getAzimuthalAngle()}rad)`;
  $('incliner').textContent = controles.getPolarAngle() < .1 ? '3D' : '2D';
}
let avant = performance.now();
function image_(t) {
  const dt = Math.min(.4, (t - avant) / 1000); avant = t;
  if (route.avancer(dt)) sale = true; else if (pieton.actif) marcher(dt); else { suivreVol(dt); controles.update(); }
  { const c = controles.target, q = route.guide && route.volant.devant; if (q ? autour.suivre(...q, 1000, 5) : autour.suivre(c.x, -c.z, camera.position.distanceTo(c))) sale = ombre.neuf = true; }
  if (sale) { sale = false; preparerVue(); renderer.render(scene, camera); if (route.guide) route.volant.parDessus(renderer); ecrire(); }
  requestAnimationFrame(image_);
}
placerSoleil(+$('h').value); dimensionner(); changerMode();
camera.position.set(0, 100, 100);
aller(330, 700, innerWidth < 700 ? 1900 : 1500, 20, 60, true);
suivreVol(1);
document.body.dataset.etat = 'pret';
requestAnimationFrame(image_);
window.carte = { autour, D, N, net, circ, route, trouver, pieton, descendre, remonter, decor, passable, aller, choisir, renderer, redessiner, camera, controles, lieux, bati, publics };
