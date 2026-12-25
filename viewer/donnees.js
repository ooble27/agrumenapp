import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';

// Repère : 1 unité = 1 m, x vers l'est, y vers le haut, z vers le sud.
const $ = (id) => document.getElementById(id);
const petit = matchMedia('(max-width:640px)');
const attente = $('attente');

const HAUTEURS = [[6, '#f3ead8', 'moins de 6 m'], [12, '#ecd2a4', '6 à 12 m'], [25, '#e0a566', '12 à 25 m'],
  [45, '#c4693f', '25 à 45 m'], [Infinity, '#873a2c', 'plus de 45 m']];
const INCONNUE = '#8e9aa0';
const SOURCES = { osm: ['#2f7f86', 'OpenStreetMap (contributeurs)'], google: ['#e8b04a', 'Google Open Buildings'],
  microsoft: ['#8a78b5', 'Microsoft (détection)'], 'google+': ['#ef8f5b', 'Google, ajouté par contrôle 2.5D'] };
const NOM_SOURCE = { osm: 'OpenStreetMap', google: 'Google Open Buildings', microsoft: 'Microsoft', 'google+': 'Google, ajout contrôlé' };
const MANQUE = '#d9381e';
const VUES = { 'Vue d’ensemble': [250, 300, 5200, 0.8], 'Place de l’Indépendance': null, 'Assemblée nationale': [-200, 60, 800, 0.95],
  'Cap Manuel': [-250, -1500, 1300, 1.0] };

async function charger() {
  const r = await fetch('data/plateau.json');
  if (!r.ok) throw new Error('données introuvables (' + r.status + ')');
  const lecteur = r.body.getReader(), morceaux = [];
  let n = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    morceaux.push(value); n += value.length;
    attente.textContent = 'Chargement du quartier… ' + (n / 1e6).toFixed(1).replace('.', ',') + ' Mo';
  }
  return JSON.parse(await new Blob(morceaux).text());
}

const points = (a) => { const p = []; for (let i = 0; i < a.length; i += 2) p.push(new THREE.Vector2(a[i] / 10, a[i + 1] / 10)); return p; };

/** Accumulateur de triangles à normales plates. */
class Maillage {
  pos = []; nor = [];
  tri(a, b, c, n) { this.pos.push(...a, ...b, ...c); this.nor.push(...n, ...n, ...n); }
  plan(anneaux, y) {
    const contour = points(anneaux[0]), trous = anneaux.slice(1).map(points);
    if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
    trous.forEach((t) => { if (!THREE.ShapeUtils.isClockWise(t)) t.reverse(); });
    const tous = contour.concat(...trous);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, trous)) {
      this.tri(...[i, j, k].map((m) => [tous[m].x, y, -tous[m].y]), [0, 1, 0]);
    }
    return [contour, ...trous];
  }
  volume(anneaux, h) {
    for (const bord of this.plan(anneaux, h)) {
      bord.forEach((a, i) => {
        const b = bord[(i + 1) % bord.length], l = Math.hypot(b.x - a.x, b.y - a.y);
        if (!l) return;
        const n = [(b.y - a.y) / l, 0, (b.x - a.x) / l];
        this.tri([a.x, 0, -a.y], [b.x, 0, -b.y], [b.x, h, -b.y], n);
        this.tri([a.x, 0, -a.y], [b.x, h, -b.y], [a.x, h, -a.y], n);
      });
    }
  }
  ruban(ligne, largeur, y) {
    const p = points(ligne), r = largeur / 2, haut = [0, 1, 0];
    for (let i = 0; i < p.length; i++) {
      for (let k = 0; k < 8; k++) { // disque : raccord arrondi entre segments
        const u = k * Math.PI / 4, v = u + Math.PI / 4;
        this.tri([p[i].x, y, -p[i].y], [p[i].x + r * Math.cos(u), y, -p[i].y - r * Math.sin(u)],
          [p[i].x + r * Math.cos(v), y, -p[i].y - r * Math.sin(v)], haut);
      }
      if (!i) continue;
      const a = p[i - 1], b = p[i], l = Math.hypot(b.x - a.x, b.y - a.y);
      if (!l) continue;
      const nx = -(b.y - a.y) / l * r, ny = (b.x - a.x) / l * r;
      const A = [a.x + nx, y, -a.y - ny], B = [a.x - nx, y, -a.y + ny], C = [b.x - nx, y, -b.y + ny], D = [b.x + nx, y, -b.y - ny];
      this.tri(A, B, C, haut); this.tri(A, C, D, haut);
    }
  }
  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    return g;
  }
}

function demarrer(D) {
  const rendu = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true });
  rendu.setPixelRatio(Math.min(devicePixelRatio, 2));
  rendu.shadowMap.enabled = true;
  rendu.shadowMap.type = THREE.PCFSoftShadowMap;
  rendu.shadowMap.autoUpdate = false;
  rendu.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b9dbe0');
  scene.fog = new THREE.Fog('#b9dbe0', 5000, 13000);
  const camera = new THREE.PerspectiveCamera(42, 1, 5, 20000);
  const commandes = new MapControls(camera, rendu.domElement);
  Object.assign(commandes, { maxPolarAngle: 1.45, minDistance: 60, maxDistance: 7000, enableDamping: true, dampingFactor: 0.12 });

  scene.add(new THREE.HemisphereLight('#eaf6ff', '#cbb58d', 1.9));
  const soleil = new THREE.DirectionalLight('#fff1d6', 2.4);
  soleil.position.set(-1700, 2300, 1500);
  soleil.castShadow = true;
  soleil.shadow.mapSize.setScalar(petit.matches ? 2048 : 4096);
  Object.assign(soleil.shadow.camera, { left: -2900, right: 2900, top: 2900, bottom: -2900, near: 100, far: 7000 });
  soleil.shadow.normalBias = 1.5;
  scene.add(soleil, soleil.target);

  const mat = (color, plus) => new THREE.MeshLambertMaterial({ color, ...plus });
  const ajouter = (m, materiau, ombre) => {
    const o = new THREE.Mesh(m.geometrie(), materiau);
    o.receiveShadow = true; o.castShadow = !!ombre; scene.add(o); return o;
  };
  const aplat = (liste, y) => { const m = new Maillage(); liste.forEach((a) => m.plan(a, y)); return m; };

  const mer = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), mat('#4fa3b5'));
  mer.position.y = -3; scene.add(mer);
  ajouter(aplat(D.contexte, -1), mat('#cfc8b4'));
  ajouter(aplat(D.commune, 0), mat('#e9dfc6'));
  ajouter(aplat(D.verts, 0.2), mat('#a9bf86'));
  const manquants = ajouter(aplat(D.manquants, 0.35), mat(MANQUE));

  // Rues : du moins au plus important, chaque rang un peu plus haut.
  const rangs = [['service', 'track', 'footway', 'path', 'steps', 'pedestrian', 'unknown'], ['residential', 'unclassified'],
    ['tertiary', 'secondary'], ['primary', 'trunk', 'motorway']];
  const teintes = ['#c3bdaf', '#8b8f8f', '#747a7c', '#565e62'];
  const rues = new Map(); // nom -> lignes
  rangs.forEach((classes, i) => {
    const m = new Maillage();
    for (const [ligne, classe, nom, , ouvrage, largeur] of D.routes) {
      if (!classes.includes(classe)) continue;
      if (nom) (rues.get(nom) ?? rues.set(nom, []).get(nom)).push([ligne, i, largeur]);
      if (ouvrage !== 'tunnel') m.ruban(ligne, largeur, 0.5 + i * 0.15);
    }
    ajouter(m, mat(teintes[i]));
  });

  // Flèches de sens unique
  const fleches = new Maillage();
  for (const [ligne, , , sens, , largeur] of D.routes) {
    if (!sens) continue;
    const p = points(ligne); if (sens < 0) p.reverse();
    let reste = 20;
    for (let i = 1; i < p.length; i++) {
      const d = p[i].clone().sub(p[i - 1]), l = d.length(); if (!l) continue; d.divideScalar(l);
      let t = reste;
      for (; t < l; t += 55) {
        const c = p[i - 1].clone().addScaledVector(d, t), e = Math.max(largeur * 0.32, 1.6);
        fleches.tri([c.x + d.x * 5, 1.2, -c.y - d.y * 5], [c.x - d.y * e, 1.2, -c.y - d.x * e], [c.x + d.y * e, 1.2, -c.y + d.x * e], [0, 1, 0]);
      }
      reste = t - l;
    }
  }
  const sens = ajouter(fleches, new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }));
  sens.visible = false;

  // Bâtiments : un seul maillage ; debut[i] = premier triangle du bâtiment i.
  const vol = new Maillage(), debut = [];
  for (const [anneaux, h] of D.batiments) { debut.push(vol.pos.length / 9); vol.volume(anneaux, h === null ? 1 : h / 10); }
  debut.push(vol.pos.length / 9);
  const batiments = ajouter(vol, new THREE.MeshLambertMaterial({ vertexColors: true }), true);
  const teinte = new Float32Array(vol.pos.length);
  batiments.geometry.setAttribute('color', new THREE.BufferAttribute(teinte, 3));
  const classeH = (h) => HAUTEURS.find((c) => h / 10 < c[0]);
  let mode = 'hauteur', choisi = -1;
  const peindre = (i) => {
    const [, h, source] = D.batiments[i];
    const c = new THREE.Color(i === choisi ? '#17303a' : mode === 'source' ? SOURCES[source][0] : h === null ? INCONNUE : classeH(h)[1]);
    for (let k = debut[i] * 9; k < debut[i + 1] * 9; k += 3) { teinte[k] = c.r; teinte[k + 1] = c.g; teinte[k + 2] = c.b; }
  };
  const legende = () => {
    const lignes = mode === 'source' ? Object.values(SOURCES) : [...HAUTEURS.map((c) => c.slice(1)), [INCONNUE, 'hauteur inconnue (posé à plat)']];
    $('legende').replaceChildren(...[...lignes, [MANQUE, 'bâti détecté, empreinte manquante']].map(([c, t]) => {
      const li = document.createElement('li'), i = document.createElement('i'); i.style.background = c; li.append(i, t); return li;
    }));
  };
  const toutPeindre = () => { D.batiments.forEach((_, i) => peindre(i)); batiments.geometry.attributes.color.needsUpdate = true; legende(); dessiner(); };

  // --- Étiquettes ---
  const milieu = (a) => { const m = a.length >> 2; return [a[m * 2] / 10, a[m * 2 + 1] / 10]; };
  const longueur = (a) => { let l = 0; for (let i = 2; i < a.length; i += 2) l += Math.hypot(a[i] - a[i - 2], a[i + 1] - a[i - 1]); return l / 10; };
  const lieux = [];
  for (const [nom, lignes] of rues) {
    const [l, rang] = lignes.reduce((a, b) => (longueur(b[0]) > longueur(a[0]) ? b : a));
    const total = lignes.reduce((s, x) => s + longueur(x[0]), 0), [x, y] = milieu(l);
    lieux.push({ nom, rue: true, p: new THREE.Vector3(x, 2, -y), poids: rang * 1000 + total, portee: 900 + rang * 1700, longueur: total });
  }
  D.batiments.forEach(([a, h, , nom], i) => {
    if (!nom) return;
    const p = points(a[0]), c = p.reduce((s, q) => s.add(q), new THREE.Vector2()).divideScalar(p.length);
    lieux.push({ nom, i, p: new THREE.Vector3(c.x, (h ?? 10) / 10 + 4, -c.y), poids: 1500 + (h ?? 0), portee: 1100 });
  });
  for (const [nom, x, y] of D.places) lieux.push({ nom, p: new THREE.Vector3(x / 10, 3, -y / 10), poids: 2500, portee: 3000 });
  lieux.sort((a, b) => b.poids - a.poids);
  const etiquettes = Array.from({ length: petit.matches ? 14 : 34 }, () => { const s = document.createElement('span'); s.hidden = true; $('etiquettes').append(s); return s; });
  const v = new THREE.Vector3();
  function etiqueter() {
    let n = 0;
    if ($('k-noms').checked) {
      const L = innerWidth, H = innerHeight, pris = [];
      const cadre = $('panneau').getBoundingClientRect(); pris.push([cadre.left, cadre.top, cadre.right, cadre.bottom]);
      for (const e of lieux) {
        if (n === etiquettes.length) break;
        if (camera.position.distanceTo(e.p) > e.portee * (petit.matches ? 1.7 : 1)) continue;
        v.copy(e.p).project(camera);
        if (v.z > 1 || Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.96) continue;
        const x = (v.x + 1) * L / 2, y = (1 - v.y) * H / 2, w = e.nom.length * 3.7 + 6;
        const b = [x - w, y - 11, x + w, y + 11];
        if (pris.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
        pris.push(b);
        const s = etiquettes[n++];
        s.textContent = e.nom; s.className = e.rue ? '' : 'lieu'; s.hidden = false;
        s.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
      }
    }
    for (; n < etiquettes.length; n++) etiquettes[n].hidden = true;
  }

  // --- Rendu à la demande ---
  let prevu = false, vol3d = null;
  function dessiner() { if (!prevu) { prevu = true; requestAnimationFrame(image); } }
  function image(t) {
    prevu = false;
    if (vol3d) {
      vol3d.t0 ??= t;
      const k = Math.min((t - vol3d.t0) / vol3d.duree, 1), e = k * k * (3 - 2 * k);
      commandes.target.lerpVectors(vol3d.c0, vol3d.c1, e);
      camera.position.lerpVectors(vol3d.p0, vol3d.p1, e);
      if (k === 1) vol3d = null;
    }
    const bouge = commandes.update();
    const d = camera.position.distanceTo(commandes.target);
    camera.near = Math.max(1, d * 0.02); camera.updateProjectionMatrix();
    rendu.render(scene, camera);
    etiqueter();
    if (vol3d || bouge) dessiner();
  }
  commandes.addEventListener('change', dessiner);
  commandes.addEventListener('start', () => { vol3d = null; });

  function aller(x, nord, dist, pente = 0.9, immediat) {
    const c1 = new THREE.Vector3(x, 0, -nord);
    if (petit.matches) dist *= 1.35;
    const p1 = c1.clone().add(new THREE.Vector3(0, Math.cos(pente) * dist, Math.sin(pente) * dist));
    const duree = immediat || matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 1100;
    vol3d = { c0: commandes.target.clone(), p0: camera.position.clone(), c1, p1, duree };
    dessiner();
  }

  // --- Commandes ---
  const place = lieux.find((l) => /place de l.ind[ée]pendance/i.test(l.nom));
  if (place) VUES['Place de l’Indépendance'] = [place.p.x, -place.p.z, 750, 0.9]; else delete VUES['Place de l’Indépendance'];
  for (const [nom, vue] of Object.entries(VUES)) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = nom; b.onclick = () => aller(...vue); $('vues').append(b);
  }
  let trace = null;
  const surligner = (nom) => {
    if (trace) { scene.remove(trace); trace.geometry.dispose(); trace = null; }
    if (!nom) return;
    const m = new Maillage(); rues.get(nom).forEach(([l, , w]) => m.ruban(l, w + 2, 1.1));
    trace = ajouter(m, new THREE.MeshBasicMaterial({ color: '#ffd400' }));
  };
  const plat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase().trim();
  $('noms').append(...[...new Set(lieux.map((l) => l.nom))].sort((a, b) => a.localeCompare(b, 'fr')).map((n) => { const o = document.createElement('option'); o.value = n; return o; }));
  $('recherche').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = plat($('q').value); if (!q) return;
    const l = lieux.find((x) => plat(x.nom) === q) ?? lieux.find((x) => plat(x.nom).includes(q));
    $('reponse').textContent = l ? l.nom + (l.rue ? ' : ' + Math.round(l.longueur) + ' m de voie dans la commune' : '') : 'Aucun nom correspondant dans les données du quartier.';
    if (!l) return;
    $('q').blur();
    surligner(l.rue ? l.nom : null);
    choisir(l.i ?? -1);
    aller(l.p.x, -l.p.z, l.rue ? Math.min(Math.max(l.longueur * 1.1, 450), 1800) : 420);
  });
  document.querySelectorAll('[name=c]').forEach((r) => { r.onchange = () => { mode = r.value; toutPeindre(); }; });
  $('k-noms').onchange = dessiner;
  $('k-sens').onchange = (e) => { sens.visible = e.target.checked; dessiner(); };
  $('k-manquants').onchange = (e) => { manquants.visible = e.target.checked; dessiner(); };
  const replier = (ferme) => { $('contenu').hidden = ferme; $('replier').textContent = ferme ? 'Options' : 'Réduire'; $('replier').setAttribute('aria-expanded', !ferme); dessiner(); };
  $('replier').onclick = () => replier(!$('contenu').hidden);
  replier(petit.matches);

  // --- Fiche d'un bâtiment ---
  function choisir(i) {
    const avant = choisi; choisi = i;
    for (const k of [avant, i]) if (k >= 0) peindre(k);
    batiments.geometry.attributes.color.needsUpdate = true;
    $('fiche').hidden = i < 0; dessiner();
    if (i < 0) return;
    const [a, h, source, nom, etages] = D.batiments[i];
    const aire = a.reduce((s, r, k) => s + (k ? -1 : 1) * Math.abs(THREE.ShapeUtils.area(points(r))), 0);
    $('fiche').querySelector('h2').textContent = nom ?? 'Bâtiment sans nom';
    const donnees = [['Hauteur estimée', h === null ? 'inconnue' : (h / 10).toFixed(1).replace('.', ',') + ' m'],
      ['Étages (OSM)', etages ?? 'non renseigné'], ['Emprise au sol', Math.round(aire) + ' m²'], ['Source du contour', NOM_SOURCE[source]]];
    $('fiche').querySelector('dl').replaceChildren(...donnees.flatMap(([t, d]) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = t; y.textContent = d; return [x, y]; }));
  }
  $('fermer').onclick = () => choisir(-1);
  let appui = null;
  const toile = rendu.domElement, viseur = new THREE.Raycaster();
  toile.addEventListener('pointerdown', (e) => { appui = [e.clientX, e.clientY]; });
  toile.addEventListener('pointerup', (e) => {
    if (!appui || Math.hypot(e.clientX - appui[0], e.clientY - appui[1]) > 6) return;
    viseur.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
    const t = viseur.intersectObject(batiments)[0];
    if (!t) return choisir(-1);
    let a = 0, b = debut.length - 1; // dernier début <= triangle touché
    while (b - a > 1) { const m = (a + b) >> 1; if (debut[m] <= t.faceIndex) a = m; else b = m; }
    choisir(a);
  });

  const R = D.rapport, fr = (n) => n.toLocaleString('fr-FR');
  const chiffres = [['Rues', fr(R.routes.km_rues) + ' km'], ['Rues avec un nom', fr(R.routes.rues_nommees_pct) + ' %'],
    ['Bâtiments', fr(R.batiments.total)], ['Hauteur connue', fr(R.hauteurs.connues_pct) + ' %'],
    ['Bâti sans empreinte', fr(R.batiments.sans_empreinte_ha) + ' ha'], ['Vitesses limites connues', fr(R.routes.rues_vitesse_connue_pct) + ' %']];
  $('chiffres').append(...chiffres.flatMap(([t, d]) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = t; y.textContent = d; return [x, y]; }));

  const taille = () => { rendu.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight;
    // Recentre la scène dans l'espace laissé libre par le panneau.
    camera.setViewOffset(innerWidth, innerHeight, petit.matches ? 0 : -166, petit.matches ? 70 : 0, innerWidth, innerHeight);
    camera.updateProjectionMatrix(); dessiner(); };
  addEventListener('resize', taille); taille();
  toutPeindre();
  camera.position.set(150, 3000, 3000);
  aller(...VUES['Vue d’ensemble'], true);
  attente.hidden = true;
}

try { demarrer(await charger()); } catch (e) {
  console.error(e);
  attente.hidden = false;
  attente.textContent = 'Impossible d’afficher la carte : ' + e.message;
}
