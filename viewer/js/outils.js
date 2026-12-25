import * as THREE from 'three';

/** Générateur pseudo-aléatoire déterministe : la ville est identique à chaque visite. */
export function alea(graine) {
  let a = graine >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const choix = (r, liste) => liste[Math.floor(r() * liste.length)];
export const pause = () => new Promise((f) => setTimeout(f));
export const points = (a) => { const p = []; for (let i = 0; i < a.length; i += 2) p.push(new THREE.Vector2(a[i] / 10, a[i + 1] / 10)); return p; };

/** Contour et trous orientés (contour direct, trous indirects). */
export function orienter(anneaux) {
  const b = anneaux.map(points);
  b.forEach((p, i) => { if (THREE.ShapeUtils.isClockWise(p) === (i === 0)) p.reverse(); });
  return b;
}

/** Accumulateur de triangles avec attributs libres. */
export class Maillage {
  constructor(attributs = {}) { this.t = attributs; this.d = { position: [], normal: [] }; for (const k in attributs) this.d[k] = []; }
  tri(a, b, c, n, plus) {
    this.d.position.push(...a, ...b, ...c); this.d.normal.push(...n, ...n, ...n);
    for (const k in plus) this.d[k].push(...plus[k]);
  }
  quad(a, b, c, d, n, plus) { this.tri(a, b, c, n, plus?.[0]); this.tri(a, c, d, n, plus?.[1]); }
  plan(bords, y, plus) {
    const [c, ...t] = bords, tous = c.concat(...t);
    for (const f of THREE.ShapeUtils.triangulateShape(c, t)) this.tri(...f.map((m) => [tous[m].x, y, -tous[m].y]), [0, 1, 0], plus);
  }
  get vide() { return !this.d.position.length; }
  geometrie() {
    const g = new THREE.BufferGeometry();
    for (const k in this.d) g.setAttribute(k, new THREE.Float32BufferAttribute(this.d[k], this.t[k] ?? 3));
    return g;
  }
}

/** Collisions et proximités sur une grille de 12 m. */
export class Grille {
  constructor(pas = 12) { this.pas = pas; this.c = new Map(); }
  cle(i, j) { return (i + 5000) * 10000 + j + 5000; }
  poser(x0, y0, x1, y1, v) {
    const p = this.pas;
    for (let i = Math.floor(Math.min(x0, x1) / p); i <= Math.floor(Math.max(x0, x1) / p); i++)
      for (let j = Math.floor(Math.min(y0, y1) / p); j <= Math.floor(Math.max(y0, y1) / p); j++) {
        const k = this.cle(i, j); (this.c.get(k) ?? this.c.set(k, []).get(k)).push(v);
      }
  }
  *autour(x, y, r) {
    const p = this.pas;
    for (let i = Math.floor((x - r) / p); i <= Math.floor((x + r) / p); i++)
      for (let j = Math.floor((y - r) / p); j <= Math.floor((y + r) / p); j++) { const l = this.c.get(this.cle(i, j)); if (l) yield* l; }
  }
}
/** Point du segment [ax,ay,bx,by] le plus proche de (x,y). */
export function proche(s, x, y) {
  const dx = s[2] - s[0], dy = s[3] - s[1], l = dx * dx + dy * dy;
  const t = l ? Math.min(1, Math.max(0, ((x - s[0]) * dx + (y - s[1]) * dy) / l)) : 0;
  const px = s[0] + dx * t, py = s[1] + dy * t;
  return [px, py, Math.hypot(x - px, y - py), t];
}

/** Injecte du GLSL dans un matériau standard. */
let cles = 0;
export function greffer(mat, { sommet = '', sommetEntete = '', entete = '', couleur = '', uniformes = {} }) {
  const cle = 'greffe' + cles++; // sans clé propre, three partagerait un seul programme
  mat.customProgramCacheKey = () => cle;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniformes);
    s.vertexShader = sommetEntete + '\nvarying vec3 vPosM; varying vec3 vNorM;\n' + s.vertexShader
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 pm = vec4(transformed,1.);\n#ifdef USE_INSTANCING\npm = instanceMatrix*pm;\n#endif\nvPosM=(modelMatrix*pm).xyz; vNorM=normal;' + sommet);
    s.fragmentShader = `varying vec3 vPosM; varying vec3 vNorM;
float h1(vec2 p){p=fract(p*vec2(.1234,.4562)+.17);p+=dot(p,p.yx+3.345);return fract((p.x+p.y)*p.x*17.3);}
float bruit(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float fbm(vec2 p){return bruit(p)*.5+bruit(p*2.1+7.)*.3+bruit(p*4.3+3.)*.2;}
float bande(float x,float a,float b,float e){return smoothstep(a-e,a+e,x)*(1.-smoothstep(b-e,b+e,x));}
float fRug=-1.,fMet=0.;vec3 fEmi=vec3(0.);
${entete}\n` + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + couleur)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(fRug>=0.)roughnessFactor=fRug;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=max(metalnessFactor,fMet);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=fEmi;');
  };
  return mat;
}
