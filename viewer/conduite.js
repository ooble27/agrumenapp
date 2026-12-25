// Guidage au volant : vue conducteur, vue suivie, vue de dessus ; GPS ou aperçu. La position ne quitte jamais l'appareil.
import * as THREE from 'three';
import { VOITURE, PIED, LARG, versLocal, situer, distance, consigne } from './reseau.js';
import { carrosserie, habitacle } from './voiture.js';
import { vent } from './realiste.js';

const $ = (id) => document.getElementById(id), { clamp, lerp } = THREE.MathUtils, V = (x, y, z) => new THREE.Vector3(x, y, z);
const tourner = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
// Allures de l'aperçu quand OSM ne donne pas de limite, en km/h. Imaginées : jamais présentées comme un temps de trajet.
const ALLURE = [15, 20, 28, 40, 48, 60];

/** Ligne suivie par le véhicule, un point par mètre : décalée dans sa voie, arrondie dans les virages, avec une allure tenable. */
export function parcours(r, mode) {
  const n = Math.max(2, Math.ceil(r.longueur) + 1), X = new Float64Array(n), Y = new Float64Array(n), cap = new Float32Array(n), courbe = new Float32Array(n), v = new Float32Array(n), p = r.points;
  let i = 1, s0 = 0, l = 0, w = 0; const seg = () => { l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); }; seg();
  for (let k = 0; k < n; k++) {
    const s = Math.min(k, r.longueur); while (s > s0 + l && i < p.length - 1) { s0 += l; i++; seg(); }
    while (w < r.voies.length - 1 && s >= r.voies[w].a + r.voies[w].l) w++;
    const a = p[i - 1], b = p[i], u = l ? Math.min(1, (s - s0) / l) : 0, dx = l ? (b[0] - a[0]) / l : 0, dy = l ? (b[1] - a[1]) / l : 0, t = r.voies[w];
    const o = mode === PIED ? LARG[t.cls] * .38 : (t.dr & 3) === 3 ? LARG[t.cls] / 4 : 0; // on roule à droite
    X[k] = a[0] + dx * u * l + dy * o; Y[k] = a[1] + dy * u * l - dx * o;
    v[k] = mode === PIED ? 1.5 : (t.vit || ALLURE[t.cls]) / 3.6 * (t.dr & 64 ? .7 : 1);
  }
  const R = mode === PIED ? 1 : 4;
  for (let tour = 0; tour < 3; tour++) for (const T of [X, Y]) { const c = T.slice(); for (let k = 1; k < n - 1; k++) { const m = Math.min(R, k, n - 1 - k); let q = 0; for (let j = -m; j <= m; j++) q += c[k + j]; T[k] = q / (2 * m + 1); } }
  for (let k = 0; k < n; k++) { const a = Math.max(0, k - 2), b = Math.min(n - 1, k + 2), dx = X[b] - X[a], dy = Y[b] - Y[a]; cap[k] = Math.hypot(dx, dy) > .3 ? Math.atan2(dx, dy) : cap[k - 1] ?? 0; }
  for (let k = 0; k < n; k++) { const a = Math.max(0, k - 3), b = Math.min(n - 1, k + 3); courbe[k] = clamp(Math.atan2(Math.sin(cap[b] - cap[a]), Math.cos(cap[b] - cap[a])) / (b - a), -.25, .25); if (mode === VOITURE) v[k] = Math.min(v[k], Math.sqrt(2.1 / Math.max(.002, Math.abs(courbe[k])))); }
  v[n - 1] = .6; for (let k = n - 2; k >= 0; k--) v[k] = Math.min(v[k], Math.sqrt(v[k + 1] ** 2 + 2 * 1.8)); // freinage anticipé
  return { n, X, Y, v, lire(s) { const k = clamp(Math.floor(s), 0, n - 2), u = clamp(s - k, 0, 1); return { x: lerp(X[k], X[k + 1], u), y: lerp(Y[k], Y[k + 1], u), cap: tourner(cap[k], cap[k + 1], u), courbe: lerp(courbe[k], courbe[k + 1], u), v: lerp(v[k], v[k + 1], u) }; } };
}

const FLECHES = { droit: 'M24 42V9M13 20 24 9l11 11', droite: 'M15 42V26a8 8 0 0 1 8-8h16M29 7l11 11-11 11', 'serre-droite': 'M18 42V28L34 12M20 11h15v15', 'demi-tour': 'M34 42V19a9 9 0 0 0-18 0v17M6 26l10 11 10-11', arrivee: 'M14 43V7h22l-6 8 6 8H14' };
const dessinFleche = (g) => { const gauche = g.endsWith('gauche'), c = FLECHES[g.replace('gauche', 'droite')] ?? FLECHES.droit; return `<path d="${c}"${gauche ? ' transform="matrix(-1 0 0 1 48 0)"' : ''}/>`; };

export function conduire({ net, alt, solRue, scene, camera, controles, toile, stopVol, versSoleil, qualite, fini, echecGps, recalculer }) {
  const doux = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const e = { mode: null, vue: 'conducteur', r: null, p: null, s: 0, v: 0, pose: null, fix: null, veille: null, dernier: 0, transition: null, pause: false, fois: 1, regard: 0, haut: 0, prise: null, tours: 0, freine: 0, tangage: 0, roulis: 0, braque: 0, t: 0, dit: new Set(), arrive: false, pied: false };

  // ---- objets de guidage posés dans la scène
  const auto = carrosserie(), poste = habitacle(), groupe = new THREE.Group(); groupe.visible = false; scene.add(groupe); groupe.add(auto.groupe);
  const uR = { s: { value: 0 }, t: { value: 0 }, fin: { value: 1 }, pres: { value: 6 } };
  const matRuban = new THREE.ShaderMaterial({ uniforms: uR, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -12,
    vertexShader: 'attribute vec2 aR;varying vec2 r;varying float d;void main(){r=aR;vec4 m=viewMatrix*vec4(position,1.);d=-m.z;gl_Position=projectionMatrix*m;}',
    fragmentShader: `uniform float s,t,fin,pres;varying vec2 r;varying float d;void main(){float a=r.x-s;if(a<0.)discard;float b=abs(r.y),e=fwidth(r.y)*1.2+.01;
float f=fract((r.x+b*1.1-t*5.)/8.),k=smoothstep(.0,.03,f)*(1.-smoothstep(.17,.2,f))*(1.-smoothstep(.62,.62+e,b))*(1.-smoothstep(90.,170.,d));
vec3 c=mix(vec3(.02,.17,.72),vec3(.08,.38,.95),1.-b);c=mix(c,vec3(1.),smoothstep(.82,.82+e,b)*.85);c=mix(c,vec3(1.),k*.92);
float o=(1.-smoothstep(1.-e,1.,b))*smoothstep(0.,pres,a)*mix(.9,.45,smoothstep(60.,420.,d))*smoothstep(0.,4.,fin-r.x);gl_FragColor=vec4(c,o);
#include <colorspace_fragment>
}` });
  const ruban = new THREE.Mesh(new THREE.BufferGeometry(), matRuban); ruban.frustumCulled = false; ruban.renderOrder = 7; groupe.add(ruban);
  // Panneau de virage : chevrons animés au carrefour, du côté où l'on tourne.
  const uB = { t: uR.t, sens: { value: 1 }, o: { value: 0 } };
  const balise = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.7), new THREE.ShaderMaterial({ uniforms: uB, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 p;void main(){p=(uv-.5)*vec2(5.2,1.7);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float t,sens,o;varying vec2 p;void main(){vec2 q=abs(p)-vec2(2.6,.85)+.22;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.22,e=fwidth(d);float a=1.-smoothstep(-e,0.,d);if(a<.01)discard;
float x=p.x*sens+abs(p.y)*.9,k=0.;for(int i=0;i<4;i++){float c=-1.35+float(i)*1.1;float l=smoothstep(0.,1.,1.-abs(fract(t*1.1-float(i)*.2)-.35)*2.4);k=max(k,(1.-smoothstep(.2,.2+e,abs(x-c-.2)))*step(abs(p.y),.56)*mix(.38,1.,l));}
vec3 c=mix(vec3(.02,.2,.66),vec3(1.),max(k,smoothstep(-.09-e,-.09,d)*.95));gl_FragColor=vec4(c,a*o);
#include <colorspace_fragment>
}` })); balise.renderOrder = 11; balise.visible = false; groupe.add(balise);
  // Anneaux à l'arrivée.
  const uA = { t: uR.t }, cible = new THREE.Mesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: uA, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float t;varying vec2 p;void main(){float d=length(p),a=0.;for(int i=0;i<2;i++){float f=fract(t*.45+float(i)*.5);a+=(1.-smoothstep(.03,.06,abs(d-f*.94)))*(1.-f);}a+=1.-smoothstep(.1,.13,d);gl_FragColor=vec4(.6,.05,.03,min(a,1.)*.9);
#include <colorspace_fragment>
}` })); cible.renderOrder = 8; groupe.add(cible);

  function tracer() {
    const { p, r } = e, pos = [], aR = [], idx = [], w = e.pied ? .45 : .85;
    if (!r) { ruban.visible = cible.visible = balise.visible = false; return; }
    for (let s = 0, k = 0; s < p.n; s++, k++) { const q = p.lire(s), dx = Math.cos(q.cap) * w, dy = -Math.sin(q.cap) * w; for (const c of [-1, 1]) { const x = q.x + dx * c, y = q.y + dy * c; pos.push(x, solRue(x, y) + .06, -y); aR.push(s, c); } if (k) idx.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k, 2 * k - 1, 2 * k + 1); }
    ruban.geometry.dispose(); const g = ruban.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 2)); g.setIndex(idx);
    uR.fin.value = p.n; const f = p.lire(p.n); cible.position.set(f.x, solRue(f.x, f.y) + .1, -f.y); ruban.visible = cible.visible = true;
  }

  // ---- voix
  const voix = window.speechSynthesis; let parler = !!voix; $('g-voix').hidden = !voix;
  const dire = (t) => { if (!parler || !voix) return; const m = new SpeechSynthesisUtterance(t.replace(/(\d) m\b/g, '$1 mètres').replace(/(\d) km\b/g, '$1 kilomètres')); m.lang = 'fr-FR'; voix.cancel(); voix.speak(m); };
  $('g-voix').onclick = () => { parler = !parler; if (!parler) voix.cancel(); $('g-voix').setAttribute('aria-pressed', parler); };
  const minuscule = (t) => t[0].toLowerCase() + t.slice(1);

  // ---- tableau de bord
  const ecrit = {}, mettre = (id, t) => { if (ecrit[id] !== t) { ecrit[id] = t; $(id).textContent = t; } };
  let fleche = '';
  function afficher() {
    const kmh = Math.round(e.v * 3.6); mettre('g-kmh', String(kmh));
    let vit = 0;
    if (e.r) {
      const { r, s } = e, i = r.etapes.findIndex((x) => x.a > s + 1), suiv = r.etapes[i], reste = Math.max(0, r.longueur - s), d = suiv ? suiv.a - s : reste, fini = !suiv && reste < 8;
      mettre('g-geste', suiv ? consigne(suiv) : fini ? 'Vous êtes arrivé' : 'Continuez jusqu’à l’arrivée'); mettre('g-dans', fini ? '' : distance(d)); mettre('g-reste', `Reste ${distance(reste)}`);
      const ap = suiv && r.etapes[i + 1]; mettre('g-puis', ap && ap.a - suiv.a < 90 ? `Puis ${minuscule(consigne(ap))}` : '');
      const f = suiv ? suiv.geste : 'arrivee'; if (f !== fleche) { fleche = f; $('g-fleche').innerHTML = dessinFleche(f); }
      $('g-avance').value = s / r.longueur; vit = r.voies.find((x) => s < x.a + x.l)?.vit ?? 0;
      if (suiv && e.fois < 3) {
        const loin = clamp(e.v * 16, 80, 400), pres = clamp(e.v * 4, 12, 90);
        if (d < pres && !e.dit.has(i + 'p')) { e.dit.add(i + 'p').add(i + 'l'); dire(consigne(suiv)); } else if (d < loin && d > pres * 1.8 && !e.dit.has(i + 'l')) { e.dit.add(i + 'l'); dire(`Dans ${distance(d)}, ${minuscule(consigne(suiv))}`); }
      }
      if (fini && !e.arrive) { e.arrive = true; dire('Vous êtes arrivé'); }
      const tourne = suiv && /droite|gauche|demi/.test(suiv.geste), vu = tourne && d < 110 && e.vue !== 'dessus' && !e.pied; balise.visible = !!vu;
      if (vu) { const q = e.p.lire(suiv.a), c = e.p.lire(suiv.a - 14).cap, k = suiv.geste.endsWith('droite') ? 1 : -1, x = q.x + Math.sin(c) * 8 - Math.cos(c) * k * 1.5, y = q.y + Math.cos(c) * 8 + Math.sin(c) * k * 1.5; balise.position.set(x, solRue(x, y) + 3.4, -y); balise.rotation.y = -c; uB.sens.value = k; uB.o.value = clamp((110 - d) / 25, 0, 1) * clamp(d / 6, 0, 1) * .95; balise.scale.setScalar(1 + clamp(d / 90, 0, 1) * .7); }
      e.tourne = tourne && d < 45 ? (suiv.geste.endsWith('droite') ? 1 : -1) : 0;
    } else { vit = e.voie?.vit ?? 0; e.tourne = 0; }
    $('g-limite').hidden = !vit; if (vit) mettre('g-limite', String(vit)); $('g-vitesse').toggleAttribute('data-trop', e.mode !== 'apercu' && vit > 0 && kmh > vit + 3);
  }

  // ---- départ, arrêt
  let ecran = null; const veiller = async () => { try { ecran = await navigator.wakeLock?.request('screen'); } catch { /* refusé : l'écran suit ses réglages */ } };
  document.addEventListener('visibilitychange', () => { if (e.mode && !document.hidden) veiller(); });
  const partirDe = (duree) => { e.transition = doux ? null : { t: 0, duree, p: camera.position.clone(), q: camera.quaternion.clone(), f: camera.fov }; };
  function charger(r) { e.r = r; e.p = r && parcours(r, e.pied ? PIED : VOITURE); e.s = 0; e.dit.clear(); e.arrive = false; e.fix = null; tracer(); }
  function demarrer(mode, r, pied) {
    stopVol(); partirDe(2.4); Object.assign(e, { mode, pied, v: 0, pose: null, pause: false, fois: 1, regard: 0, haut: 0, cam: null, voie: null, dernier: 0 });
    charger(r); groupe.visible = true; controles.enabled = false; document.body.dataset.guide = mode; $('guide').hidden = false; veiller();
    $('g-pause').hidden = $('g-allure').hidden = mode !== 'apercu'; $('g-pause').textContent = 'Pause'; $('g-allure').textContent = 'Allure × 1';
    $('g-avance').hidden = !r; $('g-reste').hidden = !r; $('g-fleche').style.display = r ? '' : 'none'; mettre('g-puis', '');
    mettre('g-mode', mode === 'apercu' ? 'Aperçu simulé' : 'Suivi GPS');
    if (mode === 'apercu') { e.pose = { ...e.p.lire(0) }; dire(`Itinéraire de ${distance(r.longueur)}.`); return; }
    mettre('g-geste', 'Recherche de votre position…'); mettre('g-dans', ''); mettre('g-reste', '');
    if (r) e.pose = { ...e.p.lire(0) };
    if (!navigator.geolocation) return refus();
    e.veille = navigator.geolocation.watchPosition(recevoir, refus, { enableHighAccuracy: true, maximumAge: 1000 });
  }
  const refus = (x) => { if (x && x.code !== 1) return mettre('g-mode', 'Signal GPS perdu, reprise automatique…'); arreter(); echecGps(); };
  function arreter() {
    if (!e.mode) return; if (e.veille !== null) navigator.geolocation.clearWatch(e.veille);
    e.veille = e.mode = e.transition = null; groupe.visible = false; controles.enabled = true; vent.value = 0; voix?.cancel(); ecran?.release?.(); ecran = null; $('guide').hidden = true; delete document.body.dataset.guide; camera.rotation.order = 'XYZ'; qualite(1); fini();
  }
  $('g-stop').onclick = arreter;
  $('g-pause').onclick = () => { if (e.arrive) { e.s = 0; e.v = 0; e.arrive = false; e.dit.clear(); e.pause = false; } else e.pause = !e.pause; $('g-pause').textContent = e.pause ? 'Reprendre' : 'Pause'; };
  $('g-allure').onclick = () => { e.fois = { 1: 2, 2: 4, 4: 1 }[e.fois]; $('g-allure').textContent = `Allure × ${e.fois}`; };
  const vues = { conducteur: $('v-conducteur'), suivi: $('v-suivi'), dessus: $('v-dessus') };
  for (const [k, b] of Object.entries(vues)) b.onchange = () => { if (e.vue === k) return; e.vue = k; partirDe(1); e.regard = e.haut = 0; };

  // ---- GPS : une mesure par seconde environ, prolongée entre deux mesures pour un mouvement continu
  function recevoir(g) {
    const c = g.coords, p = versLocal(c.latitude, c.longitude), t = performance.now(); mettre('g-mode', c.accuracy > 60 ? `Suivi GPS, précision ${Math.round(c.accuracy)} m` : 'Suivi GPS');
    let v = c.speed; if (v === null || v === undefined || Number.isNaN(v)) { const a = e.brut; v = a && t - a.t < 1e4 && t > a.t ? Math.hypot(p[0] - a.p[0], p[1] - a.p[1]) / (t - a.t) * 1000 : 0; if (v < .7 || v > 60) v = 0; }
    e.brut = { p, t };
    if (e.r) {
      const q = situer(e.r.points, ...p, e.fix ? e.s : null);
      if (q.d > Math.max(45, c.accuracy * 1.5) && t - e.dernier > 4000) { e.dernier = t; const r = recalculer(p); if (r) { charger(r); dire('Nouvel itinéraire.'); return recevoir(g); } }
      if (q.d <= Math.max(45, c.accuracy)) { if (!e.fix || Math.abs(q.s - e.s) > 150) e.s = q.s; e.fix = { s: q.s, v, t }; return; }
    }
    const s = net.proche(...p, 30, (k) => k.dr & (e.pied ? 256 : 128)), dir = c.heading !== null && !Number.isNaN(c.heading) && v > 1 ? c.heading * Math.PI / 180 : e.pose?.cap ?? s?.cap ?? 0;
    let q = { x: p[0], y: p[1], cap: dir }; e.voie = s?.t;
    if (s) { const cap = Math.cos(s.cap - dir) < 0 ? s.cap + Math.PI : s.cap, o = !e.pied && (s.t.dr & 3) === 3 ? LARG[s.t.cls] / 4 : 0; q = { x: s.x + Math.cos(cap) * o, y: s.y - Math.sin(cap) * o, cap }; }
    e.fix = { libre: q, v, t }; if (!e.r) { mettre('g-dans', ''); mettre('g-geste', s?.t.nom || (s ? 'Rue sans nom dans les données' : 'Hors des rues connues')); }
    if (!e.pose || Math.hypot(e.pose.x - q.x, e.pose.y - q.y) > 150) { e.pose = { ...q, courbe: 0 }; partirDe(2); }
  }

  function avancerPosition(dt) {
    const v0 = e.v;
    if (e.mode === 'apercu') {
      const k = e.pause ? 0 : e.fois; let q = e.p.lire(e.s); const but = e.pause || e.s >= e.r.longueur - .3 ? 0 : q.v;
      for (let t = Math.min(dt, .4) * (k || 1); t > 0; t -= .05) { const h = Math.min(.05, t); q = e.p.lire(e.s); e.v += clamp((but ? Math.max(.6, q.v) : 0) - e.v, -5 * h, 1.7 * h); if (k) e.s = Math.min(e.r.longueur, e.s + e.v * h); }
      e.pose = e.p.lire(e.s); if (e.arrive) mettre2();
    } else if (e.fix) {
      const age = (performance.now() - e.fix.t) / 1000, vu = age > 6 ? 0 : e.fix.v; e.v += (vu - e.v) * Math.min(1, dt * 1.5);
      const av = e.fix.v * Math.min(age, 2.5);
      if (e.fix.libre) { const l = e.fix.libre, x = l.x + Math.sin(l.cap) * av, y = l.y + Math.cos(l.cap) * av, k = Math.min(1, dt * 2.5), a = e.pose.cap; e.pose = { x: lerp(e.pose.x, x, k), y: lerp(e.pose.y, y, k), cap: tourner(a, l.cap, k), courbe: 0 }; }
      else { const ds = e.v * dt + (e.fix.s + av - e.s) * Math.min(1, dt * 1.2); e.s = clamp(e.s + Math.max(0, ds), 0, e.r.longueur); e.pose = e.p.lire(e.s); }
    }
    const acc = dt ? (e.v - v0) / dt : 0; e.freine = acc < -.5 || (e.v < .2 && e.mode === 'apercu') ? 1 : 0; return acc;
  }
  const mettre2 = () => { if ($('g-pause').textContent !== 'Rejouer') $('g-pause').textContent = 'Rejouer'; };

  // Regarder autour : on glisse, le regard revient seul vers la route.
  toile.addEventListener('pointerdown', (x) => { if (e.mode) { e.prise = [x.clientX, x.clientY]; toile.setPointerCapture(x.pointerId); } });
  toile.addEventListener('pointermove', (x) => { if (!e.mode || !e.prise) return; e.regard = clamp(e.regard + (e.prise[0] - x.clientX) * .0035, -2.6, 2.6); e.haut = clamp(e.haut + (x.clientY - e.prise[1]) * .003, -.5, .7); e.prise = [x.clientX, x.clientY]; });
  for (const t of ['pointerup', 'pointercancel']) toile.addEventListener(t, () => { e.prise = null; });

  const but = V(0, 0, 0), Q = new THREE.Quaternion(), Eu = new THREE.Euler(); let lents = 0, vues_ = 0, palier = 1;
  return { e, demarrer, arreter, get actif() { return !!e.mode; }, get immersif() { return !!e.mode && e.vue !== 'dessus'; },
    /** Point autour duquel charger les quartiers : devant le véhicule. */
    get devant() { const q = e.pose; return q ? [q.x + Math.sin(q.cap) * 260, q.y + Math.cos(q.cap) * 260] : null; },
    /** Avant chaque image. Vrai tant que le guidage tient la caméra. */
    avancer(dt) {
      if (!e.mode) return false; e.t += dt; uR.t.value = e.t % 1000; if (!doux) vent.value = e.t;
      if (dt < .39) { vues_++; if (dt > .036) lents++; } if (vues_ >= 50) { if (lents > 30 && palier > .5) { palier -= .25; qualite(palier); } lents = vues_ = 0; }
      const acc = avancerPosition(dt), q = e.pose; if (!q) return true;
      afficher(); const z = solRue(q.x, q.y); e.z = e.z === undefined || Math.abs(e.z - z) > 3 ? z : lerp(e.z, z, Math.min(1, dt * 8));
      const k = Math.min(1, dt * 5), mou = doux ? 0 : 1; e.tangage = lerp(e.tangage, clamp(-acc * .006, -.02, .02) * mou, k); e.roulis = lerp(e.roulis, clamp(q.courbe * e.v * e.v * .012, -.03, .03) * mou, k); e.braque = lerp(e.braque, clamp((q.courbe ?? 0) * 2.65, -.55, .55), k); e.tours += e.v * dt / .32;
      if (!e.prise) { const r = Math.exp(-dt * 1.6); e.regard *= r; e.haut *= r; }
      uR.s.value = e.vue === 'conducteur' ? e.s + 1.5 : e.s + 2.4; uR.pres.value = e.vue === 'conducteur' ? 7 : 2;
      // Le conducteur regarde dans le virage avant que la voiture n'y soit.
      const loin = (d) => (e.r && !(e.fix?.libre)) ? e.p.lire(e.s + d) : { x: q.x + Math.sin(q.cap) * d, y: q.y + Math.cos(q.cap) * d, cap: q.cap };
      const l = loin(11), vise = Math.hypot(l.x - q.x, l.y - q.y) > 3 ? tourner(q.cap, Math.atan2(l.x - q.x, l.y - q.y), .7) : q.cap;
      e.cam = e.cam === null ? vise : tourner(e.cam, vise, Math.min(1, dt * 6 * Math.max(1, e.fois * .6)));
      auto.groupe.position.set(q.x, e.z, -q.y); auto.groupe.rotation.set(0, -q.cap, 0); auto.groupe.visible = !e.pied && e.vue === 'suivi'; auto.animer({ braque: e.braque, tours: e.tours, frein: e.freine, tourne: e.tourne, t: e.t });
      let fov; const large = camera.aspect > 1;
      if (e.vue === 'conducteur') {
        const h = e.pied ? 1.65 : 1.22, c = Math.cos(q.cap), s = Math.sin(q.cap), g = e.pied ? 0 : -.38, pente = (solRue(l.x, l.y) - z) / 11; fov = large ? 56 : 68;
        camera.position.set(q.x + c * g + s * .2, e.z + h + (e.pied && !doux ? Math.abs(Math.sin(e.s * 2.2)) * .035 : 0), -(q.y - s * g + c * .2)); Eu.set(e.haut + clamp(pente, -.2, .2) * .8 + e.tangage + (large ? -.035 : -.02), -(e.cam + e.regard), -e.roulis, 'YXZ'); camera.quaternion.setFromEuler(Eu);
        but.set(q.x + Math.sin(e.cam) * 30, e.z, -q.y - Math.cos(e.cam) * 30);
      } else if (e.vue === 'suivi') {
        const d = (e.pied ? 4.5 : 8.2) + clamp(e.v * .08, 0, 1.6), a = e.cam + e.regard; fov = large ? 50 : 62;
        camera.position.set(q.x - Math.sin(a) * d, e.z + (e.pied ? 2.4 : 3.3) + e.haut * 6, -q.y + Math.cos(a) * d); but.set(q.x + Math.sin(a) * 6, e.z + 1.1, -q.y - Math.cos(a) * 6); camera.lookAt(but); but.set(q.x + Math.sin(e.cam) * 25, e.z, -q.y - Math.cos(e.cam) * 25);
      } else { fov = 42; const a = e.cam + e.regard; but.set(q.x + Math.sin(a) * 35, e.z, -q.y - Math.cos(a) * 35); camera.position.set(q.x - Math.sin(a) * 75, e.z + 95, -q.y + Math.cos(a) * 75); camera.lookAt(but); }
      e.fondu = 1; const T = e.transition;
      if (T) { T.t = Math.min(1, T.t + dt / T.duree); const u = T.t * T.t * (3 - 2 * T.t); e.fondu = u; camera.position.lerpVectors(T.p, camera.position, u); Q.copy(camera.quaternion); camera.quaternion.slerpQuaternions(T.q, Q, u); fov = lerp(T.f, fov, u); if (T.t === 1) e.transition = null; }
      controles.target.copy(but); e.fov = fov; return true;
    },
    get optique() { const h = camera.position.y - (e.z ?? 0); return { fov: e.fov ?? 60, near: clamp(h * .12, .25, 20) }; },
    /** Poste de conduite, dessiné par-dessus la ville. */
    parDessus(rendu) {
      if (!e.mode || e.vue !== 'conducteur' || e.pied || e.fondu < .96 || !e.pose) return;
      const { cam } = poste; cam.fov = camera.fov; cam.aspect = camera.aspect; cam.updateProjectionMatrix();
      poste.regler({ braque: e.braque, tangage: e.tangage, roulis: e.roulis, regard: e.regard + tourner(0, e.cam - e.pose.cap, 1), haut: e.haut + (camera.aspect > 1 ? -.035 : -.02), soleil: versSoleil, cap: e.pose.cap });
      const a = rendu.autoClear; rendu.autoClear = false; rendu.clearDepth(); rendu.render(poste.scene, cam); rendu.autoClear = a;
    } };
}
