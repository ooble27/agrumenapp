// Le monde fixe : ciel, mer, sols, bâtiments.
import * as THREE from 'three';
import { Maillage, Grille, alea, orienter, greffer, pause } from './outils.js';

export const U = { nuit: { value: 0 }, temps: { value: 0 } };

export const HEURES = {
  matin: { soleil: [0.72, 0.5, -0.4], c: '#ffdcae', i: 4.3, haut: '#2d72b8', bas: '#c9dbe2', ambiance: 0.72, expo: 0.92, nuit: 0 },
  midi: { soleil: [-0.35, 0.86, 0.42], c: '#fff6e4', i: 4.2, haut: '#1f68b3', bas: '#bcd5e2', ambiance: 0.78, expo: 0.86, nuit: 0 },
  soir: { soleil: [-0.86, 0.2, 0.25], c: '#ffa75e', i: 3.9, haut: '#4a6ea3', bas: '#ffc58f', ambiance: 0.62, expo: 0.98, nuit: 0.35 },
  nuit: { soleil: [0.4, 0.7, 0.4], c: '#8fa9d8', i: 0.35, haut: '#070d1f', bas: '#2a2c40', ambiance: 0.32, expo: 1.15, nuit: 1 },
};

export function ciel(scene, rendu) {
  const u = { haut: { value: new THREE.Color() }, bas: { value: new THREE.Color() }, sol: { value: new THREE.Vector3() }, sc: { value: new THREE.Color() }, nuit: U.nuit, temps: U.temps };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}',
    fragmentShader: `varying vec3 d;uniform vec3 haut,bas,sol,sc;uniform float nuit,temps;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float b(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(bas,haut,pow(smoothstep(-.02,.6,y),.6));
float s=max(dot(v,sol),0.);c+=sc*(pow(s,6.)*.16+pow(s,60.)*.3)*(1.-nuit*.8);c+=sc*smoothstep(.9994,.9998,s)*8.*(1.-nuit*.85);
if(v.y>.02){vec2 p=v.xz/(v.y+.12)*1.6+temps*.004;float n=b(p)*.5+b(p*2.3)*.28+b(p*5.1)*.14+b(p*11.)*.08;float k=smoothstep(.5,.85,n)*smoothstep(.02,.25,v.y);
c=mix(c,mix(bas,vec3(1.),.55)*(1.-nuit*.85)+sc*.12*(1.-nuit),k*.5);
vec2 q=floor(v.xz/(v.y+.3)*260.);c+=step(.9975,h(q))*nuit*(1.-k)*.7*h(q+1.);}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), mat);
  dome.frustumCulled = false; dome.renderOrder = -1; scene.add(dome);

  const soleil = new THREE.DirectionalLight();
  soleil.castShadow = true;
  soleil.shadow.camera.near = 10; soleil.shadow.camera.far = 900;
  soleil.shadow.normalBias = 0.12; soleil.shadow.bias = -0.0002;
  scene.add(soleil, soleil.target);
  const hemi = new THREE.HemisphereLight('#cfe4ff', '#b99f78', 0.6); scene.add(hemi);
  scene.fog = new THREE.Fog('#fff', 250, 3400);

  const pm = new THREE.PMREMGenerator(rendu), sceneCiel = new THREE.Scene();
  const dir = new THREE.Vector3(); let env = null, portee = 0;
  const api = {
    regler(nom) {
      const h = HEURES[nom]; dir.set(...h.soleil).normalize();
      u.haut.value.set(h.haut); u.bas.value.set(h.bas); u.sol.value.copy(dir); u.sc.value.set(h.c);
      U.nuit.value = h.nuit; soleil.color.set(h.c); soleil.intensity = h.i; hemi.intensity = h.ambiance;
      scene.fog.color.set(h.bas); rendu.toneMappingExposure = h.expo;
      const m = new THREE.Mesh(dome.geometry, mat); sceneCiel.add(m);
      const e = pm.fromScene(sceneCiel, 0, 1, 2000); sceneCiel.remove(m);
      env?.dispose(); env = e; scene.environment = e.texture; scene.environmentIntensity = h.ambiance;
    },
    suivre(cible, camera, large) {
      dome.position.copy(camera.position);
      if (portee !== large) {
        portee = large; Object.assign(soleil.shadow.camera, { left: -large, right: large, top: large, bottom: -large }); soleil.shadow.camera.updateProjectionMatrix();
      }
      const p = (2 * large) / soleil.shadow.mapSize.x * 4; // pas fixe : ombres sans scintillement
      soleil.target.position.set(Math.round(cible.x / p) * p, 0, Math.round(cible.z / p) * p);
      soleil.position.copy(soleil.target.position).addScaledVector(dir, 420);
    },
    soleil,
  };
  return api;
}

const PALETTE = ['#f1ece0', '#e9dcc0', '#e2c79a', '#d9b48a', '#efe3d6', '#d8a98c', '#cfd6d2', '#e8d9a8', '#c9b9a2', '#f4f0e8', '#b9c7cc', '#dcc7b4'];
const FACADE = {
  sommetEntete: 'attribute vec3 aMur;attribute vec3 aBat;varying vec3 vMur;flat varying vec3 vBat;',
  sommet: 'vMur=aMur;vBat=aBat;',
  entete: `varying vec3 vMur;flat varying vec3 vBat;uniform float nuit;
vec3 pal(float i){${PALETTE.map((c, i) => { const k = new THREE.Color(c); return `if(i<${i + 1}.)return vec3(${k.r.toFixed(3)},${k.g.toFixed(3)},${k.b.toFixed(3)});`; }).join('')}return vec3(.8);}`,
  couleur: `
float H=vBat.y,g=vBat.x,L=vMur.y,u=vMur.x,v=vPosM.y;int st=int(vBat.z+.5);
float e=max(fwidth(u),fwidth(v))*.6+.004;
float haut=H>3.4?H-.75:H;
float ne=max(1.,floor(haut/3.25+.4)),eh=haut/ne;
float cw=st==0?2.7:st==1?3.3:st==2?3.6:1.7;
float nc=floor(L/cw);float cx=nc>0.?L/nc:L;
vec2 c=vec2(u/cx,v/eh),id=floor(c);vec2 f=vec2((fract(c.x)-.5)*cx,fract(c.y)*eh);
vec3 mur=pal(floor(h1(vec2(g,3.))*12.));
if(st==3)mur=mix(vec3(.35,.4,.42),vec3(.72,.72,.7),h1(vec2(g,8.)));
// matière : enduit, coulures, poussière au pied
float gr=fbm(vec2(u*1.3+g*50.,v*.9));
mur*=.86+.22*gr;
float coul=bruit(vec2(u*2.7+g*31.,v*.13));mur*=1.-.2*smoothstep(.55,.95,coul)*smoothstep(.0,3.,v);
mur=mix(mur,vec3(.62,.47,.31),(1.-smoothstep(0.,1.6,v+gr*.8))*.45);
mur*=1.-.18*bande(f.y,0.,.13,e)*step(.5,id.y);
mur*=1.+.12*step(haut-.02,v);
fRug=.92;
vec3 col=mur;
bool rez=id.y<.5,boutique=rez&&vMur.z>.5&&st!=3&&H<60.&&h1(vec2(g,21.))>.22&&cx>2.2;
vec3 V=normalize(cameraPosition-vPosM),N=normalize(vNorM),T=vec3(N.z,0.,-N.x);
vec3 vt=vec3(dot(V,T),V.y,abs(dot(V,N)));
vec2 dec=-vt.xy/max(vt.z,.18);
if(nc>0.&&haut>2.2&&v<haut){
 float r=h1(id+g*91.),r2=h1(id.yx*3.1+g*17.);
 float lw,b0,b1,prof;
 if(boutique){lw=cx*.42;b0=.0;b1=min(2.6,eh-.5);prof=.35;}
 else if(st==0){lw=.55;b0=rez?.0:.35;b1=min(2.35,eh-.4);if(rez&&r>.3){b0=.9;}prof=.22;}
 else if(st==1){lw=cx*.27;b0=(!rez&&r>.45)?.12:.95;b1=min(2.35,eh-.45);prof=.24;}
 else if(st==2){lw=cx*.46;b0=.95;b1=eh-.55;prof=.3;}
 else{lw=cx*.47;b0=.06;b1=eh-.1;prof=.05;}
 bool mur0=!boutique&&st<2&&r2<.1;
 float m=mur0?0.:bande(f.x,-lw,lw,e)*bande(f.y,b0,b1,e);
 vec2 q=f+dec*prof;
 float vit=bande(q.x,-lw,lw,e)*bande(q.y,b0,b1,e);
 // encadrement clair
 if(st==0&&!boutique){float cad=bande(f.x,-lw-.13,lw+.13,e)*bande(f.y,b0-.1,b1+.16,e)*(mur0?0.:1.);col=mix(col,mix(mur,vec3(.95,.93,.88),.7),cad);}
 vec3 dedans;float eclat=0.;
 float allume=step(r2,.42)*smoothstep(.2,1.,nuit);
 if(boutique){
  if(r<.5){ // rideau métallique
   vec3 k=r<.17?vec3(.16,.3,.42):r<.34?vec3(.2,.38,.27):vec3(.46,.45,.42);
   dedans=k*(.75+.25*smoothstep(.2,.8,fract(q.y*7.)))*(.8+.3*gr);fRug=mix(fRug,.55,m);allume=0.;
  }else{ // échoppe ouverte
   // rayonnages : objets de largeurs inégales sur quatre étagères
   vec2 et=vec2(q.x/.24,(q.y-.35)/.52);et.x+=h1(vec2(floor(et.y),g*7.))*3.;vec2 k=floor(et),w=fract(et);
   float o=h1(k+g*13.),ht=.35+.5*o,fin=1.-smoothstep(.12,.5,e);
   vec3 art=mix(vec3(.62,.5,.36),pal(floor(o*12.))*mix(vec3(.95,.45,.3),vec3(.4,.6,.7),h1(k.yx+g)),.65)*.5;
   float ob=bande(w.x,.08,.92,e*4.)*bande(w.y,.1,.1+ht,e*2.)*step(.0,k.y)*step(k.y,3.5)*step(.15,o);
   vec3 fd=vec3(.13,.1,.075)*(.6+.5*q.y/2.6);dedans=mix(fd,art*(.55+.6*w.y),ob*fin);dedans=mix(dedans,mix(fd,vec3(.24,.19,.14),.6),1.-fin);
   dedans=mix(dedans,vec3(.34,.24,.15),(1.-smoothstep(.06,.09,w.y))*step(0.,k.y)*fin);
   allume=smoothstep(.2,1.,nuit);
  }
 }else{
  float ri=step(.5,r)*bande(abs(q.x),lw*.45,lw,e);
  dedans=mix(vec3(.05,.07,.085),vec3(.5,.45,.38)*(.6+.5*r2),ri*.55+step(.82,r)*.5);
  if(st==3)dedans=mix(vec3(.05,.1,.13),vec3(.1,.17,.2),r);
  eclat=1.;
  float cadre=(st==3)?0.:max(1.-bande(q.x,-lw+.06,lw-.06,e)*bande(q.y,b0+.06,b1-.06,e),bande(q.x,-.03,.03,e));
  vec3 cc=h1(vec2(g,5.))>.5?vec3(.82,.8,.76):vec3(.24,.17,.12);
  if(st==0&&r>.38){ // persiennes
   vec3 vo=h1(vec2(g,6.))>.66?vec3(.2,.36,.42):h1(vec2(g,6.))>.33?vec3(.4,.25,.15):vec3(.27,.4,.3);
   dedans=vo*(.62+.4*smoothstep(.15,.7,fract(q.y*11.)));eclat=0.;allume*=.15;cadre=0.;
  }
  dedans=mix(dedans,cc,cadre);eclat*=1.-cadre;
 }
 vec3 tabl=mur*.62;
 vec3 ouv=mix(tabl,dedans,vit);
 col=mix(col,ouv,m);
 fRug=mix(fRug,mix(.9,st==3?.06:.12,eclat),m*vit);
 fMet=eclat*m*vit*(st==3?.55:.25);
 vec3 teinteL=mix(vec3(1.,.55,.22),vec3(.95,.82,.62),h1(id+g*3.));fEmi=teinteL*allume*m*vit*(boutique?dedans*5.+.05:vec3(.16+.5*r*r)*(.45+.55*smoothstep(b0,b1,q.y))*(.75+.25*bruit(q*3.+id)));
 // climatiseurs
 if(st>0&&st<3&&!rez&&r2>.6){vec2 a=f-vec2(cx*.36,.42);float k=bande(a.x,-.38,.38,e)*bande(a.y,-.27,.27,e);
  vec3 cl=mix(vec3(.8,.79,.75),vec3(.25),smoothstep(.21+e,.21-e,length(a-vec2(-.08,0.))));col=mix(col,cl*.9,k);
  col*=1.-.35*bande(a.x,-.38,.45,e)*bande(a.y,-.42,-.27,e);}
}
// brise-soleil des immeubles modernes
if(st==2){col=mix(col,mur*1.12,bande(f.y,eh-.42,eh,e));col*=1.-.3*bande(f.y,eh-.62,eh-.42,e*2.);}
// ombre de contact au sol
col*=.72+.28*smoothstep(0.,1.4,v);
diffuseColor.rgb=col;`,
};

/** Style : 0 bas ancien, 1 immeuble d'habitation, 2 bureaux modernes, 3 mur-rideau. */
export function styleDe(h, r) { return h < 8.5 ? (r < 0.62 ? 0 : 1) : h < 24 ? (r < 0.2 ? 0 : r < 0.74 ? 1 : 2) : h < 42 ? (r < 0.4 ? 1 : 2) : (r < 0.3 ? 1 : r < 0.72 ? 2 : 3); }

export async function construire(scene, D, avance) {
  const C = 200, blocs = new Map();
  const bloc = (x, y) => { const k = Math.floor(x / C) + ',' + Math.floor(y / C); return blocs.get(k) ?? blocs.set(k, { mur: new Maillage({ aMur: 3, aBat: 3 }), toit: new Maillage({ aBat: 3 }) }).get(k); };
  const murs = new Grille(), empreintes = new Grille(24), rues = new Grille(15), facades = [], toits = [];

  D.aretes.forEach((a, i) => { const p = points2(a[2]); a.p = p; for (let k = 1; k < p.length; k++) rues.poser(p[k - 1].x, p[k - 1].y, p[k].x, p[k].y, [p[k - 1].x, p[k - 1].y, p[k].x, p[k].y, i]); });
  const pietonnes = new Set(['footway', 'path', 'steps', 'pedestrian']);
  const versRue = (x, y, r) => { let m = null, d = r; for (const s of rues.autour(x, y, r)) { const c = D.aretes[s[4]][3]; if (pietonnes.has(c) || c === 'service') continue; const q = proche2(s, x, y); if (q < d) { d = q; m = s; } } return m && [m, d]; };

  let n = 0;
  for (const [anneaux, hdm, etat, classe, nom] of D.batiments) {
    if (++n % 900 === 0) { avance('Construction des immeubles', n / D.batiments.length); await pause(); }
    const r = alea(n * 7919), h = hdm === null ? 3.2 + r() * 0.6 : hdm / 10;
    const bords = orienter(anneaux), c0 = bords[0], g = r(), st = classe === 'mosque' ? 0 : styleDe(h, r());
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of c0) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, b = bloc(cx, cy), bat = [g, h, st];
    empreintes.poser(x0, y0, x1, y1, [x0, y0, x1, y1, bords, h]);
    const yt = h > 3.4 ? h - 0.75 : h;
    b.toit.plan(bords, yt, { aBat: [...bat, ...bat, ...bat] });
    if (x1 - x0 > 7 && y1 - y0 > 7) toits.push([cx, cy, yt, x1 - x0, y1 - y0, bords, h]);
    for (const bord of bords) bord.forEach((p, i) => {
      const q = bord[(i + 1) % bord.length], l = Math.hypot(q.x - p.x, q.y - p.y);
      if (l < 0.05) return;
      const N = [(q.y - p.y) / l, 0, (q.x - p.x) / l], mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      const s = l > 2.5 ? versRue(mx, my, 19) : null, face = s && (proche3(s[0], mx, my)[0] - mx) * N[0] - (proche3(s[0], mx, my)[1] - my) * N[2] > 0 ? 1 : 0;
      const A = [p.x, 0, -p.y], B = [q.x, 0, -q.y], Q = [q.x, h, -q.y], P = [p.x, h, -p.y], u3 = [...bat, ...bat, ...bat];
      b.mur.quad(A, B, Q, P, N, [{ aMur: [0, l, face, l, l, face, l, l, face], aBat: u3 }, { aMur: [0, l, face, l, l, face, 0, l, face], aBat: u3 }]);
      murs.poser(p.x, p.y, q.x, q.y, [p.x, p.y, q.x, q.y, h]);
      if (face) facades.push({ ax: p.x, ay: p.y, dx: (q.x - p.x) / l, dy: (q.y - p.y) / l, nx: N[0], ny: -N[2], l, h, st, g, d: s[1] });
    });
  }
  const mFacade = greffer(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), { ...FACADE, uniformes: { nuit: U.nuit } });
  const mToit = greffer(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
    sommetEntete: 'attribute vec3 aBat;flat varying vec3 vBat;', sommet: 'vBat=aBat;', entete: 'flat varying vec3 vBat;',
    couleur: `vec3 k=mix(vec3(.56,.52,.46),vec3(.74,.7,.62),h1(vec2(vBat.x,2.)));if(vBat.y<4.5&&h1(vec2(vBat.x,4.))>.55)k=mix(vec3(.42,.27,.2),vec3(.55,.55,.54),h1(vec2(vBat.x,7.)))*(.75+.25*smoothstep(.2,.8,fract(vPosM.x*4.)));
diffuseColor.rgb=k*(.72+.4*fbm(vPosM.xz*.35+vBat.x*9.));` });
  for (const b of blocs.values()) {
    const m = new THREE.Mesh(b.mur.geometrie(), mFacade); m.castShadow = m.receiveShadow = true; scene.add(m);
    const t = new THREE.Mesh(b.toit.geometrie(), mToit); t.castShadow = t.receiveShadow = true; scene.add(t);
  }
  avance('Pose des chaussées et trottoirs', 1); await pause();
  sols(scene, D);
  // Rivage : on ne roule pas dans la mer.
  for (const a of D.commune) for (const bord of orienter(a)) bord.forEach((p, i) => { const q = bord[(i + 1) % bord.length]; murs.poser(p.x, p.y, q.x, q.y, [p.x, p.y, q.x, q.y, 0]); });

  const dans = (x, y) => {
    for (const b of empreintes.autour(x, y, 0)) {
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      let k = false;
      for (const bord of b[4]) for (let i = 0, j = bord.length - 1; i < bord.length; j = i++) { const a = bord[i], c = bord[j]; if ((a.y > y) !== (c.y > y) && x < ((c.x - a.x) * (y - a.y)) / (c.y - a.y) + a.x) k = !k; }
      if (k) return b;
    }
    return null;
  };
  return { murs, rues, facades, toits, dans, pietonnes };
}
const points2 = (a) => { const p = []; for (let i = 0; i < a.length; i += 2) p.push(new THREE.Vector2(a[i] / 10, a[i + 1] / 10)); return p; };
function proche3(s, x, y) { const dx = s[2] - s[0], dy = s[3] - s[1], l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((x - s[0]) * dx + (y - s[1]) * dy) / l)) : 0; return [s[0] + dx * t, s[1] + dy * t]; }
function proche2(s, x, y) { const p = proche3(s, x, y); return Math.hypot(p[0] - x, p[1] - y); }

function sols(scene, D) {
  const pose = (m, mat, ombre = true) => { if (m.vide) return; const o = new THREE.Mesh(m.geometrie(), mat); o.receiveShadow = ombre; scene.add(o); };
  const std = (couleur, entete = '', plus = {}) => greffer(new THREE.MeshStandardMaterial({ roughness: 0.95, ...plus }), { couleur, entete: 'uniform float temps;' + entete, uniformes: { temps: U.temps } });
  const sable = std(`float a=fbm(vPosM.xz*.05),b=fbm(vPosM.xz*1.4),d=bruit(vPosM.xz*14.);vec3 k=mix(vec3(.62,.49,.33),vec3(.74,.62,.45),a);k=mix(k,vec3(.42,.36,.29),smoothstep(.5,.85,b)*.5);diffuseColor.rgb=k*(.86+.2*d);`);
  const loin = std('diffuseColor.rgb=mix(vec3(.55,.48,.38),vec3(.68,.6,.48),fbm(vPosM.xz*.01));');
  const goudron = std(`float a=fbm(vPosM.xz*.12),b=bruit(vPosM.xz*22.),t=fbm(vPosM.xz*.6+40.);vec3 k=mix(vec3(.15,.148,.145),vec3(.24,.228,.21),a);
k=mix(k,vec3(.12,.12,.125),smoothstep(.62,.66,t)*.55);k=mix(k,vec3(.5,.41,.29),smoothstep(.56,.9,fbm(vPosM.xz*.28+9.))*.5);
float f=abs(bruit(vPosM.xz*.9)-.5);k*=1.-.22*(1.-smoothstep(0.,.014,f))*step(.58,a);diffuseColor.rgb=k*(.82+.3*b);fRug=.88-.12*smoothstep(.62,.66,t);`);
  const paves = std(`vec2 p=vPosM.xz/.42;float e=max(fwidth(p.x),fwidth(p.y));vec2 q=abs(fract(p)-.5);float j=smoothstep(.5-.035-e,.5-.03,max(q.x,q.y))*(1.-smoothstep(.3,.8,e));
float a=fbm(vPosM.xz*.2),n=h1(floor(p));vec3 k=mix(vec3(.6,.55,.47),vec3(.7,.63,.52),a);k*=.9+.14*n*(1.-smoothstep(.3,.8,e));k*=1.-.35*j;k=mix(k,vec3(.66,.52,.35),smoothstep(.5,.85,fbm(vPosM.xz*.5+5.))*.55);
if(vNorM.y<.5)k=vec3(.6,.58,.53);diffuseColor.rgb=k*(.86+.2*bruit(vPosM.xz*17.));`);
  const herbe = std(`float a=fbm(vPosM.xz*.3),b=bruit(vPosM.xz*19.);vec3 k=mix(vec3(.2,.3,.1),vec3(.42,.44,.19),a);k=mix(k,vec3(.62,.5,.33),smoothstep(.6,.82,fbm(vPosM.xz*.11+3.))*.7);diffuseColor.rgb=k*(.7+.5*b);`);
  const terrain = std('vec3 k=mix(vec3(.6,.42,.27),vec3(.7,.52,.35),fbm(vPosM.xz*.2));diffuseColor.rgb=k*(.86+.2*bruit(vPosM.xz*15.));');

  const terre = new Maillage(), loinM = new Maillage(), gazon = new Maillage(), jeux = new Maillage(), plage = new Maillage();
  for (const a of D.commune) {
    const b = orienter(a); terre.plan(b, 0);
    for (const bord of b) bord.forEach((p, i) => { const q = bord[(i + 1) % bord.length], l = Math.hypot(q.x - p.x, q.y - p.y) || 1; terre.quad([p.x, -4, -p.y], [q.x, -4, -q.y], [q.x, 0, -q.y], [p.x, 0, -p.y], [(q.y - p.y) / l, 0, (q.x - p.x) / l]); });
  }
  D.contexte.forEach((a) => loinM.plan(orienter(a), -0.1));
  D.verts.forEach(([c, a]) => (c === 'pitch' ? jeux : gazon).plan(orienter(a), c === 'pitch' ? 0.05 : 0.08));
  D.plages.forEach((a) => plage.plan(orienter(a), 0.03));
  pose(terre, sable); pose(loinM, loin); pose(gazon, herbe); pose(jeux, terrain); pose(plage, std('diffuseColor.rgb=vec3(.86,.74,.54)*(.88+.18*bruit(vPosM.xz*9.));'));

  const T = D.tuile / 10;
  for (const k in D.sols) {
    const [ch, tr] = D.sols[k], c = new Maillage(), t = new Maillage();
    ch.forEach((a) => c.plan(orienter(a), 0.06));
    for (const a of tr) {
      const b = orienter(a); t.plan(b, 0.19);
      for (const bord of b) bord.forEach((p, i) => { // bordure, sauf aux raccords de tuiles
        const q = bord[(i + 1) % bord.length], bordX = p.x === q.x && Math.abs(p.x % T) < 0.01, bordY = p.y === q.y && Math.abs(p.y % T) < 0.01, l = Math.hypot(q.x - p.x, q.y - p.y);
        if (!bordX && !bordY && l > 0) t.quad([p.x, 0, -p.y], [q.x, 0, -q.y], [q.x, 0.19, -q.y], [p.x, 0.19, -p.y], [(q.y - p.y) / l, 0, (q.x - p.x) / l]);
      });
    }
    pose(c, goudron); pose(t, paves);
  }

  // Marquages : axe des grandes rues à double sens et passages piétons.
  const blanc = new Maillage(), deg = new Map();
  const grandes = new Set(['primary', 'trunk', 'secondary', 'tertiary']);
  D.aretes.forEach((a) => { if (grandes.has(a[3]) || a[3] === 'residential') for (const n of [a[0], a[1]]) deg.set(n, (deg.get(n) ?? 0) + 1); });
  const bandeB = (x, y, dx, dy, L, w) => { const nx = -dy * w / 2, ny = dx * w / 2, y0 = 0.085, A = [x + nx, y0, -y - ny], B = [x - nx, y0, -y + ny]; blanc.quad(A, B, [x - nx + dx * L, y0, -y + ny - dy * L], [x + nx + dx * L, y0, -y - ny - dy * L], [0, 1, 0]); };
  for (const a of D.aretes) {
    if (!grandes.has(a[3])) continue;
    const p = a.p, w = a[6]; let s = 0; const tot = p.reduce((t, q, i) => t + (i ? q.distanceTo(p[i - 1]) : 0), 0);
    for (let i = 1; i < p.length; i++) {
      const l = p[i].distanceTo(p[i - 1]); if (!l) continue; const dx = (p[i].x - p[i - 1].x) / l, dy = (p[i].y - p[i - 1].y) / l;
      if (w >= 6.5) for (let t = (6 - (s % 6)) % 6; t < l - 2.4; t += 6) if (s + t > 9 && s + t < tot - 11) bandeB(p[i - 1].x + dx * t, p[i - 1].y + dy * t, dx, dy, 2.4, 0.13);
      for (const [fin, x, y, sx] of [[i === 1 && deg.get(a[0]) > 2, p[0].x, p[0].y, 1], [i === p.length - 1 && deg.get(a[1]) > 2, p[i].x, p[i].y, -1]])
        if (fin && l > 14 && tot > 24) for (let o = -w / 2 + 0.6; o < w / 2 - 0.3; o += 1) bandeB(x + dx * sx * 7 - dy * o, y + dy * sx * 7 + dx * o, dx * sx, dy * sx, 2.6, 0.48);
      s += l;
    }
  }
  pose(blanc, std('diffuseColor.rgb=vec3(.82,.8,.74);diffuseColor.rgb*=.72+.4*fbm(vPosM.xz*3.);if(bruit(vPosM.xz*6.)*.5+fbm(vPosM.xz*.7)*.5>.66)discard;', '', { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));

  const mer = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), std(
    `vec3 vv=cameraPosition-vPosM;float loin=smoothstep(50.,1800.,length(vv));diffuseColor.rgb=mix(vec3(.03,.2,.24),vec3(.02,.12,.2),loin);fRug=mix(.12,.32,loin);`, '', { roughness: 0.15 }));
  const base = mer.material.onBeforeCompile;
  mer.material.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `
vec2 o=vPosM.xz;float k=1.-smoothstep(100.,2500.,length(cameraPosition-vPosM))*.85;
vec2 gx=vec2(bruit(o*.21+temps*.5)-bruit(o*.21+temps*.5+vec2(.4,0.)),bruit(o*.21+temps*.5)-bruit(o*.21+temps*.5+vec2(0.,.4)))+.5*vec2(bruit(o*.9-temps*.8)-bruit(o*.9-temps*.8+vec2(.4,0.)),bruit(o*.9-temps*.8)-bruit(o*.9-temps*.8+vec2(0.,.4)));
normal=normalize((viewMatrix*vec4(normalize(vec3(gx.x*k*.7,1.,gx.y*k*.7)),0.)).xyz);`); };
  mer.position.y = -2.2; scene.add(mer);
}
