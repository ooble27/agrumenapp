// Dessin du réseau réel (rues, sens uniques, arrêts, feux…) et panneau d'itinéraire.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Semis } from './realiste.js';
import { VOITURE, PIED, versLocal, situer, placer, distance, consigne } from './reseau.js';

const LARG = [2.2, 4, 5.5, 7, 9, 11], V = (x, y, z) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
const $ = (id) => document.getElementById(id);
const GENRE = [['Arrêt de bus', '#1f6fb2'], ['Station BRT', '#14804a'], ['Gare TER', '#b0302a']];
export const nomArret = (a) => a[0] ? (a[3] ? `${['', 'BRT', 'TER'][a[3]]} ${a[0]}` : a[0]) : 'Arrêt de bus';

/** Rues, voies ferrées, flèches de sens unique, mobilier relevé. `dedans` : zone où le sol réaliste dessine déjà les rues. */
export async function dessiner({ N, net, alt, eclairer, uCiel, dedans, tactile, pause }) {
  const groupe = new THREE.Group(), rues = [new THREE.Group(), new THREE.Group()]; groupe.add(...rues);
  const mat = eclairer(new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { bruits: true, voie: true, entete: 'varying vec4 vVoie;', couleur: `if(reel>.5){
float pas=length(fwidth(vMonde.xz)),pres=1.-smoothstep(.2,2.,pas);bool terre=vColor.g<vColor.r*.74;float t=fbm(vMonde.xz*.12);
vec3 m=terre?matiere(4.,vMonde.xz/3.):matiere(0.,vMonde.xz/3.);
diffuseColor.rgb=(terre?mix(vec3(.42,.31,.2),vec3(.52,.4,.27),t):mix(vec3(.1,.098,.094),vec3(.17,.16,.147),t))*mix(1.,m.z,pres);gBosse=vec3(m.x,0.,m.y)*.8*pres;
if(vVoie.y>0.){float b=vVoie.y-abs(vVoie.x),e=max(fwidth(vVoie.x),.012);
 if(!terre&&b<.95){ // poussière puis sable du bas-côté, au contour irrégulier
  float k=smoothstep(.95,.1,b+(fbm(vMonde.xz*.9)-.5)*.9);vec3 a=matiere(4.,vMonde.xz/3.);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.4,.32,.22),vec3(.5,.41,.29),t)*mix(1.,a.z,pres),k*.92);}
 else if(!terre&&vVoie.w>2.5){ // axe discontinu et rives des grandes voies : convention, pas un relevé
  float u=fbm(vMonde.xz*.7)*.5+bruit(vMonde.xz*7.)*.4,l=vVoie.w>9.?0.:bande(vVoie.x,-.07,.07,e)*step(fract(vVoie.z/9.),.36);l=max(l,bande(b,1.12,1.24,e));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.57,.53),l*step(u,.6)*(1.-smoothstep(.1,.5,pas)));}}}` });
  const teintes = ['#bdb8ae', '#cbc7be', '#d6d2c8', '#dcd6c4', '#e4d9b4', '#e6d3a0'].map((c) => new THREE.Color(c)), piste = new THREE.Color('#c9a878'), rail = new THREE.Color('#6d6a68');
  const dalles = new Map(), dalle = (x, y) => { const d = +!dedans(x, y), k = `${d},${Math.floor(x / 2500)},${Math.floor(y / 2500)}`; return dalles.get(k) ?? dalles.set(k, { d, pos: [], col: [], voie: [], idx: [] }).get(k); };
  const ruban = (brut, w, c, ronds = true, cls = -1) => {
    const p = [brut[0]]; for (let i = 1; i < brut.length; i++) { const [a, b] = [brut[i - 1], brut[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 20)); for (let k = 1; k <= n; k++) p.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
    const mi = p[p.length >> 1], D = dalle(...mi), pt = (x, y, q = 0, s = 0, h = .4) => { D.pos.push(x, alt(x, y) + h, -y); D.col.push(c.r, c.g, c.b); D.voie.push(q, cls < 1 ? 0 : w, s, cls); return D.pos.length / 3 - 1; };
    let av = null, s = 0;
    p.forEach((v, i) => {
      if (i) s += Math.hypot(v[0] - p[i - 1][0], v[1] - p[i - 1][1]);
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l;
      let e = w; if (i && i < p.length - 1) { const u = Math.hypot(v[0] - a[0], v[1] - a[1]) || 1; e = w / Math.max(.6, Math.abs(dx * (v[0] - a[0]) / u + dy * (v[1] - a[1]) / u)); }
      const g = pt(v[0] - dy * e, v[1] + dx * e, -w, s), d = pt(v[0] + dy * e, v[1] - dx * e, w, s);
      if (av) D.idx.push(av[0], av[1], d, av[0], d, g); av = [g, d];
    });
    if (ronds) for (const q of [p[0], p[p.length - 1]]) { const o = pt(...q), s = o + 1; for (let k = 0; k < 6; k++) pt(q[0] + Math.cos(k * Math.PI / 3) * w, q[1] + Math.sin(k * Math.PI / 3) * w, w); for (let k = 0; k < 6; k++) D.idx.push(o, s + k, s + (k + 1) % 6); }
  };
  const ordre = net.t.filter((t) => !(t.dr & 32)).sort((a, b) => a.cls - b.cls); let n = 0;
  for (const t of ordre) { ruban(t.p, LARG[t.cls] / 2 + (t.cls && !dedans(...t.p[0]) ? .9 : 0), t.dr & 64 ? piste : teintes[t.cls], t.cls > 0, t.cls + ((t.dr & 3) === 3 ? 0 : 10)); if (!(++n % 12000)) await pause(); }
  for (const c of N.rails) for (const s of [-.75, .75]) { const p = []; let x = 0, y = 0; for (let i = 0; i < c.length; i += 2) p.push([(x += c[i]) / 10 + s, (y += c[i + 1]) / 10]); ruban(p, .12, rail, false); }
  for (const d of dalles.values()) {
    const g = new THREE.BufferGeometry(), nor = new Int8Array(d.pos.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 127;
    g.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(d.col, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setAttribute('aVoie', new THREE.Float32BufferAttribute(d.voie, 4)); g.setIndex(d.idx);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; rues[d.d].add(m);
  }
  // Flèches de sens unique : symbole de carte, pas un marquage relevé au sol.
  const forme = new THREE.Shape([[-.35, -2.2], [.35, -2.2], [.35, .4], [1.1, .4], [0, 2.4], [-1.1, .4], [-.35, .4]].map(([x, y]) => new THREE.Vector2(x, y))), gf = new THREE.ShapeGeometry(forme).rotateX(-Math.PI / 2);
  const fleches = [new THREE.Group(), new THREE.Group()], semis = fleches.map((g) => new Semis(g, 900)), listes = [[], []]; groupe.add(...fleches);
  for (const t of net.t) if (t.cls && !(t.dr & 32) && ((t.dr & 3) === 1 || (t.dr & 3) === 2) && t.l > 24) {
    const inv = (t.dr & 3) === 2, k = Math.ceil(t.l / 90);
    for (let i = 0; i < k; i++) { const q = placer(inv ? [...t.p].reverse() : t.p, t.l * (i + .5) / k), z = alt(q.x, q.y), s = .7 + t.cls * .12; listes[+!dedans(q.x, q.y)].push([q.x, z, -q.y, new THREE.Matrix4().compose(V(q.x, z + .5, -q.y), new THREE.Quaternion().setFromAxisAngle(Y, -q.cap), V(s, 1, s))]); }
  }
  const mf = new THREE.MeshBasicMaterial({ color: '#2f6ea5', polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  semis.forEach((s, i) => s.semer([[gf, mf]], listes[i], 0, 750, false));

  // Mobilier à sa vraie place, de forme générique. Visible en mode réaliste.
  const mobilier = new THREE.Group(), sm = new Semis(mobilier, 900), gris = new THREE.MeshLambertMaterial({ color: '#8b8e8c' }), noir = new THREE.MeshLambertMaterial({ color: '#23272a' }); groupe.add(mobilier);
  const boite = (x, y, z, a, b, c) => new THREE.BoxGeometry(a, b, c).translate(x, y, z), tube = (h, r) => new THREE.CylinderGeometry(r * .7, r, h, 8).translate(0, h / 2, 0);
  const place = (x, y, cap = 0) => { const z = alt(x, y); return [x, z, -y, new THREE.Matrix4().compose(V(x, z, -y), new THREE.Quaternion().setFromAxisAngle(Y, cap), V(1, 1, 1))]; };
  const versVoie = ([x, y]) => { const s = net.proche(x / 10, y / 10, 30, (t) => t.cls); return place(x / 10, y / 10, s ? Math.atan2(-(s.y - y / 10), s.x - x / 10) : 0); };
  sm.semer([[mergeGeometries([tube(8, .1), boite(.9, 7.9, 0, 1.9, .07, .07), boite(1.8, 7.85, 0, .6, .09, .22)]), gris]], N.lampes.map(versVoie), 0, 700);
  const cote = ([x, y]) => { const s = net.proche(x / 10, y / 10, 30, (t) => t.cls > 0); if (!s) return place(x / 10, y / 10); const l = LARG[s.t.cls] / 2 + 1; return place(x / 10 + Math.cos(s.cap) * l, y / 10 - Math.sin(s.cap) * l, -s.cap); };
  const lampe = (y, c) => [new THREE.SphereGeometry(.11, 10, 8).translate(0, y, .17), new THREE.MeshBasicMaterial({ color: c })], pf = N.feux.map(cote);
  sm.semer([[tube(3.3, .07), gris], [boite(0, 2.95, 0, .32, .95, .28), noir], lampe(3.25, '#7a1f1a'), lampe(2.95, '#7a5a16'), lampe(2.65, '#2fbf6a')], pf, 0, 600);
  sm.semer([[tube(2.6, .04), gris], [boite(0, 2.45, 0, .06, .6, .5), new THREE.MeshLambertMaterial({ color: '#1f6fb2' })]], N.arrets.filter((a) => !a[3]).map((a) => versVoie(a.slice(1))), 0, 450);
  { const pos = [];
    for (const c of N.clotures) { let x = 0, y = 0, a = null; for (let i = 0; i < c.length; i += 2) { x += c[i]; y += c[i + 1]; const b = [x / 10, y / 10]; if (a) { const za = alt(...a) - .3, zb = alt(...b) - .3, h = 2.3; pos.push(a[0], za, -a[1], b[0], zb, -b[1], b[0], zb + h, -b[1], a[0], za, -a[1], b[0], zb + h, -b[1], a[0], za + h, -a[1]); } a = b; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, eclairer(new THREE.MeshLambertMaterial({ color: '#b3a792', side: THREE.DoubleSide }), { bruits: true, couleur: 'diffuseColor.rgb*=matiere(3.,vec2(vMonde.x+vMonde.z,vMonde.y)/2.6).z;' })); m.castShadow = m.receiveShadow = true; mobilier.add(m); }

  // Pastilles des arrêts, de taille fixe à l'écran.
  const pastille = (c) => { const k = document.createElement('canvas'); k.width = k.height = 64; const x = k.getContext('2d'); x.beginPath(); x.arc(32, 32, 24, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 8; x.strokeStyle = '#fff'; x.stroke(); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const arrets = new THREE.Group(), bus = []; groupe.add(arrets);
  GENRE.forEach(([, c], i) => {
    const l = N.arrets.filter((a) => a[3] === i), g = new THREE.BufferGeometry().setFromPoints(l.map((a) => V(a[1] / 10, alt(a[1] / 10, a[2] / 10) + 4, -a[2] / 10)));
    const o = new THREE.Points(g, new THREE.PointsMaterial({ map: pastille(c), size: (i ? 17 : 11) * Math.min(devicePixelRatio, tactile ? 1.75 : 2), sizeAttenuation: false, transparent: true, alphaTest: .3, depthTest: i === 0, toneMapped: false, fog: false })); o.renderOrder = 5; o.frustumCulled = false; arrets.add(o); if (!i) bus.push(o);
  });
  const P = new THREE.Vector3();
  return { groupe, rues, fleches, mobilier, arrets,
    voir(cam, d, pieton) { semis.forEach((s) => s.voir(cam, 1)); sm.voir(cam, 1); bus[0].visible = d < 3200 && !pieton; arrets.children[1].visible = arrets.children[2].visible = !pieton; },
    /** Arrêt sous le curseur, à 14 pixels près. */
    toucher(px, py, camera) {
      if (!arrets.visible) return null; let m = null, e = 14;
      for (const a of N.arrets) { if (!arrets.children[a[3]].visible) continue; P.set(a[1] / 10, alt(a[1] / 10, a[2] / 10) + 4, -a[2] / 10).project(camera); if (P.z > 1) continue; const q = Math.hypot((P.x + 1) / 2 * innerWidth - px, (1 - P.y) / 2 * innerHeight - py); if (q < e) { e = q; m = a; } }
      return m;
    } };
}

/** Panneau d'itinéraire : départ, arrivée, consignes, aperçu et suivi GPS. La position ne quitte jamais l'appareil. */
export function trajet({ net, alt, scene, camera, controles, chercher, redessiner, stopVol, cadrer, surMobile }) {
  const bouts = { de: null, a: null }, etat = { r: null, s: 0, mode: null, veille: null, dernier: 0, champ: 'de', pos: null };
  const mats = [1, .4].map((o, i) => new LineMaterial({ color: i ? '#2a7de1' : '#1a66d0', linewidth: 7, worldUnits: false, transparent: true, opacity: o, depthTest: !i, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -10 }));
  let traits = []; const marques = new THREE.Group(); scene.add(marques);
  const epingle = (c) => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false, depthTest: false, transparent: true }); g.add(new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 14).translate(0, 1.4, 0), m), new THREE.Mesh(new THREE.ConeGeometry(.36, 1.2, 16).rotateX(Math.PI).translate(0, .6, 0), m)); g.visible = false; g.traverse((o) => { o.renderOrder = 9; }); marques.add(g); return g; };
  const eDe = epingle('#14804a'), eA = epingle('#c8402f');
  const moi = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[0, 1.2], [.85, -.9], [0, -.45], [-.85, -.9]].map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0f4fb5', toneMapped: false, depthTest: false, transparent: true, side: THREE.DoubleSide })); moi.visible = false; moi.renderOrder = 10; marques.add(moi);
  const dire = (t) => { $('t-etat').textContent = t; };
  const mode = () => ($('t-pied').checked ? PIED : VOITURE);
  const poser = (e, p) => { e.visible = !!p; if (p) e.position.set(p[0], alt(...p), -p[1]); };

  function tracer() {
    for (const l of traits) { scene.remove(l); l.geometry.dispose(); } traits = [];
    if (!etat.r) return;
    const c = []; let av = null; for (const p of etat.r.points) { if (av) { const n = Math.ceil(Math.hypot(p[0] - av[0], p[1] - av[1]) / 20); for (let k = 1; k <= n; k++) { const x = av[0] + (p[0] - av[0]) * k / n, y = av[1] + (p[1] - av[1]) * k / n; c.push(x, alt(x, y) + .9, -y); } } else c.push(p[0], alt(...p) + .9, -p[1]); av = p; }
    if (c.length < 6) return;
    traits = mats.map((m) => { const l = new Line2(new LineGeometry().setPositions(c), m); l.frustumCulled = false; l.renderOrder = m.depthTest ? 7 : 6; scene.add(l); return l; });
  }
  function calculer(vue = true) {
    poser(eDe, bouts.de?.p); poser(eA, bouts.a?.p); etat.r = null; $('t-liste').replaceChildren(); $('t-actions').hidden = true; dire('');
    if (bouts.de && bouts.a) {
      const a = net.accrocher(...bouts.de.p, mode()), b = net.accrocher(...bouts.a.p, mode()), loin = Math.max(a?.d ?? 1e9, b?.d ?? 1e9);
      const r = a && b && net.itineraire(a, b, mode());
      if (!r) dire('Aucun itinéraire trouvé dans les données entre ces deux points.');
      else {
        etat.r = r; dire(`${distance(r.longueur)} ${mode() === PIED ? 'à pied' : 'en voiture'}.${loin > 120 ? ` Un des points est à ${distance(loin)} de la rue la plus proche.` : ''}`);
        $('t-liste').append(...r.etapes.map((e) => { const li = document.createElement('li'), s = document.createElement('span'); li.append(consigne(e), s); s.textContent = distance(e.l); return li; }), Object.assign(document.createElement('li'), { textContent: 'Vous êtes arrivé' }));
        $('t-actions').hidden = false; if (vue) cadrer(r.points);
      }
    }
    tracer(); redessiner();
  }
  const fixer = (cle, p, nom) => { bouts[cle] = p && { p, nom }; $('t-' + cle).value = nom ?? ''; etat.champ = cle === 'de' && !bouts.a ? 'a' : cle === 'a' && !bouts.de ? 'de' : etat.champ; arreter(); calculer(); };
  for (const cle of ['de', 'a']) {
    const c = $('t-' + cle); c.onfocus = () => { etat.champ = cle; c.select(); };
    c.onchange = () => { if (!c.value.trim()) return fixer(cle, null, ''); const r = chercher(c.value); if (r) fixer(cle, r.p, r.nom); else { bouts[cle] = null; arreter(); calculer(); dire(`« ${c.value} » est introuvable. Essayez un autre nom ou touchez la carte.`); } };
  }
  $('t-voiture').onchange = $('t-pied').onchange = () => { arreter(); calculer(); };
  $('t-inverser').onclick = () => { [bouts.de, bouts.a] = [bouts.a, bouts.de]; for (const c of ['de', 'a']) $('t-' + c).value = bouts[c]?.nom ?? ''; arreter(); calculer(); };
  const REFUS = 'Position indisponible. Autorisez la localisation dans le navigateur, ou choisissez un départ sur la carte.';
  $('t-moi').onclick = () => { if (!navigator.geolocation) return dire(REFUS); dire('Recherche de votre position…'); navigator.geolocation.getCurrentPosition((g) => { const p = versLocal(g.coords.latitude, g.coords.longitude); if (!net.accrocher(...p, mode())) return dire('Vous êtes hors de la zone couverte, la presqu’île de Dakar.'); fixer('de', p, 'Ma position'); }, () => dire(REFUS), { enableHighAccuracy: true, timeout: 15000 }); };

  // Suivi : même affichage pour l'aperçu (position simulée) et pour le GPS.
  function montrer(q, s) {
    etat.s = s; etat.pos = q; moi.visible = true; moi.position.set(q.x, alt(q.x, q.y) + 1.5, -q.y); moi.rotation.y = -q.cap;
    const suiv = etat.r.etapes.find((e) => e.a > s + 1), reste = etat.r.longueur - s;
    $('g-geste').textContent = suiv ? consigne(suiv) : reste < 15 ? 'Vous êtes arrivé' : 'Continuez jusqu’à l’arrivée'; $('g-dans').textContent = distance(suiv ? suiv.a - s : reste); $('g-reste').textContent = `Reste ${distance(reste)}`;
    redessiner();
  }
  function demarrer(m) {
    if (!etat.r) return; stopVol(); etat.mode = m; etat.s = 0; etat.pos = null; document.body.dataset.guide = m; $('guide').hidden = false; $('trajet').hidden = true; $('g-mode').textContent = m === 'apercu' ? 'Aperçu du trajet' : 'Suivi GPS';
    if (m === 'apercu') montrer(placer(etat.r.points, 0), 0);
    else {
      $('g-geste').textContent = 'Recherche de votre position…'; $('g-dans').textContent = $('g-reste').textContent = '';
      if (!navigator.geolocation) return echec();
      etat.veille = navigator.geolocation.watchPosition((g) => {
        $('g-mode').textContent = 'Suivi GPS';
        const p = versLocal(g.coords.latitude, g.coords.longitude), q = situer(etat.r.points, ...p), t = Date.now();
        if (q.d > Math.max(50, g.coords.accuracy * 1.5) && t - etat.dernier > 5000) { // hors du trajet : on recalcule depuis ici
          etat.dernier = t; bouts.de = { p, nom: 'Ma position' }; $('t-de').value = 'Ma position'; const a = net.accrocher(...p, mode()), b = net.accrocher(...bouts.a.p, mode()), r = a && b && net.itineraire(a, b, mode()); if (r) { etat.r = r; tracer(); return montrer(placer(r.points, 0), 0); }
        }
        montrer(q.d > 50 ? { x: p[0], y: p[1], cap: q.cap } : q, q.s);
      }, echec, { enableHighAccuracy: true, maximumAge: 1000 });
    }
  }
  function echec(e) { // une coupure du signal ne met pas fin au guidage ; seul un refus l'arrête
    if (e && e.code !== 1) { $('g-mode').textContent = 'Signal GPS perdu, reprise automatique…'; return; }
    arreter(); dire(REFUS);
  }
  function arreter() {
    if (etat.veille !== null) navigator.geolocation.clearWatch(etat.veille);
    if (etat.mode) { $('guide').hidden = true; $('trajet').hidden = false; delete document.body.dataset.guide; } etat.veille = etat.mode = null; moi.visible = false; redessiner();
  }
  $('t-apercu').onclick = () => demarrer('apercu'); $('t-gps').onclick = () => demarrer('gps'); $('g-stop').onclick = () => { arreter(); if (etat.r) cadrer(etat.r.points); };
  function ouvrir(oui) { $('trajet').hidden = !oui; document.body.toggleAttribute('data-trajet', oui); if (!oui) { arreter(); $('trajet').hidden = true; bouts.de = bouts.a = null; $('t-de').value = $('t-a').value = ''; etat.champ = 'de'; calculer(); } else if (!surMobile()) $('t-de').focus(); }
  $('ouvrir-trajet').onclick = () => ouvrir($('trajet').hidden); $('trajet').querySelector('.fermer').onclick = () => { ouvrir(false); $('ouvrir-trajet').focus(); };
  return { bouts, etat, ouvrir, arreter, fixer, get ouvert() { return !$('trajet').hidden; }, get guide() { return !!etat.mode; },
    toucher(p, nom) { fixer(etat.champ, p, nom ?? 'Point sur la carte'); },
    /** Avant chaque image : avance l'aperçu et place la caméra derrière la position. */
    avancer(dt) {
      if (!etat.mode || !etat.pos) return false;
      if (etat.mode === 'apercu' && etat.s < etat.r.longueur) { const s = Math.min(etat.r.longueur, etat.s + dt * THREE.MathUtils.clamp(etat.r.longueur / 90, mode() === PIED ? 6 : 16, 60)); montrer(placer(etat.r.points, s), s); }
      const q = etat.pos, z = alt(q.x, q.y); etat.cap = etat.cap === undefined ? q.cap : etat.cap + Math.atan2(Math.sin(q.cap - etat.cap), Math.cos(q.cap - etat.cap)) * Math.min(1, dt * 3);
      const c = etat.cap, but = V(q.x + Math.sin(c) * 35, z, -q.y - Math.cos(c) * 35), cam = V(q.x - Math.sin(c) * 75, z + 95, -q.y + Math.cos(c) * 75);
      controles.target.copy(but); camera.position.copy(cam); camera.lookAt(but); return true;
    },
    tailler(H) { const d = camera.position, k = (o, n) => o.scale.setScalar(Math.max(1.5, o.position.distanceTo(d) * n * camera.fov / 42)); k(eDe, .016); k(eA, .016); k(moi, .02); for (const m of mats) { m.resolution.set(innerWidth, H); } } };
}
