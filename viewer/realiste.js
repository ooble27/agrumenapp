// Mode « Réaliste » : habillage PLAUSIBLE posé sur les volumes, les rues et la végétation réels.
// Façades, balcons, matières, marquages et forme des arbres ne sont pas des relevés.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function alea(g) {
  let a = g >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** 0 bas ancien, 1 habitation, 2 bureaux, 3 mur-rideau. */
export const styleDe = (h, r) => h < 8.5 ? (r < .62 ? 0 : 1) : h < 24 ? (r < .2 ? 0 : r < .74 ? 1 : 2) : h < 42 ? (r < .4 ? 1 : 2) : (r < .3 ? 1 : r < .72 ? 2 : 3);

/** Matières photographiées, empilées : normale en rouge et vert, relief de clarté en bleu. */
export async function matieres(url, renderer) {
  const im = await new THREE.ImageLoader().loadAsync(url), n = im.width, k = Math.round(im.height / n);
  const c = Object.assign(document.createElement('canvas'), { width: n, height: n * k }), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, n, n * k).data.buffer), n, n, k);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), needsUpdate: true });
  return t;
}

export const BRUITS = `
float h1(vec2 p){p=fract(p*vec2(.1234,.4562)+.17);p+=dot(p,p.yx+3.345);return fract((p.x+p.y)*p.x*17.3);}
float bruit(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float fbm(vec2 p){return bruit(p)*.5+bruit(p*2.1+7.)*.3+bruit(p*4.3+3.)*.2;}
float bande(float x,float a,float b,float e){return smoothstep(a-e,a+e,x)*(1.-smoothstep(b-e,b+e,x));}
uniform float reel;uniform sampler2DArray matieres;vec3 gBosse=vec3(0.);float gVitre=0.;
vec3 matiere(float c,vec2 p){vec3 a=texture(matieres,vec3(p,c)).rgb,b=texture(matieres,vec3(p.yx*.43+.31,c)).rgb;return vec3((a.rg+b.gr*.5)/.75-1.,(a.b*.65+b.b*.35)*2.);}
vec3 matiereNette(float c,vec2 p){vec3 a=texture(matieres,vec3(p,c)).rgb;return vec3(a.rg*2.-1.,a.b*2.);} // motifs orientés : pavés, tôle
`;
const PALETTE = ['#efe9dc', '#e8dabd', '#dcc39a', '#d3ab82', '#ece0d2', '#cf9f84', '#cdd3cf', '#e3d4a6', '#c4b39c', '#f2eee6', '#b3c1c6', '#d8c3b0'];
const pal = `vec3 pal(float i){${PALETTE.map((c, i) => { const k = new THREE.Color(c); return `if(i<${i + 1}.)return vec3(${k.toArray().map((v) => v.toFixed(3))});`; }).join('')}return vec3(.8);}`;

export const FACADE = {
  entete: pal + 'varying vec4 vMur;flat varying vec3 vBat;',
  couleur: `if(reel>.5){
float g=vBat.x,H=vBat.y;int st=int(vBat.z+.5);
if(vMur.w<-.5){ // toit-terrasse
 vec3 m=matiere(7.,vMonde.xz/3.);float t=fbm(vMonde.xz*.22+g*40.);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.47,.42),.35)*m.z*(.72+.45*t);gBosse=vec3(m.x,0.,m.y)*.5;
}else{
 float u=vMur.x,v=vMonde.y-vMur.y,L=vMur.z,e=max(fwidth(u),fwidth(v))*.6+.003;
 vec3 N=normalize(vNorM),T=vec3(N.z,0.,-N.x);
 float haut=H>3.4?H-.75:H,ne=max(1.,floor(haut/3.25+.4)),eh=haut/ne;
 float cw=st==0?2.7:st==1?3.3:st==2?3.6:1.7,nc=floor(L/cw),cx=nc>0.?L/nc:L;
 vec2 c=vec2(u/cx,v/eh),id=floor(c),f=vec2((fract(c.x)-.5)*cx,fract(c.y)*eh);
 vec3 mur=pal(floor(h1(vec2(g,3.))*12.));if(st==3)mur=mix(vec3(.3,.34,.36),vec3(.6,.6,.58),h1(vec2(g,8.)));
 float brut=step(.72,h1(vec2(g,12.)));vec3 m=matiere(brut>.5?3.:2.,vec2(u,v)/2.6+g*7.);
 if(brut>.5&&st<3)mur=mix(mur,vec3(.42,.4,.37),.55);
 float gr=fbm(vec2(u*.7+g*50.,v*.45)),lointain=smoothstep(.02,.35,e);
 mur*=mix(m.z,1.,lointain*.8)*(.84+.24*gr);gBosse=(T*m.x+vec3(0.,m.y,0.))*(1.-lointain)*.55;
 float coul=bruit(vec2(u*2.3+g*31.,v*.11));mur*=1.-.24*smoothstep(.55,.95,coul)*smoothstep(haut*.2,haut,v);
 mur=mix(mur,vec3(.5,.36,.23),(1.-smoothstep(0.,1.3,v+gr*.9))*.5);
 mur*=1.-.16*bande(f.y,0.,.1,e)*step(.5,id.y);mur*=1.+.1*step(haut-.02,v);
 vec3 col=mur;bool rez=id.y<.5,rideau=rez&&vMur.w>.5&&st!=3&&h1(vec2(g,21.))>.35&&cx>2.2;
 vec3 V=normalize(cameraPosition-vMonde);vec3 vt=vec3(dot(V,T),V.y,abs(dot(V,N)));vec2 dec=-vt.xy/max(vt.z,.2);
 if(nc>0.&&haut>2.2&&v<haut&&v>0.){
  float r=h1(id+g*91.),r2=h1(id.yx*3.1+g*17.),lw,b0,b1,prof;
  if(rideau){lw=cx*.42;b0=.0;b1=min(2.6,eh-.45);prof=.22;}
  else if(st==0){lw=.55;b0=rez?.0:.35;b1=min(2.35,eh-.4);if(rez&&r>.3)b0=.9;prof=.2;}
  else if(st==1){lw=cx*.27;b0=(!rez&&r>.45)?.12:.95;b1=min(2.35,eh-.45);prof=.2;}
  else if(st==2){lw=cx*.46;b0=.95;b1=eh-.55;prof=.28;}
  else{lw=cx*.47;b0=.06;b1=eh-.1;prof=.05;}
  bool plein=!rideau&&st<2&&r2<.12;float k=plein?0.:bande(f.x,-lw,lw,e)*bande(f.y,b0,b1,e);
  vec2 q=f+dec*prof;float vit=bande(q.x,-lw,lw,e)*bande(q.y,b0,b1,e);
  if(st==0&&!rideau&&!plein){float cad=bande(f.x,-lw-.12,lw+.12,e)*bande(f.y,b0-.08,b1+.14,e);col=mix(col,mix(mur,vec3(.8,.78,.72),.6),cad);}
  if(!rideau&&!plein&&b0>.3){col=mix(col,mur*1.12,bande(f.x,-lw-.1,lw+.1,e)*bande(f.y,b0-.1,b0,e));col*=1.-.3*bande(f.x,-lw-.05,lw+.05,e)*bande(f.y,b0-.3,b0-.1,e*3.)*(1.-smoothstep(b0-.3,b0-.1,f.y)*.0);}
  vec3 ded;float verre=0.;
  if(rideau){ // rideau métallique baissé, sans enseigne
   vec3 t=matiereNette(6.,q/2.);vec3 kk=r<.2?vec3(.1,.2,.3):r<.42?vec3(.1,.22,.15):r<.6?vec3(.32,.12,.08):vec3(.34,.34,.32);
   ded=kk*mix(t.z,1.,lointain)*(.75+.3*gr);if(k>.5)gBosse=(T*t.x+vec3(0.,t.y,0.))*(1.-lointain)*.8;
  }else{
   float ri=bande(abs(q.x),lw*.45,lw,e)*step(.5,r);
   ded=mix(vec3(.035,.045,.055),vec3(.42,.38,.32)*(.5+.5*r2),ri*.6+step(.84,r)*.45);
   if(st==3)ded=mix(vec3(.03,.06,.08),vec3(.06,.11,.13),r);
   verre=1.;float cadre=st==3?0.:max(1.-bande(q.x,-lw+.06,lw-.06,e)*bande(q.y,b0+.06,b1-.06,e),bande(q.x,-.03,.03,e));
   vec3 cc=h1(vec2(g,5.))>.5?vec3(.66,.65,.62):vec3(.16,.11,.08);
   if(st==0&&r>.38){vec3 vo=h1(vec2(g,6.))>.66?vec3(.12,.24,.29):h1(vec2(g,6.))>.33?vec3(.28,.16,.09):vec3(.16,.27,.18);
    ded=vo*mix(.6+.5*smoothstep(.15,.7,fract(q.y*11.)),.85,lointain)*(.8+.3*gr);verre=0.;cadre=0.;}
   ded=mix(ded,cc,cadre);verre*=1.-cadre;
   ded*=.55+.45*smoothstep(0.,.5,b1-q.y); // ombre du linteau
  }
  vec3 tab=mur*(f.y>b1-.25?.4:.7);col=mix(col,mix(tab,ded,vit),k);gVitre=verre*k*vit*(st==3?1.:.8);
  if(st>0&&st<3&&!rez&&r2>.62){vec2 a=f-vec2(cx*.36,.42);float cl=bande(a.x,-.38,.38,e)*bande(a.y,-.27,.27,e);
   col*=1.-.4*bande(a.x,-.34,.46,e)*bande(a.y,-.45,-.27,e);
   col=mix(col,mix(vec3(.62,.61,.58),vec3(.12),smoothstep(.21+e,.21-e,length(a-vec2(-.08,0.)))*(1.-.5*lointain)),cl);gVitre*=1.-cl;}
 }
 if(st==2){col=mix(col,mur*1.12,bande(f.y,eh-.42,eh,e));col*=1.-.35*bande(f.y,eh-.7,eh-.42,e*2.);}
 diffuseColor.rgb=col*(.7+.3*smoothstep(0.,1.1,v));
}}`,
  fin: `if(gVitre>.01){vec3 V=normalize(cameraPosition-vMonde),N=normalize(vNorM+gBosse*.0+(bruit(vMonde.xy*.7+vMonde.z)-.5)*.03);vec3 R=reflect(-V,N);float F=.07+.8*pow(1.-abs(dot(N,V)),4.);
float bas=smoothstep(-.05,.25,R.y);vec3 ref=mix(vec3(.3,.27,.23)*horizon,cielVers(vec3(R.x,max(R.y,.02),R.z)),bas)+halo*pow(max(dot(R,astre),0.),600.)*8.;outgoingLight+=ref*F*gVitre*mix(.5,1.,libre);}`,
};

export const SOL = `if(reel>.5){
vec2 p=vMonde.xz,ur=vec2(p.x-cadreR.x,cadreR.y+p.y)/cadreR.zw;float pas=length(fwidth(p));
if(all(greaterThan(ur,vec2(.001)))&&all(lessThan(ur,vec2(.999)))){
 vec2 sd=(texture2D(tRues,vec2(ur.x,1.-ur.y)).rg*2.-1.)*3.2;float e=clamp(pas*.6,.03,1.6),pres=1.-smoothstep(.15,1.6,pas);
 vec3 sat=diffuseColor.rgb;float eau=texture2D(tEau,vMapUv).r;
 float vert=smoothstep(.0,.05,sat.g-max(sat.r,sat.b)*.98);
 vec3 a=matiere(4.,p/3.),b=matiere(5.,p/2.);float t=fbm(p*.13);
 vec3 nu=mix(sat,vec3(.45,.34,.22)*(.8+.4*t),.35*pres);nu*=mix(1.,mix(a.z,b.z*.9,vert),pres);vec3 bo=vec3(mix(a.x,b.x,vert),0.,mix(a.y,b.y,vert))*.7*pres;
 vec3 pv=matiereNette(1.,p/2.);float tp=fbm(p*.21+5.);vec3 pave=mix(vec3(.4,.36,.3),vec3(.5,.44,.35),tp)*mix(1.,pv.z,pres);pave=mix(pave,vec3(.46,.34,.21),smoothstep(.5,.85,fbm(p*.5+5.))*.5);
 vec3 go=matiere(0.,p/3.);float ta=fbm(p*.12),rep=smoothstep(.6,.63,fbm(p*.45+40.));
 vec3 bit=mix(vec3(.085,.083,.08),vec3(.15,.142,.13),ta);bit=mix(bit,vec3(.06,.06,.063),rep*.6);bit*=mix(1.,go.z,pres);
 bit=mix(bit,vec3(.36,.27,.17),smoothstep(.5,.95,fbm(p*.28+9.)+.22*(1.-smoothstep(0.,1.2,sd.x)))*.45);
 float kR=smoothstep(-e,e,sd.x),kT=smoothstep(-e,e,sd.y)*(1.-eau);float w=mix(.6,1.,pres);
 diffuseColor.rgb=mix(sat,nu,1.-eau);diffuseColor.rgb=mix(diffuseColor.rgb,pave,kT*w);
 float bord=bande(sd.x,-.16,0.,e)*kT*pres;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.47,.46,.43)*pv.z,bord); // bordure
 diffuseColor.rgb=mix(diffuseColor.rgb,bit,kR*w);diffuseColor.rgb*=1.-.45*bande(sd.x,.0,.22,e*2.)*pres*kR;
 gBosse=mix(mix(bo,vec3(pv.x,0.,pv.y)*.9*pres,kT),vec3(go.x,0.,go.y)*.9*pres,kR)*(1.-eau);
}else{ // quartiers : sol nu ou herbe selon la couleur du satellite
 float pres=1.-smoothstep(.15,1.6,pas),eau=texture2D(tEau,vMapUv).r;
 if(pres*(1.-eau)>.01){vec3 sat=diffuseColor.rgb;float vert=smoothstep(.0,.05,sat.g-max(sat.r,sat.b)*.98);vec3 a=matiere(4.,p/3.),b=matiere(5.,p/2.);float t=fbm(p*.13);
  vec3 nu=mix(sat,mix(vec3(.4,.31,.21),vec3(.5,.41,.29),t),.6*(1.-vert))*mix(a.z,b.z*.9,vert);nu*=.86+.28*fbm(p*.7);
  diffuseColor.rgb=mix(sat,nu,pres*(1.-eau));gBosse=vec3(mix(a.x,b.x,vert),0.,mix(a.y,b.y,vert))*.7*pres*(1.-eau);}
}}`;

// ---------------------------------------------------------------- végétation
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function teinter(g, c) {
  g = g.index ? g.toNonIndexed() : g; const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) k.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
function branche(a, b, r, r2, c = '#5d5143') {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), 7);
  return teinter(g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), c);
}
export const vent = { value: 0 }; // secondes ; avance seulement pendant un trajet
function feuillage(palme) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), r = alea(palme ? 5 : 9);
  x.fillStyle = palme ? 'rgba(92,98,50,0)' : 'rgba(62,76,34,0)'; x.fillRect(0, 0, 256, 256);
  if (palme) for (let i = 0; i < 90; i++) for (const s of [-1, 1]) { const t = i / 90, l = 112 * Math.sin(Math.PI * Math.min(1, .18 + t * .85)) ** .7; x.strokeStyle = `hsl(${68 + r() * 20},${28 + r() * 14}%,${26 + r() * 18}%)`; x.lineWidth = 2.8; x.beginPath(); x.moveTo(t * 250, 128); x.lineTo(t * 250 + 26, 128 + s * l); x.stroke(); }
  else for (let i = 0; i < 900; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * (80 + r() * 40); x.save(); x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); x.rotate(r() * 6.28);
    x.fillStyle = `hsl(${66 + r() * 26},${20 + r() * 14}%,${24 + r() * 24}%)`; x.beginPath(); x.ellipse(0, 0, 7 + r() * 4, 2.4 + r() * 1.6, 0, 0, 7); x.fill(); x.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshLambertMaterial({ map: t, alphaTest: .4, side: THREE.DoubleSide });
  // Une feuille laisse passer la lumière : même normale des deux côtés, et un peu de clarté propre.
  m.onBeforeCompile = (s) => { s.uniforms.vent = vent; s.vertexShader = 'uniform float vent;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=instanceMatrix[3].x*.7+instanceMatrix[3].z;transformed.xz+=vec2(sin(vent*1.7+ph+position.y),cos(vent*1.3+ph+position.x))*.045*step(.01,vent);');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=1.35;'); };
  return m;
}
function arbre(graine) {
  const r = alea(graine), bois = [], cartes = [], H = 6.4 + r() * 2.2, p = V((r() - .5) * .5, H * .4, (r() - .5) * .5), touffes = [[V(0, H * .92, 0), 1.7]];
  bois.push(branche(V(0, -.6, 0), p, .25, .17));
  for (let i = 0; i < 7; i++) { const a = i * .9 + r(), d = 1.3 + r() * 1.5, e = V(p.x + Math.cos(a) * d, H * (.6 + r() * .26), p.z + Math.sin(a) * d); bois.push(branche(p, e, .11, .04)); touffes.push([e, 1.4 + r() * .6]); }
  const c = V(0, H * .62, 0);
  for (const [o, R] of touffes) for (let k = 0; k < 11; k++) {
    const q = o.clone().add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(R * 1.6));
    const g = new THREE.PlaneGeometry(R * 1.3, R * 1.3).rotateX(r() * 3).rotateY(r() * 6).rotateZ(r() * 3).translate(q.x, q.y, q.z).toNonIndexed(), n = g.attributes.normal, P = g.attributes.position;
    for (let i = 0; i < n.count; i++) { const d = V(P.getX(i), P.getY(i), P.getZ(i)).sub(c).normalize(); n.setXYZ(i, d.x, d.y * .8 + .3, d.z); }
    cartes.push(g);
  }
  return [mergeGeometries(bois), mergeGeometries(cartes)];
}
function palmier(graine) {
  const r = alea(graine), bois = [], cartes = [], H = 8 + r() * 2.5; let a = V(0, -.6, 0);
  for (let i = 1; i <= 6; i++) { const b = V(Math.sin(i * .25) * .5, H * i / 6, 0); bois.push(branche(a, b, .21 - i * .012, .2 - i * .012, i % 2 ? '#7a6b55' : '#6d5e4a')); a = b; }
  for (let k = 0; k < 18; k++) {
    const L = 3.1 + r() * .7, g = new THREE.PlaneGeometry(L, 1.25, 7, 1).rotateX(-Math.PI / 2).translate(L / 2, 0, 0), P = g.attributes.position, m = .55 - (k % 3) * .42;
    for (let i = 0; i < P.count; i++) { const t = P.getX(i) / L; P.setY(i, t * L * m - t * t * L * .62 - Math.abs(P.getZ(i)) * .35); }
    g.rotateY(k * 2.4 + r() * .3).translate(a.x, a.y, a.z); g.computeVertexNormals(); cartes.push(g.toNonIndexed());
  }
  return [mergeGeometries(bois), mergeGeometries(cartes)];
}

/** Instances par dalles, chacune visible entre deux distances. */
export class Semis {
  constructor(groupe, cote = 220) { this.g = groupe; this.c = cote; this.d = []; }
  semer(parts, liste, de, a, ombre = true) {
    const t = new Map();
    for (const i of liste) { const k = Math.floor(i[0] / this.c) + ',' + Math.floor(i[2] / this.c); (t.get(k) ?? t.set(k, []).get(k)).push(i); }
    for (const l of t.values()) for (const [geo, mat] of parts) {
      const o = new THREE.InstancedMesh(geo, mat, l.length);
      l.forEach((i, n) => { o.setMatrixAt(n, i[3]); if (i[4]) o.setColorAt(n, i[4]); });
      o.castShadow = ombre; o.receiveShadow = true; o.computeBoundingSphere(); this.g.add(o); this.d.push([o, o.boundingSphere.center, o.boundingSphere.radius, de, a]);
    }
  }
  voir(c, k) { for (const [o, p, r, de, a] of this.d) { const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); o.visible = d - r < a * k && d + r * .0 >= de * k; } }
}

export function habiller(R, facades, alt, eclairer, tactile) {
  const groupe = new THREE.Group(), S = new Semis(groupe), r = alea(2026), M = () => new THREE.Matrix4(), Y = V(0, 1, 0);
  // Arbres : position tirée des pixels verts du satellite, forme inventée.
  const feuillus = [[], [], []], palmiers = [[], []], vert = new THREE.Color(), bois = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (let i = 0; i < R.arbres.length; i += 3) {
    const x = R.arbres[i] / 10, y = R.arbres[i + 1] / 10, z = alt(x, y), s = .72 + r() * .55, palme = r() < .13;
    const m = M().compose(V(x, z, -y), new THREE.Quaternion().setFromAxisAngle(Y, r() * 6.28), V(s, s * (.9 + r() * .25), s));
    (palme ? palmiers[i % 2] : feuillus[i % 3]).push([x, z, -y, m, vert.clone().setHSL(.13 + r() * .08, .16, .78 + r() * .16)]);
  }
  const mf = feuillage(false), mp = feuillage(true), loinG = new THREE.IcosahedronGeometry(2.7, 1).scale(1, .82, 1).translate(0, 5.1, 0), mLoin = new THREE.MeshLambertMaterial({ color: '#6b7350' });
  const net = tactile ? 260 : 520;
  feuillus.forEach((l, i) => { const [b, f] = arbre(11 + i * 7); S.semer([[b, bois], [f, mf]], l, 0, net); S.semer([[loinG, mLoin]], l, net, 9000); });
  palmiers.forEach((l, i) => { const [b, f] = palmier(3 + i * 5); S.semer([[b, bois], [f, mp]], l, 0, net * 2); });

  /** Arbres d'un quartier chargé en route : une seule essence par bloc, deux niveaux de détail. */
  const essences = feuillus.map((_, i) => arbre(40 + i * 3)), proches = new Set();
  function planter(liste) {
    if (!liste.length) return null;
    const g = new THREE.Group(), e = essences[liste.length % 3], fait = (geo, mat, ombre) => {
      const o = new THREE.InstancedMesh(geo, mat, liste.length);
      liste.forEach(([x, y], i) => { const s = .72 + ((x * 7.3 + y * 3.1) % 1 + 1) % 1 * .55, a = x + y; o.setMatrixAt(i, M().compose(V(x, alt(x, y), -y), new THREE.Quaternion().setFromAxisAngle(Y, a), V(s, s, s))); o.setColorAt(i, vert.setHSL(.13 + (a % 1 + 1) % 1 * .08, .16, .85)); });
      o.castShadow = ombre; o.receiveShadow = true; o.computeBoundingSphere(); g.add(o); return o;
    };
    fait(e[0], bois, true); const f = fait(e[1], mf, true); fait(loinG, mLoin, false);
    g.userData.sphere = f.boundingSphere; g.userData.jeter = () => { proches.delete(g); for (const o of g.children) o.dispose(); }; proches.add(g); groupe.add(g); return g;
  }

  // Balcons des façades sur rue.
  const dalles = [], pleins = [], grilles = [], creme = new THREE.Color('#cdbfa8'), fer = new THREE.Color('#2f2e2c');
  for (const f of facades) {
    const haut = f.h > 3.4 ? f.h - .75 : f.h, ne = Math.max(1, Math.floor(haut / 3.25 + .4)), eh = haut / ne, cw = f.st === 0 ? 2.7 : 3.3, nc = Math.floor(f.l / cw);
    if (f.st > 1 || ne < 2 || f.l < 5 || f.g > .72) continue;
    const cx = f.l / nc, continu = f.g < .25, metal = f.st === 0 || f.g > .5;
    const poser = (t, y, sor, w, h, d) => { const x = f.ax + f.dx * t + f.nx * sor, yy = f.ay + f.dy * t + f.ny * sor, m = M().makeBasis(V(f.dx, 0, -f.dy), Y, V(f.nx, 0, -f.ny)); m.scale(V(w, h, d)); m.setPosition(x, f.bas + y, -yy); return [x, f.bas + y, -yy, m]; };
    for (let e = 1; e < Math.min(ne, 16); e++) for (let i = 0; i < nc; i += continu ? nc : 1) {
      if (!continu && r() > .5) continue;
      const w = continu ? f.l - .4 : cx * .86, t = continu ? f.l / 2 : (i + .5) * cx, y = e * eh;
      dalles.push([...poser(t, y, .5, w, .14, 1.02), creme]);
      if (metal) grilles.push([...poser(t, y + .55, .98, w, .95, 1), fer]); else { pleins.push([...poser(t, y + .5, .98, w, .88, .08), creme]); }
    }
  }
  const cube = new THREE.BoxGeometry(1, 1, 1), enduit = new THREE.MeshLambertMaterial();
  const cv = Object.assign(document.createElement('canvas'), { width: 512, height: 64 }), x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 7); x.fillRect(0, 56, 512, 5); for (let i = 0; i < 24; i++) x.fillRect(i * 21.6, 0, 6, 64);
  const tg = new THREE.CanvasTexture(cv), mg = new THREE.MeshLambertMaterial({ map: tg, alphaTest: .35, side: THREE.DoubleSide });
  const portee = tactile ? 350 : 800;
  S.semer([[cube, enduit]], dalles, 0, portee); S.semer([[cube, enduit]], pleins, 0, portee); S.semer([[new THREE.PlaneGeometry(1, 1), mg]], grilles, 0, portee * .5, false);

  // Marquages au sol.
  const pos = [], nor = [];
  for (let i = 0; i < R.marques.length; i += 5) {
    const X = R.marques[i] / 10, Yy = R.marques[i + 1] / 10, a = R.marques[i + 2] / 1000, L = R.marques[i + 3] / 10, w = R.marques[i + 4] / 200, dx = Math.cos(a), dy = Math.sin(a);
    const p = (l, s) => { const x = X + dx * l - dy * s, y = Yy + dy * l + dx * s; return [x, alt(x, y) + .02, -y]; }, A = p(0, -w), B = p(L, -w), C = p(L, w), D = p(0, w);
    pos.push(...A, ...B, ...C, ...A, ...C, ...D); for (let k = 0; k < 6; k++) nor.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const mm = eclairer(new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { bruits: true, couleur: 'float us=fbm(vMonde.xz*.7)*.55+bruit(vMonde.xz*7.)*.45;if(us>.66)discard;diffuseColor.rgb=vec3(.56,.55,.51)*(.75+.4*matiere(0.,vMonde.xz/3.).z*.6);' });
  const o = new THREE.Mesh(g, mm); o.receiveShadow = true; groupe.add(o);
  return { groupe, planter, voir(c, k = 1) {
    S.voir(c, k);
    for (const g of proches) { const s = g.userData.sphere, d = c.distanceTo(s.center) - s.radius < net * .7 * k; g.children[0].visible = g.children[1].visible = d; g.children[2].visible = !d; }
  }, nombre: { arbres: R.arbres.length / 3, balcons: dalles.length } };
}
