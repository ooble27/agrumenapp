import * as THREE from 'three';
import { ciel, construire, HEURES, U } from './monde.js';
import { decorer } from './decor.js';
import { animer } from './vie.js';
import { creerVelo } from './velo.js';
import { plan } from './carte.js';
import { pause, proche } from './outils.js';

const $ = (i) => document.getElementById(i), mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 700, calme = matchMedia('(prefers-reduced-motion:reduce)').matches;
const avance = (t, k) => { $('etape').textContent = t; $('barre').style.transform = `scaleX(${k})`; };

async function telecharger() {
  const r = await fetch('data/ville.json'); if (!r.ok) throw new Error('données introuvables (' + r.status + ')');
  const l = r.body.getReader(), m = []; let n = 0;
  for (;;) { const { done, value } = await l.read(); if (done) break; m.push(value); n += value.length; avance('Téléchargement du quartier, ' + (n / 1e6).toFixed(1).replace('.', ',') + ' Mo', Math.min(1, n / 1.6e6)); }
  return JSON.parse(await new Blob(m).text());
}

async function lancer() {
  const D = await telecharger();
  const rendu = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio, mobile ? 1.25 : 1.5); rendu.setPixelRatio(ratio);
  rendu.toneMapping = THREE.ACESFilmicToneMapping; rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.12, 5200);
  const air = ciel(scene, rendu); air.soleil.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  const W = await construire(scene, D, avance);
  avance('Plantation des arbres, ouverture des boutiques', 1); await pause();
  const deco = decorer(scene, D, W), vie = animer(scene, D, W, deco, mobile), velo = creerVelo(scene), P = plan(D), j = velo.e;
  const lum = Array.from({ length: mobile ? 3 : 6 }, () => { const l = new THREE.PointLight('#ffbf73', 0, 26, 1.7); scene.add(l); return l; });

  // --- Lieux de départ ---
  const chercher = (re) => { const l = D.lieux.find((x) => re.test(x[0])); return l && [l[1] / 10, l[2] / 10]; };
  const rueDe = (re) => { const l = D.aretes.filter((a) => a[5] && re.test(a[5])).sort((a, b) => b.l - a.l)[0]; return l && [l.p[l.p.length >> 1].x, l.p[l.p.length >> 1].y]; };
  const LIEUX = [['Place de l’Indépendance', chercher(/^Place de l.Ind/)], ['Marché Sandaga', chercher(/Sandaga/)], ['Cathédrale', chercher(/^Cathédrale/)], ['Gare de Dakar', chercher(/^Gare de Dakar/)], ['Assemblée nationale', chercher(/^Assemblée/)], ['Corniche Ouest', rueDe(/Corniche Ouest/)], ['Cap Manuel', rueDe(/Cap Manuel|Avenue Pasteur/)]].filter((l) => l[1]).map(([n, p]) => [n, ...p]);

  const roulable = (a) => a.auto || a[3] === 'service';
  function rueProche(x, y, max = 1e9, filtre = (a) => a.auto) {
    let m = null, dm = max;
    for (let R = 20; !m && R <= 1300; R *= 2.5) for (const s of W.rues.autour(x, y, R)) { const a = D.aretes[s[4]]; if (!filtre(a)) continue; const [px, py, d] = proche(s, x, y); if (d < dm) { dm = d; m = { a, i: s[4], x: px, y: py, s, d }; } if (R > max) break; }
    return m;
  }
  let mode = 'accueil', auto = null, regard = { a: 0, h: 0.2, repos: 9 }, recul = 4.6, sujet = false;
  function poser(x, y) {
    const q = rueProche(x, y); if (!q) return; const l = Math.hypot(q.s[2] - q.s[0], q.s[3] - q.s[1]) || 1, sens = q.a[4] || 1, dx = ((q.s[2] - q.s[0]) / l) * sens, dy = ((q.s[3] - q.s[1]) / l) * sens, o = q.a[6] * 0.28;
    velo.placer(q.x + dy * o, q.y - dx * o, Math.atan2(dx, -dy)); auto = null; $('b-auto').setAttribute('aria-pressed', false); regard = { a: 0, h: 0.2, repos: 9 }; vie.peupler(j); camPos.set(1e9, 0, 0); passage = 0;
  }
  const camPos = new THREE.Vector3(1e9, 0, 0), vise = new THREE.Vector3(), voulu = new THREE.Vector3();
  function partir(x, y) { mode = 'balade'; document.body.dataset.mode = 'balade'; fermer(); poser(x, y); $('scene').focus(); $('aide').classList.add('vu'); clearTimeout(partir.t); partir.t = setTimeout(() => $('aide').classList.remove('vu'), 9000); }

  // --- Heure ---
  const noms = { matin: 'Matin', midi: 'Midi', soir: 'Fin de journée', nuit: 'Nuit' }, ordre = Object.keys(HEURES); let heure = 'matin';
  const regler = (h) => { heure = h; air.regler(h); vie.nuit(HEURES[h].nuit); velo.phare.intensity = HEURES[h].nuit > 0.9 ? 70 : 0; $('b-heure').textContent = noms[h]; $('b-heure').setAttribute('aria-label', 'Heure : ' + noms[h] + ', changer'); };

  // --- Commandes ---
  const t = new Set(), pouce = { x: 0, y: 0, on: false };
  const action = { KeyC: () => { sujet = !sujet; }, KeyM: () => ($('carte').hidden ? ouvrirCarte() : fermer()), KeyB: sonner, KeyH: () => regler(ordre[(ordre.indexOf(heure) + 1) % 4]), KeyP: piloter, Space: velo.sauter, KeyR: () => poser(j.x, j.y), Escape: fermer };
  addEventListener('keydown', (e) => { if (e.target.matches('input') || e.ctrlKey || e.metaKey) { if (e.code === 'Escape') fermer(); return; } if (mode !== 'balade' && e.code !== 'Escape') return; if (/^(Arrow|Space)/.test(e.code)) { if (e.target.matches('button') && e.code === 'Space') return; e.preventDefault(); } if (!e.repeat) action[e.code]?.(); t.add(e.code); });
  addEventListener('keyup', (e) => t.delete(e.code)); addEventListener('blur', () => t.clear());
  const touche = (...k) => k.some((c) => t.has(c));
  function lire() {
    let av = touche('KeyW', 'ArrowUp') ? 1 : 0, fr = touche('KeyS', 'ArrowDown'), gd = (touche('KeyA', 'ArrowLeft') ? 1 : 0) - (touche('KeyD', 'ArrowRight') ? 1 : 0);
    if (pouce.on) { gd = -pouce.x; if (pouce.y < -0.15) av = Math.min(1, -pouce.y * 1.3); if (pouce.y > 0.35) fr = true; }
    if (auto && (av || fr || gd)) piloter();
    return auto ? suivre() : { av, fr, gd, vite: touche('ShiftLeft', 'ShiftRight') || (pouce.on && pouce.y < -0.92) };
  }
  // Promenade automatique : suit les rues en respectant les sens uniques.
  function piloter() {
    if (auto) auto = null; else { const q = rueProche(j.x, j.y, 1e9, (a) => a.auto && a[6] >= 4); if (q) { const a = q.a, dx = q.s[2] - q.s[0], dy = q.s[3] - q.s[1], sens = a[4] || (dx * Math.sin(j.a) - dy * Math.cos(j.a) >= 0 ? 1 : -1); let s = 0; for (let k = 1; k < a.p.length; k++) { const A = a.p[k - 1], B = a.p[k]; if (A.x === q.s[0] && A.y === q.s[1] && B.x === q.s[2] && B.y === q.s[3]) { s += Math.hypot(q.x - A.x, q.y - A.y); break; } s += A.distanceTo(B); } auto = { i: q.i, sens, s: sens > 0 ? s : a.l - s, bloc: 0 }; } }
    $('b-auto').setAttribute('aria-pressed', !!auto);
  }
  const c = {};
  function suivre() {
    const lire1 = (i, sens, s) => vie.point(i, sens, s, Math.min(D.aretes[i][6] * 0.25, 2.3), c);
    for (let n = 0; n < 40; n++) { // avance le repère tant qu'il est à moins de 5 m
      lire1(auto.i, auto.sens, auto.s); if (Math.hypot(c.x - j.x, c.y - j.y) > 4.2 + j.v * 0.35) break; auto.s += 0.6;
      if (auto.s >= D.aretes[auto.i].l) { const p = auto.suite ?? pas(auto); if (!p) { auto.sens *= -1; auto.s = 0; } else { auto.s = 0; [auto.i, auto.sens] = p; } auto.suite = null; }
    }
    let d = Math.atan2(c.x - j.x, -(c.y - j.y)) - j.a; d = Math.atan2(Math.sin(d), Math.cos(d)); let fr = Math.abs(d) > 0.7 && j.v > 3;
    for (const v of vie.autos) { const X = v.x - j.x, Y = v.y - j.y, f = X * Math.sin(j.a) - Y * Math.cos(j.a), l = Math.abs(X * Math.cos(j.a) + Y * Math.sin(j.a)); if (f > 0 && f < 5 + j.v && l < 1.6) fr = true; }
    auto.bloc = Math.abs(j.v) < 0.4 ? auto.bloc + 1 / 60 : 0; if (auto.bloc > 9) { const a = auto; poser(c.x, c.y); auto = a; auto.bloc = 0; $('b-auto').setAttribute('aria-pressed', true); }
    return { av: fr ? 0 : 0.8, fr, gd: Math.max(-1, Math.min(1, d * 2.4)), vite: false };
  }
  const pas = (e) => { const a = D.aretes[e.i], n = e.sens > 0 ? a[1] : a[0], l = vie.sorties.get(n).filter(([i, s]) => i !== e.i && vie.peutPrendre(i, s)); return l.length ? l[Math.floor(Math.random() * l.length)] : null; };

  let son = null;
  function sonner() { try { son ??= new AudioContext(); for (const d of [0, 0.16]) for (const [f, v] of [[2093, 0.16], [4310, 0.07], [6270, 0.03]]) { const o = son.createOscillator(), g = son.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v, son.currentTime + d); g.gain.exponentialRampToValueAtTime(1e-4, son.currentTime + d + 0.7); o.connect(g).connect(son.destination); o.start(son.currentTime + d); o.stop(son.currentTime + d + 0.75); } } catch { /* audio indisponible */ } }

  let glisse = null; const toile = $('scene');
  toile.addEventListener('pointerdown', (e) => { if (mode !== 'balade') return; glisse = [e.pointerId, e.clientX, e.clientY]; try { toile.setPointerCapture(e.pointerId); } catch { /* pointeur synthétique */ } });
  toile.addEventListener('pointermove', (e) => { if (!glisse || glisse[0] !== e.pointerId) return; regard.a -= (e.clientX - glisse[1]) * 0.0055; regard.h = Math.max(-0.12, Math.min(1.35, regard.h + (e.clientY - glisse[2]) * 0.004)); regard.repos = 0; glisse = [e.pointerId, e.clientX, e.clientY]; });
  for (const n of ['pointerup', 'pointercancel']) toile.addEventListener(n, () => { glisse = null; });
  toile.addEventListener('wheel', (e) => { e.preventDefault(); recul = Math.max(2.6, Math.min(60, recul * Math.exp(e.deltaY * 0.001))); }, { passive: false });
  const pad = $('pouce'), bouge = (e) => { const r = pad.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * 0.75), y = (e.clientY - r.top - R) / (R * 0.75); const l = Math.max(1, Math.hypot(x, y)); pouce.x = x / l; pouce.y = y / l; pad.firstElementChild.style.transform = `translate(${pouce.x * R * 0.55}px,${pouce.y * R * 0.55}px)`; };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); pouce.on = true; bouge(e); }); pad.addEventListener('pointermove', (e) => pouce.on && bouge(e));
  for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, () => { pouce.on = false; pouce.x = pouce.y = 0; pad.firstElementChild.style.transform = ''; });

  // --- Panneaux ---
  function fermer() { for (const p of ['carte', 'apropos']) $(p).hidden = true; }
  function ouvrirCarte() { fermer(); $('carte').hidden = false; const cv = $('plan'), b = $('cadre').getBoundingClientRect(), h = Math.min(b.height, b.width / P.rapport); cv.style.height = h + 'px'; cv.style.width = h * P.rapport + 'px'; P.grande(cv, mode === 'balade' ? j : null, LIEUX); }
  $('plan').onclick = (e) => partir(...P.versMonde($('plan'), e));
  $('b-carte').onclick = $('mini').onclick = $('a-carte').onclick = ouvrirCarte; $('b-heure').onclick = action.KeyH; $('b-vue').onclick = action.KeyC; $('b-auto').onclick = piloter; $('b-sonnette').onclick = sonner;
  $('b-apropos').onclick = $('a-apropos').onclick = () => { fermer(); $('apropos').hidden = false; }; document.querySelectorAll('.fermer').forEach((b) => { b.onclick = fermer; });
  for (const [n, x, y] of LIEUX) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => partir(x, y); $('lieux').append(b); }
  const noms2 = new Map(); for (const a of D.aretes) if (a[5] && a.auto) { const m = noms2.get(a[5]); if (!m || a.l > m.l) noms2.set(a[5], a); }
  const plat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase().trim();
  $('noms').append(...[...noms2.keys(), ...D.lieux.map((l) => l[0])].sort((a, b) => a.localeCompare(b, 'fr')).map((n) => { const o = document.createElement('option'); o.value = n; return o; }));
  $('recherche').onsubmit = (e) => {
    e.preventDefault(); const q = plat($('q').value); if (!q) return; const tous = [...[...noms2].map(([n, a]) => [n, a.p[a.p.length >> 1].x, a.p[a.p.length >> 1].y]), ...D.lieux.map(([n, x, y]) => [n, x / 10, y / 10])];
    const l = tous.find((x) => plat(x[0]) === q) ?? tous.find((x) => plat(x[0]).includes(q)); $('reponse').textContent = l ? '' : 'Aucune rue ni aucun lieu de ce nom dans les données.'; if (l) { $('q').blur(); partir(l[1], l[2]); }
  };
  $('partir').onclick = () => partir(LIEUX[0][1], LIEUX[0][2]);

  // --- Boucle ---
  const taille = () => { rendu.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 70 : 58; camera.updateProjectionMatrix(); if (!$('carte').hidden) ouvrirCarte(); }; addEventListener('resize', taille);
  const mini = $('mini'); let avant = 0, passage = 0, lent = 0, images = 0, cumul = 0, angle = 2.2;
  function cadrer(dt) {
    if (mode === 'accueil') {
      angle += calme ? 0 : dt * 0.028; const [, x, y] = LIEUX[0]; vise.set(x, 12, -y); camera.position.set(x + Math.sin(angle) * 330, 118, -y + Math.cos(angle) * 330); camera.lookAt(vise.x, 25, vise.z); air.suivre(vise, camera, 260); return;
    }
    regard.repos += dt; if (regard.repos > 2.2 && j.v > 1) { const k = 1 - Math.exp(-dt * 1.8); regard.a = Math.atan2(Math.sin(regard.a), Math.cos(regard.a)) * (1 - k); regard.h += (0.2 - regard.h) * k; }
    const y0 = velo.corps.position.y;
    if (sujet) { const a = j.a + regard.a; velo.tete.visible = false; camera.position.set(j.x + Math.sin(j.a) * 0.14, y0 + 1.72, -j.y + Math.cos(j.a) * 0.14); camera.up.set(0, 1, 0); camera.lookAt(camera.position.x + Math.sin(a), camera.position.y - (regard.h - 0.1) * 0.8, camera.position.z + Math.cos(a)); camera.rotateZ(j.pench * 0.35); camPos.set(1e9, 0, 0); }
    else {
      velo.tete.visible = true; const a = j.a + regard.a + Math.PI; let d = recul; const ch = Math.cos(regard.h), hy = 1.25 + Math.sin(regard.h) * recul;
      const X = Math.sin(a) * ch, Z = Math.cos(a) * ch; // recule sans traverser les murs
      if (y0 + hy < 40) for (let k = 0.6; k < d; k += 0.3) { const b = W.dans(j.x + X * k, j.y - Z * k); if (b && b[5] > 1.25 + (Math.sin(regard.h) * recul * k) / d) { d = Math.max(0.9, k - 0.45); break; } }
      voulu.set(j.x + X * d, y0 + 1.25 + Math.sin(regard.h) * d + 0.25, -j.y + Z * d);
      if (camPos.x > 1e8) camPos.copy(voulu); else camPos.lerp(voulu, 1 - Math.exp(-dt * (d < recul * 0.8 ? 16 : 9)));
      camera.position.copy(camPos); vise.set(j.x + Math.sin(j.a) * 1.2, y0 + 1.35, -j.y + Math.cos(j.a) * 1.2); camera.lookAt(vise);
    }
    vise.set(j.x + Math.sin(j.a) * 25, 0, -j.y + Math.cos(j.a) * 25); air.suivre(vise, camera, recul > 20 ? 200 : 95);
  }
  function tableau() {
    const q = rueProche(j.x, j.y, 28, roulable), n = q?.a[5] ?? (q ? 'Voie sans nom' : 'Hors des rues'); if ($('rue').textContent !== n) $('rue').textContent = n;
    $('vitesse').textContent = Math.round(Math.abs(j.v) * 3.6); P.mini(mini, j);
    if (U.nuit.value > 0.2) { const l = [...deco.lampes].map((p) => [Math.hypot(p[0] - j.x, p[1] - j.y), p]).sort((a, b) => a[0] - b[0]); lum.forEach((o, i) => { o.position.set(l[i][1][0], 7.2, -l[i][1][1]); }); }
    lum.forEach((o) => { o.intensity = U.nuit.value > 0.9 ? 95 : 0; });
  }
  function image(ms) {
    requestAnimationFrame(image); const brut = (ms - avant) / 1000; avant = ms; const dt = Math.min(brut, 0.05); if (dt <= 0) return; U.temps.value += dt;
    if (mode === 'balade' && $('carte').hidden && $('apropos').hidden) { velo.avancer(dt, lire(), W, deco, vie); vie.avancer(dt, j); } else if (mode === 'accueil') vie.avancer(dt, foyer);
    cadrer(dt); if ((passage -= dt) <= 0) { passage = 0.2; if (mode === 'balade') tableau(); deco.S.voir(camera.position, mode === 'accueil' ? 1.25 : 1); }
    rendu.render(scene, camera);
    // Allège la définition si l'appareil peine.
    if (brut < 0.5) { cumul += brut; if (++images === 50) { const m = cumul / 50; if (m > 0.03 && ratio > 0.7 && ++lent > 1) { ratio = Math.max(0.7, ratio * 0.85); rendu.setPixelRatio(ratio); taille(); lent = 0; } images = cumul = 0; } }
  }
  const foyer = { x: LIEUX[0][1], y: LIEUX[0][2] };
  velo.placer(foyer.x, foyer.y, 0); velo.avancer(0.001, { av: 0, fr: false, gd: 0 }, W, deco, vie); vie.peupler(foyer);
  regler('matin'); taille(); document.body.dataset.mode = 'accueil';
  requestAnimationFrame((x) => { avant = x; image(x + 16); });
  window.balade = { j, W, D, vie, deco, velo, rendu, scene, camera, regler, partir, piloter, etat: () => ({ mode, auto, ratio }), vue: (o) => { if ('recul' in o) recul = o.recul; if ('sujet' in o) sujet = o.sujet; Object.assign(regard, o.regard); } };
}

lancer().catch((e) => { console.error(e); $('etape').textContent = 'Impossible d’afficher la ville : ' + e.message + '. Essayez avec un navigateur récent et la 3D activée.'; });
