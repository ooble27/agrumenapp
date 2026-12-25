// Bâtiments publics modelés un par un d'après des photographies sous licence libre (créditées dans chaque modèle).
// Emprise, position et orientation viennent des données ; les hauteurs, des mesures satellite et des proportions des photos.
import * as THREE from 'three';
import { Piece, fabriquer, baie, rang, grille } from './atelier.js';

const arc = (x, y, l, h, o = {}) => ({ x, y, l, h, arc: true, ...o });
const fen = (x, y, l, h, o = {}) => ({ x, y, l, h, ...o });

/** Drapeau du Sénégal sur son mât. */
function drapeau(p, x, y, z, h = 6, e = 1) {
  p.cyl(x, y, z, .05 * e, h, 'lisse', '#d8d8d4', .03 * e, 8);
  ['#0b7a3b', '#f2d21f', '#c8202f'].forEach((c, i) => p.boite(x + (.45 + i * .8) * e, y + h - 1.7 * e, z, .8 * e, 1.6 * e, .03, 'lisse', c));
  p.boite(x + 1.25 * e, y + h - 1.05 * e, z, .3 * e, .3 * e, .06, 'lisse', '#0b7a3b');
}
/** Arc fait de claveaux clairs séparés par des joints colorés. */
function claveaux(p, x, y, z, r1, r2, n, c, joint, a0 = 0) {
  for (let i = 0; i < n; i++) {
    const a = a0 + (Math.PI - 2 * a0) * i / n, b = a0 + (Math.PI - 2 * a0) * (i + 1) / n, k = .1 * (b - a), q = (r, t) => [x + Math.cos(t) * r, y + Math.sin(t) * r];
    p.decoupe([q(r1 + .06, a + k), q(r2 - .06, a + k), q(r2 - .06, (a + b) / 2), q(r2 - .06, b - k), q(r1 + .06, b - k), q(r1 + .06, (a + b) / 2)], z + .07, .1, 'pierre', c);
  }
  const s = new THREE.Shape(); s.absarc(x, y, r2, a0, Math.PI - a0, false); s.absarc(x, y, r1, Math.PI - a0, a0, true); p.decoupe(s, z, .12, 'lisse', joint);
}

// ---------------------------------------------------------------- gare
function gare(p) {
  const blanc = '#efece2', creme = '#cfc0a2', rouge = '#7a3b33', ocre = '#b3925a', tuile = '#b98670', bleu = '#5e9aa0', socle = '#5b4039', bois = '#efeee6';
  const pilier = (x, z, y0, y1, l, e = .5) => { p.boite(x, y0, z, l, y1 - y0, e, 'lisse', rouge); const n = Math.round((y1 - y0) / .62), h = (y1 - y0) / n; for (let i = 0; i < n; i++) p.boite(x, y0 + i * h + .05, z + .05, l - .16, h - .1, e, 'pierre', creme); };
  const vagues = (k, L, H) => { k.fillStyle = '#17302f'; k.fillRect(0, 0, L, H); k.fillStyle = '#7dbcc0'; k.fillRect(0, H * .1, L, H * .8); k.strokeStyle = '#eadfae'; k.lineWidth = H * .09; for (let i = 0; i < L / H * 1.6; i++) { k.beginPath(); k.arc(i * H * .65 + H * .2, H * .56, H * .22, Math.PI, 5.6); k.stroke(); } };
  const rinceaux = (k, L, H) => { k.fillStyle = '#a97a2a'; k.fillRect(0, 0, L, H); k.strokeStyle = '#e0c98d'; k.lineWidth = L * .008; for (let i = 0; i < 26; i++) for (let j = 0; j < 8; j++) { const x = (i + .5 + j % 2 * .5) * L / 26, y = (j + .5) * H / 8, r = L / 90; k.beginPath(); k.arc(x, y, r, i, i + 4.6); k.arc(x + r * .7, y - r * .5, r * .45, i + 1, i + 5); k.stroke(); } };
  const zf = 13.6;
  // Halle : trois grandes arcades
  const xs = [-8.05, 0, 8.05];
  p.mur(-12.1, 12.1, 0, 6.7, zf, .6, 'lisse', ocre, xs.map((x) => arc(x, 0, 6.3, 6.15, { vide: true })));
  p.panneau(0, 3, zf + .02, 24.2, 3.7, 40, (k, L, H) => { rinceaux(k, L, H); k.globalCompositeOperation = 'destination-out'; for (const x of xs) { k.beginPath(); k.arc((x + 12.1) / 24.2 * L, H, 3.95 / 24.2 * L, 0, 7); k.fill(); } });
  for (const x of xs) {
    claveaux(p, x, 3, zf + .12, 3.15, 3.85, 27, creme, rouge);
    for (const s of [-1, 1]) pilier(x + s * 3.5, zf - .02, 0, 3, .7, .4);
    // Tympan de persiennes blanches, imposte et marquise sombre
    const t = new THREE.Shape(); t.moveTo(-3.15, 0); t.lineTo(3.15, 0); t.absarc(0, 0, 3.15, 0, Math.PI, false);
    p.dans(x, 3, 0, 0, () => { p.decoupe(t, zf - .25, .08, 'lisse', bois); for (let i = -3; i <= 3; i++) p.boite(i * .9, 0, zf - .2, .09, Math.sqrt(Math.max(.1, 9.9 - i * i * .81)) - .05, .08, 'lisse', rouge); for (const y of [0, 1.5]) p.boite(0, y, zf - .2, 2 * Math.sqrt(9.9 - y * y), .1, .08, 'lisse', rouge);
      for (let i = 0; i < 18; i++) { const y = .1 + i * .165; p.boite(0, y, zf - .23, 2 * Math.sqrt(9.7 - y * y), .035, .06, 'lisse', '#b9b8b0'); } });
    p.dans(x, 2.75, zf + .7, 0, () => p.boite(0, 0, 0, 5.8, .22, 1.9, 'lisse', '#2f2826'));
  }
  p.boite(0, 0, 4, 24, 6, .3, 'enduit', '#d9d2c2'); // fond de la halle
  for (const x of [-12.05, -4.02, 4.02, 12.05]) { p.boite(x, 0, zf + .1, 1.35, 1.3, .7, 'pierre', socle); pilier(x, zf + .12, 1.3, 6.5, 1.15, .6); p.boite(x, 6.5, zf + .15, 1.5, .25, .8, 'lisse', blanc); }
  // Frise de céramique et bandeau blanc
  const frise = (x0, x1, z) => { p.boite((x0 + x1) / 2, 6.7, z - .25, x1 - x0, .95, .6, 'lisse', '#17302f'); p.panneau((x0 + x1) / 2, 6.8, z + .06, x1 - x0, .72, 50, vagues); p.boite((x0 + x1) / 2, 7.65, z - .15, x1 - x0 + .1, .22, .95, 'lisse', blanc); p.boite((x0 + x1) / 2, 7.87, z - .2, x1 - x0, .75, .7, 'enduit', blanc); };
  frise(-12.1, 12.1, zf);
  for (const x of [-12.05, -4.02, 4.02, 12.05]) { p.boite(x, 6.7, zf + .12, 1.5, .95, .3, 'lisse', blanc); for (const s of [-.35, .35]) p.boite(x + s, 6.82, zf + .16, .5, .7, .3, 'lisse', '#1f4a3c'); p.boite(x, 7.6, zf + .1, 1.7, 1.35, .9, 'enduit', blanc); }
  p.texte('GARE DE DAKAR', 0, 6.82, zf + .1, 3.3, .68, '#2a2118', '#d8b431'); p.texte('LES CHEMINS DE FER DU SENEGAL', 0, 7.98, zf + .19, 6.4, .52, '#2b2422');
  p.texte('DÉPART', -8.05, 6.82, zf + .1, 2, .62, '#2a2118', '#d8b431'); p.texte('ARRIVÉE', 8.05, 6.82, zf + .1, 2, .62, '#2a2118', '#d8b431');
  // Horloge
  p.boite(0, 8.6, zf - .3, 4.1, 3, .9, 'enduit', blanc); p.boite(0, 11.6, zf - .3, 4.7, .3, 1.2, 'lisse', blanc); p.boite(0, 11.9, zf - .3, 4.1, .35, .9, 'lisse', blanc); for (const s of [-1.75, 1.75]) { p.boite(s, 11.9, zf - .3, .8, .6, 1, 'lisse', blanc); p.dans(s * .93, 0, .12, 0, () => pilier(0, zf + .02, 8.75, 11.55, .5, .1)); p.decoupe([[s, 8.6], [s + Math.sign(s) * 1.4, 8.6], [s + Math.sign(s) * 1.2, 9.1], [s + Math.sign(s) * .75, 9.5], [s + Math.sign(s) * .6, 10.2], [s, 10.3]], zf, .6, 'lisse', blanc); }
  p.panneau(0, 8.75, zf + .18, 2.75, 2.8, 170, (k, L, H) => { k.fillStyle = '#1d3a33'; k.fillRect(0, 0, L, H); k.fillStyle = '#b98f3a'; for (const [a, b] of [[.1, .1], [.9, .1], [.1, .9], [.9, .9]]) { k.beginPath(); k.arc(a * L, b * H, L * .055, 0, 7); k.fill(); } const c = L / 2, m = H / 2, r = L * .46; const o = (q, f) => { k.fillStyle = f; k.beginPath(); k.arc(c, m, q * r, 0, 7); k.fill(); }; o(1, '#f4f2ea'); o(.86, '#5b1a1a'); o(.84, '#efece0'); o(.52, '#5b1a1a'); o(.47, '#8a867a');
    k.fillStyle = '#7a1c1c'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = `700 ${r * .23}px Arial`; for (let i = 1; i <= 12; i++) { const a = i / 6 * Math.PI; k.fillText(i, c + Math.sin(a) * r * .68, m - Math.cos(a) * r * .68); } k.strokeStyle = '#1b1b1b'; k.lineCap = 'round'; for (const [a, l, w] of [[1.7, .42, .07], [5.9, .66, .045]]) { k.lineWidth = w * r; k.beginPath(); k.moveTo(c, m); k.lineTo(c + Math.sin(a) * l * r, m - Math.cos(a) * l * r); k.stroke(); } });
  // Toits de tuile
  p.dans(0, 8.3, 7.2, 0, () => p.croupe(0, 0, 0, 24.2, 13, 2.3, 24.2, 'pave', tuile)); p.croupe(0, 9.6, 8.6, 9, 8.4, 2.2, 5, 'pave', tuile); p.boite(0, 8.6, 8.6, 8.2, 1.1, 7.6, 'enduit', '#d8d0bd');
  // Pavillons
  p.miroir(() => {
    const x0 = 12.1, x1 = 24.2, c = 18.15, prof = 27.3, mz = -.05;
    p.bloc(c, mz, 12.1, prof, 0, 6.7, .35, 'enduit', '#efebdf', { avant: () => [fen(-4.3, 1.2, 1.4, 1.5), fen(-4.3, 4, 1.4, 1.6), fen(0, 1.2, 3.2, 1.6), fen(0, 4, 3.2, 1.6), fen(4.3, 1.2, 1.4, 1.5), fen(4.3, 4, 1.4, 1.6)], cote: (L) => rang(7, -L / 2, L / 2).flatMap((x) => [arc(x, 1, 1.5, 2.7), fen(x, 4.3, 1.3, 1.5)]) }, { cadre: bois, verre: '#d9d8cf', ny: 3 });
    p.boite(c, 0, mz, 12.3, 1.2, prof + .2, 'pierre', socle);
    for (const x of [x0 + .5, c - 2.6, c + 2.6, x1 - .4]) { pilier(x, zf + .02, 1.2, 6.5, .95, .4); pilier(x, zf + .02, 8.5, 12, .8, .4); pilier(x, -13.8, 1.2, 6.5, .9, .4); }
    p.dans(c, 0, mz, 90, () => { for (const x of rang(8, -prof / 2, prof / 2)) { pilier(x + 1.6, 6.05, 1.2, 6.5, .7, .3); pilier(x + 1.6, 5.95, 8.5, 11.4, .5, .3); } });
    p.boite(c, 6.7, mz, 12.3, .95, prof + .2, 'lisse', '#17302f'); p.panneau(c, 6.8, zf + .12, 12.2, .72, 50, vagues); p.dans(c, 0, mz, 90, () => p.panneau(0, 6.8, 6.2, prof, .72, 40, vagues));
    p.boite(c, 7.65, mz, 12.8, .24, prof + .7, 'lisse', blanc); p.boite(c, 7.89, mz, 12.2, .6, prof + .1, 'enduit', blanc);
    // Loggia : grande baie cintrée entre deux petites
    p.dans(c, 0, 0, 0, () => { p.mur(-6.05, 6.05, 8.5, 12, zf, .4, 'enduit', blanc, [arc(0, 0, 4, 3.35, { vide: true }), arc(-4.3, 0, 1.9, 2.9, { vide: true }), arc(4.3, 0, 1.9, 2.9, { vide: true })]);
      const ajour = (r) => (k, L, H) => { k.strokeStyle = '#f4f2ea'; k.lineWidth = L * .022; const o = (q) => { k.beginPath(); k.arc(L / 2, H, L * .5 * q, 0, 7); k.stroke(); }; [.97, .8, .62, .4].forEach(o); for (let i = 0; i <= r; i++) { const a = Math.PI * i / r; k.beginPath(); k.moveTo(L / 2 + Math.cos(a) * L * .2, H - Math.sin(a) * L * .2); k.lineTo(L / 2 + Math.cos(a) * L * .49, H - Math.sin(a) * L * .49); k.stroke(); } k.fillStyle = '#f4f2ea'; k.fillRect(0, H * .95, L, H * .05); };
      p.panneau(0, 9.85, zf - .2, 4, 2, 70, ajour(14)); for (const s of [-4.3, 4.3]) p.panneau(s, 10.45, zf - .2, 1.9, .95, 90, ajour(10));
      for (let i = -14; i <= 14; i++) p.boite(i * .4, 8.5, zf - .1, .05, .95, .05, 'lisse', '#3a3733'); p.boite(0, 9.45, zf - .1, 11.6, .07, .09, 'lisse', '#3a3733');
      p.boite(0, 8.5, 10.8, 11.6, 3.4, .2, 'enduit', '#b9ad97');
      p.boite(0, 12, zf - .25, 12.6, .3, 1.1, 'lisse', blanc); p.boite(0, 12.3, zf - .25, 12, .4, .7, 'enduit', blanc); p.boite(0, 12.3, zf - .25, 5.6, 1.15, .85, 'enduit', blanc); p.panneau(0, 12.5, zf + .2, 4.2, .6, 60, vagues); p.boite(0, 13.45, zf - .25, 6.1, .28, 1.15, 'lisse', blanc); for (const s of [-1, 1]) { p.boite(s * 2.6, 13.7, zf - .25, .75, .45, .9, 'lisse', blanc); p.boite(s * 5.7, 12.3, zf - .25, .75, .85, .9, 'lisse', blanc); } });
    p.dans(c, 0, mz - 1.2, 90, () => { for (const s of [1, -1]) p.dans(0, 0, 0, s > 0 ? 0 : 180, () => p.mur(-prof / 2 + 1.2, prof / 2 - 1.2, 8.5, 11.6, 5.9, .3, 'enduit', '#e3dac6', rang(8, -12.4, 12.4).map((x) => fen(x, .6, 1.6, 2.1)), { cadre: '#6d4b36', verre: '#4a4640' }));
      p.dans(0, 11.6, 0, 0, () => p.croupe(0, 0, 0, prof - 1.8, 12.9, 2.2, prof - 9, 'pave', tuile)); });
  });
}

// ---------------------------------------------------------------- palais de la République
function palais(p) {
  const b = '#eeebe8', o = '#e2dedb', v = { cadre: '#f2f0ec', verre: '#2c4a48' }, X = [6.7, 11.7, 16.7, 22.1];
  const cote = (L) => rang(4, -L / 2 + 1, L / 2 - 1).flatMap((x) => [fen(x, 2.8, 1.8, 3.9), fen(x, 9, 1.7, 2)]);
  p.boite(0, 0, -1.4, 59, 1.7, 21.8, 'enduit', b);
  p.bloc(0, -1.4, 58, 21, 1.7, 12.4, .5, 'enduit', b, { avant: () => X.flatMap((x) => [x, -x]).flatMap((x) => [fen(x, 1.1, 1.8, 4), fen(x, 7.2, 1.7, 2)]), cote }, v);
  // Pilastres cannelés entre les travées
  const pil = (x, z) => { p.boite(x, 1.7, z, 1.15, 10.7, .3, 'enduit', b); p.boite(x, 1.7, z + .08, .7, 10.7, .3, 'enduit', o); };
  for (const x of [9.2, 14.2, 19.4, 24.6]) for (const s of [-1, 1]) { pil(x * s, 9.15); pil(x * s, -11.95); }
  for (const x of X) for (const s of [-1, 1]) { p.boite(x * s, 7.4, 9.1, 1.9, 1.2, .08, 'lisse', o); }
  for (const t of [90, -90]) p.dans(0, 0, -1.4, t, () => { for (const x of [-5, 0, 5]) pil(x, 29.05); });
  const corniche = (l, z, prof, y) => { p.boite(0, y, z, l + .5, .35, prof + .5, 'lisse', o); for (let i = 0, n = Math.round(l / .7); i < n; i++) p.boite(-l / 2 + (i + .5) * l / n, y + .35, z + prof / 2 + .35, .28, .22, .5, 'lisse', b); p.boite(0, y + .57, z, l + 1.9, .35, prof + 1.9, 'lisse', b); };
  corniche(58, -1.4, 21, 12.4); p.boite(0, 13.3, -1.4, 58, .9, 21, 'enduit', b);
  // Étage en retrait, pavillons d'angle et toit vert
  p.bloc(0, -2.4, 52.4, 16, 14, 17.4, .3, 'enduit', b, { avant: () => [2.2, 4, 7.4, 9, 13, 15.6, 21.4, 23, 24.6].flatMap((x) => [x, -x]).concat(0).map((x) => fen(x, .8, 1.05, 1.7)), cote: (L) => rang(5, -L / 2, L / 2).map((x) => fen(x, .8, 1.05, 1.7)) }, v);
  p.boite(0, 17.4, -2.4, 53.4, .3, 17, 'lisse', b); p.miroir(() => { p.bloc(23.1, -1.9, 7.2, 17.6, 14, 17.5, .3, 'enduit', b, { avant: () => [-2, 0, 2].map((x) => fen(x, .8, 1.1, 1.7)), cote: (L) => rang(5, -L / 2, L / 2).map((x) => fen(x, .8, 1.05, 1.7)) }, v); p.boite(23.1, 17.5, -1.9, 8, .3, 18.4, 'lisse', b); });
  p.croupe(0, 17.7, -2.4, 51.5, 15.6, 2.1, 38, 'pave', '#6d8c78');
  // Portique d'entrée
  const zp = 14.9;
  p.miroir(() => { p.boite(3.15, 0, 11.6, 2.1, 13.6, 6.6, 'enduit', b); p.boite(3.15, 1.7, zp + .05, 1.4, 11.9, .15, 'enduit', o); p.boite(1.55, 1.7, 9.8, .9, 11.9, 1, 'enduit', b); p.boite(3.9, .1, 17.2, 1.5, 1.9, 3.6, 'enduit', b); p.boite(3.9, 2, 17.6, .75, .35, 1.8, 'pierre', '#5a3a2c'); p.sphere(3.9, 2.9, 17.4, .5, 'pierre', '#5a3a2c', 1.1); p.boite(3.9, 2.3, 17.9, .5, 1, .5, 'pierre', '#5a3a2c'); });
  p.boite(0, 12, 11.6, 4.4, 1.6, 6.6, 'enduit', b); p.dans(0, 0, 0, 0, () => corniche(8.4, 11.6, 6.6, 13.5)); p.boite(0, 14.4, 11.6, 8.4, 1, 6.6, 'enduit', b);
  p.mur(-2.1, 2.1, 1.7, 12, 9.2, .4, 'enduit', '#d9d4d1', [arc(0, 0, 2.2, 5.2, { cadre: '#2a2320', verre: '#1f1b19', ny: 3 }), fen(0, 7.4, 1.6, 1.8)], v);
  p.marches(0, 14.8, 5.6, 11, 'pierre', '#ddd8d2', .155, .36); for (let i = 0; i < 11; i++) p.boite(0, .155 * (i + 1), 14.8 + (11 - i) * .36 - .18, 2.2, .02, .36, 'lisse', '#a3202c');
  drapeau(p, 0, 15.4, 12, 9.5, 1.5); for (const s of [-3.4, 3.4]) p.cyl(s, 15.4, 12, .05, 6.5, 'lisse', '#d8d8d4', .03, 8);
  p.boite(0, -.1, 29, 26, .22, 21, 'pave', '#a8464f');
}

// ---------------------------------------------------------------- cathédrale du Souvenir africain
function cathedrale(p) {
  const b = '#eae8e2', g = '#b9b8b5', j = '#dccb9c', n = '#2a2826';
  p.prisme([[-17.6, 22], [-18.3, -9], [-15.6, -16.5], [-9.8, -23], [-3, -26.4], [3.5, -26.4], [10, -23.5], [15.3, -17.5], [18, -10], [18, 22]], 0, 6.2, 'enduit', b);
  p.miroir(() => p.dans(18, 0, 6, 90, () => { p.mur(-16, 16, 0, 6.2, .25, .5, 'enduit', b, rang(6, -16, 16).flatMap((x) => [fen(x, .3, 2.4, 3, { verre: '#3a322c' }), fen(x, 4, 2.4, .35), fen(x, 4.7, 2.4, .35), fen(x, 5.4, 2.4, .35)])); }));
  p.prisme([[-12, 23], [-12, -13], [-7, -19], [7, -19], [12, -13], [12, 23]], 6.2, 4.6, 'enduit', b); p.boite(0, 10.8, 5, 21, .5, 33, 'lisse', b);
  p.miroir(() => p.dans(12, 0, 5, 90, () => { p.mur(-15, 15, 6.2, 10.8, .15, .3, 'enduit', b, rang(5, -15, 15).map((x) => arc(x, .9, 4.4, 2.6, { cadre: b, nx: 5, verre: '#4a4034' }))); p.dans(0, 6.2, 3, 0, () => p.croupe(0, 0, 0, 30, 6, .8, 28, 'enduit', j)); }));
  // Coupole à degrés sur son tambour
  const zc = -3; p.prisme(rang(8, 0, 6.2832).map((a) => [Math.cos(a) * 11.3, zc + Math.sin(a) * 11.3]), 10.4, 2.4, 'enduit', b); p.cyl(0, 12.8, zc, 7.3, 2.8, 'enduit', '#d5d2c8', 7.3, 32);
  for (let i = 0; i < 24; i++) { const a = i * 15; p.dans(0, 0, zc, a, () => { p.decoupe([[-.25, 12.8], [.25, 12.8], [.25, 15.5], [-.25, 15.5]], 8.3, 1.2, 'enduit', b); }); p.dans(0, 0, zc, a + 7.5, () => { p.boite(0, 13.5, 7.35, 1.1, 1.3, .2, 'lisse', '#6d5a40'); for (let k = 0; k < 4; k++) p.boite(0, 13.6 + k * .32, 7.46, 1.1, .08, .1, 'lisse', '#a08a62'); }); }
  { const pr = [[9.2, 15.4], [9.2, 15.7], [8.6, 15.8]], N = 8; for (let i = 0; i < N; i++) { const a = i / N * 1.45, c = (i + .82) / N * 1.45, R = 8.5; pr.push([R * Math.cos(a), 15.8 + 6 * Math.sin(a)], [R * Math.cos(c) + .28, 15.8 + 6 * Math.sin(c) - .1], [R * Math.cos(c) + .28, 15.8 + 6 * Math.sin(c) + .08], [R * Math.cos(c) - .1, 15.8 + 6 * Math.sin(c) + .1]); } pr.push([0, 21.9]); p.tour(0, 0, zc, pr, 'enduit', j, 48); }
  p.cyl(0, 21.7, zc, .35, .7, 'lisse', '#5a4636', .2); p.boite(0, 22.3, zc, .13, 2.3, .13, 'lisse', '#5a4636'); p.boite(0, 23.4, zc, 1.9, .13, .13, 'lisse', '#5a4636'); p.poser(new THREE.TorusGeometry(.62, .06, 8, 24).translate(0, 23.47, zc), 'lisse', '#5a4636');
  for (const a of [45, 135]) { const q = a / 57.3; p.dans(0, 23.47, zc, 0, () => p.poser(new THREE.BoxGeometry(1.7, .08, .08).rotateZ(q), 'lisse', '#5a4636')); }
  // Chapelles rayonnantes à petites coupoles
  for (const [a, R, r] of [[180, 21.5, 3.4], [138, 19.5, 3], [222, 19.5, 3], [104, 16.5, 2.7], [256, 16.5, 2.7]]) p.dans(0, 0, -5, a, () => { p.cyl(0, 6, R - 2.5, r, 1.9, 'enduit', b, r, 12); p.sphere(0, 7.9, R - 2.5, r + .25, 'enduit', j, .62, .5); for (const t of [-45, 0, 45]) p.dans(0, 0, R - 2.5, t, () => p.mur(-.5, .5, 6.3, 7.9, r + .05, .12, 'enduit', b, [arc(0, .2, .7, 1.2, { verre: '#6d5a40' })])); p.cyl(0, 0, R - 2.2, r + 1, 6.2, 'enduit', b, r + 1, 12); });
  p.cyl(0, 6, -16, 8, 3, 'enduit', b, 8, 32); for (let i = -4; i <= 4; i++) p.dans(0, 0, -16, 180 + i * 18, () => p.boite(0, 7.4, 8, 1.7, .9, .1, 'lisse', '#6d5a40')); p.sphere(0, 9, -16, 8.4, 'enduit', j, .26, .5);
  // Façade, piliers et anges
  const zf = 26.5;
  p.mur(-7.6, 7.6, 0, 12.4, zf - .9, .6, 'enduit', b, [fen(-3.5, .9, 2.1, 5, { verre: '#1d1916' }), fen(0, .9, 2.5, 5, { verre: '#1d1916' }), fen(3.5, .9, 2.1, 5, { verre: '#1d1916' })]); p.boite(0, 0, 23.4, 15.2, 12.3, 3, 'enduit', b); p.boite(0, 12.4, 24.6, 15.4, .4, 4, 'lisse', b); p.miroir(() => p.boite(6.6, 0, zf - .35, 2, 12.4, 1.1, 'enduit', b));
  for (const x of [-5.1, -1.75, 1.75, 5.1]) { p.boite(x, .9, zf - .2, .95, 6.8, 1.2, 'enduit', b);
    p.dans(x, 7.7, zf + .2, 0, () => { const c = '#7e8085'; p.tour(0, 0, 0, [[.05, 0], [.34, .25], [.42, 1.2], [.5, 2.4], [.42, 2.75], [.15, 2.95]], 'pierre', c, 12); p.sphere(0, 3.2, .05, .27, 'pierre', c, 1.2); for (const s of [-1, 1]) p.decoupe([[s * .2, .5], [s * .72, 1.6], [s * .78, 2.9], [s * .5, 3.55], [s * .15, 3.1]], -.1, .16, 'pierre', c); }); }
  for (const x of [-3.5, 0, 3.5]) { for (const y of [8.4, 8.9, 9.4]) p.boite(x, y, zf - .87, 2.1, .2, .1, 'lisse', n); for (let i = -5; i <= 5; i++) p.boite(x + i * .2, .9, zf - .8, .04, 1.9, .04, 'lisse', '#8d8a84'); }
  p.texte('A LA VIERGE MARIE MERE DE JESUS LE SAUVEUR', 0, 11.35, zf - .85, 12.6, .55, '#4a4844');
  p.boite(0, 0, zf + 1.4, 22, .9, 2, 'pierre', '#c4b48f'); p.marches(0, zf + 2.2, 22, 6, 'pierre', '#c4b48f', .15, .38);
  // Tours à fruit coiffées d'une pyramide
  p.miroir(() => p.dans(10.2, 0, 24.6, 0, () => {
    const t = (a, c, y0, y1, m) => { const s = Math.SQRT1_2; p.poser(new THREE.CylinderGeometry(c / 2 / s, a / 2 / s, y1 - y0, 4, 1).rotateY(Math.PI / 4).translate(0, (y0 + y1) / 2, 0).toNonIndexed(), 'enduit', m); };
    t(6.7, 6.6, 0, 1.9, g); t(6.5, 5.2, 1.9, 24.6, b); t(5.4, 5.3, 24.6, 24.9, b); t(5.1, .05, 24.9, 28, j);
    for (let y = 4.4; y < 24; y += 2.5) { const c = 6.5 - (y - 1.9) / 22.7 * 1.3 + .03; p.boite(0, y, 0, c, .06, c, 'lisse', '#cbc9c4'); }
    for (const a of [0, 90, 180, 270]) p.dans(0, 0, 0, a, () => { const f = (y) => 3.25 - (y - 1.9) / 22.7 * .65; for (const x of [-1.15, 0, 1.15]) { p.boite(x, 22.6, f(23) - .1, .75, 1.2, .25, 'lisse', '#4b3a2b'); p.boite(x, 23, f(23) + .03, .75, .08, .05, 'lisse', '#8b7350'); } p.boite(0, 17.8, f(19.5) - .08, .42, 3.6, .25, 'lisse', '#4b3a2b'); p.boite(0, 1.9 + .8, f(3.4) - .1, 1.4, 1.3, .25, 'lisse', '#6b675f'); for (const x of [-2.2, 2.2]) p.boite(x, 21.9, f(22) + .5, .3, .3, 1.5, 'enduit', b); });
    p.cyl(0, 28, 0, .05, 1.8, 'lisse', '#5a4636', .02, 6);
  }));
}

// ---------------------------------------------------------------- Grande Mosquée
const zellige = (k, L, H, fond, trait, n) => { k.fillStyle = fond; k.fillRect(0, 0, L, H); const c = L / n; k.strokeStyle = trait; k.lineWidth = c * .16; for (let i = -1; i <= n; i++) for (let j = -1; j <= H / c; j++) { const x = i * c + c / 2, y = j * c + c / 2; k.strokeRect(x - c * .3, y - c * .3, c * .6, c * .6); k.save(); k.translate(x, y); k.rotate(Math.PI / 4); k.strokeRect(-c * .3, -c * .3, c * .6, c * .6); k.restore(); } };
const sebka = (k, L, H, n = 5) => { k.fillStyle = '#5b7466'; k.fillRect(0, 0, L, H); const c = L / n; k.strokeStyle = '#efeee8'; k.lineWidth = c * .2; for (let j = -1; j < H / c * 1.5 + 1; j++) for (let i = -1; i <= n; i++) { const x = (i + (j & 1) * .5) * c, y = H - j * c * .7; k.beginPath(); k.moveTo(x, y); k.quadraticCurveTo(x + c * .1, y - c * .5, x + c * .5, y - c * .7); k.quadraticCurveTo(x + c * .9, y - c * .5, x + c, y); k.stroke(); } };
function mosquee(p) {
  const b = '#f1f0ec', t = '#66705f', v = '#3f6b57', gris = '#b9bbb2';
  const toit = (x0, x1, z0, z1, y, h = .9) => p.dans((x0 + x1) / 2, y, (z0 + z1) / 2, 0, () => { const l = x1 - x0, q = z1 - z0; if (l >= q) p.croupe(0, 0, 0, l, q, h, l - q * .6, 'pave', t); else p.dans(0, 0, 0, 90, () => p.croupe(0, 0, 0, q, l, h, q - l * .6, 'pave', t)); });
  // Corniche : consoles blanches serrées sous un rang de tuiles vertes
  const rive = (x0, x1, y, z) => { p.boite((x0 + x1) / 2, y - .75, z + .12, x1 - x0, .3, .24, 'lisse', b); for (let x = x0 + .25; x < x1; x += .5) p.boite(x, y - .5, z + .25, .2, .5, .5, 'lisse', b); p.boite((x0 + x1) / 2, y, z + .2, x1 - x0, .16, .9, 'lisse', b); p.dans(0, 0, 0, 0, () => p.poser(new THREE.BoxGeometry(x1 - x0, .12, 1.7).rotateX(.42).translate((x0 + x1) / 2, y + .5, z + .1), 'pave', t)); };
  const pan = (x, z, y, l, jour) => { p.decoupe(baie({ x, y: .35, l: l * .72, h: 6.1, arc: 'ogive' }).getPoints(10).map((q) => [q.x, q.y]), z + .04, .06, 'enduit', '#e6e5e0'); p.dans(x, 7.5, z + .05, 0, () => p.poser(new THREE.CircleGeometry(.3, 20), 'lisse', '#2f4a3d')); if (jour) for (const s of [-.5, .5]) { p.decoupe(baie({ x: x + s, y: 2.9, l: .8, h: 1.5, arc: true }).getPoints(10).map((q) => [q.x, q.y]), z + .08, .06, 'lisse', '#24302b'); } };
  const portail = (x, z, l, h, grand) => p.dans(x, 0, z, 0, () => {
    p.boite(0, 0, .25, l, h, 1.1, 'enduit', gris); p.panneau(0, .1, .82, l, h - .3, 60, (k, L, H) => { zellige(k, L, H, '#aeb1a7', '#8a9086', 22); k.fillStyle = '#3b5145'; k.fillRect(0, 0, L * .13, H); k.fillRect(L * .87, 0, L * .13, H); k.strokeStyle = '#a9b3a5'; k.lineWidth = 2; for (let y = 0; y < H; y += L * .05) for (const a of [.02, .065, .89, .935]) k.strokeRect(a * L, y, L * .04, L * .04); k.fillStyle = '#8f7f70'; k.fillRect(L * .16, H * .1, L * .68, H * .13); });
    const o = { x: 0, y: .1, l: l * .47, h: h * .55, arc: 'fer' }; p.decoupe(baie({ ...o, l: o.l * 1.32, h: o.h * 1.16 }).getPoints(20).map((q) => [q.x, q.y]), .95, .12, 'lisse', '#f4f3ef'); p.decoupe(baie(o).getPoints(20).map((q) => [q.x, q.y]), 1, .14, 'lisse', '#1f5a45');
    p.panneau(0, .1, 1.02, o.l * .8, o.h * .68, 60, (k, L, H) => { k.strokeStyle = '#0f3a2b'; k.lineWidth = 3; for (let i = 0; i <= 8; i++) { k.strokeRect(i * L / 8, 0, L / 8, H); } for (let j = 0; j < 12; j++) k.strokeRect(0, j * H / 12, L, H / 12); });
    rive(-l / 2 - .2, l / 2 + .2, h, .8); });
  // Galerie de façade et cour
  const X0 = -39.6, X1 = 45.5, zf = 49.4, h = 8.6, P = [-14, 3, 20.6];
  p.boite((X0 + X1) / 2, 0, 43.3, X1 - X0, h, 12, 'enduit', b); p.boite(-33.4, 0, 26, 12.3, h, 24, 'enduit', b); p.boite(38.4, 0, 26, 14.2, h, 24, 'enduit', b);
  const joints = [X0]; { let x = X0; const bornes = [[-14, 2.8], [3, 3.35], [20.6, 2.8]]; for (const [c, d] of [...bornes, [X1 + 9, 9]]) { const n = Math.max(1, Math.round((c - d - x) / 5.7)); for (let i = 0; i < n; i++) { const l = (c - d - x) / n, m = x + (i + .5) * l; pan(m, zf, 0, l, i % 3 === 1 || n === 2 && i === 1); p.boite(x + i * l, 0, zf + .03, .16, h - .8, .14, 'lisse', '#dddcd6'); } rive(x, c - d, h, zf); x = c + d; } }
  portail(P[0], zf, 5.6, 9.2); portail(P[2], zf, 5.6, 9.2); portail(P[1], zf, 6.7, 10.2); p.dans(P[1], 10.9, zf - 2.2, 0, () => p.croupe(0, 0, 0, 8.6, 8.6, 3, .1, 'pave', t));
  for (const x of [P[0], P[2]]) p.dans(x, 9.7, zf - 1.5, 0, () => p.croupe(0, 0, 0, 6.8, 5, 1.2, 3, 'pave', t));
  toit(X0, X1, 37.6, 49, h + .1); toit(X0, -27.4, 14, 49, h + .1); toit(31.4, X1, 14, 49, h + .1); p.boite(P[1], 0, zf + 2.2, 46, .3, 3.4, 'pierre', '#d5ccb4');
  for (const [tour, dx, d, L] of [[90, 0, 45.5, 35], [-90, 0, 39.6, 35]]) p.dans(0, 0, 31.7, tour, () => { for (const x of rang(6, -L / 2, L / 2)) pan(x, d, 0, L / 6, true); rive(-L / 2, L / 2, h, d); });
  // Arcades de la cour, comme à l'intérieur de l'Institut
  p.boite(2, .02, 25.7, 58, .1, 23, 'pierre', '#d8d2c2');
  const gal = (tour, x, z, L) => p.dans(x, 0, z, tour, () => { p.mur(-L / 2, L / 2, 0, h - .6, .3, .5, 'enduit', b, rang(Math.round(L / 4.4), -L / 2, L / 2).map((q) => ({ x: q, y: 0, l: 3, h: 5.4, arc: 'fer', verre: '#4a4a42' }))); rive(-L / 2, L / 2, h, .3); });
  gal(180, 2, 37.4, 58.8); gal(90, -27.3, 25.8, 23); gal(-90, 31.3, 25.8, 23); p.cyl(2, .1, 25.7, 2.6, .7, 'pierre', '#a9b8ac', 2.6, 8); p.cyl(2, .8, 25.7, .35, 1.2, 'lisse', b, .8, 12);
  // Salle de prière et ses ailes
  p.bloc(3, -6.2, 85.2, 40.4, 0, 12.2, .5, 'enduit', b, { avant: (L) => rang(15, -L / 2, L / 2).map((x) => ({ x, y: 9.2, l: 1.6, h: 2, arc: 'fer' })), arriere: (L) => rang(15, -L / 2, L / 2).flatMap((x) => [{ x, y: 1.5, l: 2, h: 4, arc: 'fer' }, { x, y: 9.2, l: 1.4, h: 1.8, arc: 'fer' }]) }, { cadre: '#e8e7e2', verre: '#2d4a40' });
  for (const t2 of [0, 180]) p.dans(3, 0, -6.2, t2, () => rive(-42.6, 42.6, 12.3, 20.2)); for (const t2 of [90, -90]) p.dans(3, 0, -6.2, t2, () => rive(-20.2, 20.2, 12.3, 42.6));
  for (let i = 0; i < 5; i++) toit(-39, 45, -26 + i * 8.05, -18.2 + i * 8.05, 12.5, 2); p.boite(3, 12.4, -6.2, 11, 3, 11, 'enduit', b); p.dans(3, 15.4, -6.2, 0, () => p.croupe(0, 0, 0, 12.4, 12.4, 3.4, .1, 'pave', t));
  for (const [x, z, l, q] of [[-48.2, -1.1, 17.2, 30.4], [51, 1.4, 11.4, 25.8]]) { p.boite(x, 0, z, l, 7.4, q, 'enduit', b); toit(x - l / 2, x + l / 2, z - q / 2, z + q / 2, 7.4, 1.8); for (const a of [0, 180]) p.dans(x, 0, z, a, () => { for (const c of rang(3, -l / 2, l / 2)) pan(c, q / 2, 0, l / 3.2, true); }); p.dans(x, 0, z, x < 0 ? -90 : 90, () => { for (const c of rang(5, -q / 2, q / 2)) pan(c, l / 2, 0, 5, c === 0); }); }
  // Minaret : 67 m avec le lanternon
  p.dans(41.5, 0, -41.8, 0, () => {
    p.boite(0, 0, 0, 12.8, 50.2, 12.8, 'enduit', b); p.boite(0, 46.4, 0, 13.3, .3, 13.3, 'lisse', b); p.boite(0, 49.4, 0, 13.3, .4, 13.3, 'lisse', b); p.boite(4, 0, 9.5, 5, 8, 8, 'enduit', b);
    for (const a of [0, 90, 180, 270]) p.dans(0, 0, 0, a, () => {
      const z = 6.44; p.panneau(0, 46.75, z + .2, 12.8, 2.6, 40, (k, L, H) => zellige(k, L, H, '#4f7060', '#c9d4c8', 10)); p.panneau(0, 39.6, z, 10.4, 6.2, 40, (k, L, H) => { sebka(k, L, H, 5); for (let i = 0; i < 5; i++) { const c = L / 5, x = (i + .5) * c; k.fillStyle = '#39584a'; k.beginPath(); k.moveTo(x - c * .3, H); k.lineTo(x - c * .3, H * .62); k.quadraticCurveTo(x - c * .25, H * .45, x, H * .36); k.quadraticCurveTo(x + c * .25, H * .45, x + c * .3, H * .62); k.lineTo(x + c * .3, H); k.fill(); k.stroke(); } });
      p.panneau(0, 35, z, 10.4, 3.5, 40, (k, L, H) => { sebka(k, L, H, 7); k.fillStyle = '#efeee8'; k.fillRect(L * .16, H * .12, L * .68, H * .8); k.fillStyle = '#5a3527'; for (let i = 0; i < 5; i++) { const x = L * (.24 + i * .13); k.beginPath(); k.arc(x, H * .46, L * .045, Math.PI, 0); k.lineTo(x + L * .045, H * .84); k.lineTo(x - L * .045, H * .84); k.fill(); } });
      p.panneau(0, 22.5, z, 10.4, 12, 40, (k, L, H) => sebka(k, L, H, 7)); p.boite(0, 21.6, z, 10.6, .3, .2, 'lisse', b); p.panneau(0, 13, z, 10.4, 7, 40, (k, L, H) => { zellige(k, L, H, '#e9e9e2', '#6c8577', 9); });
      for (let i = 0; i < 9; i++) p.decoupe([[-.55, 0], [.55, 0], [.55, .7], [.3, .7], [0, 1.6], [-.3, .7], [-.55, .7]].map(([x, y]) => [x - 5.8 + i * 1.45, y + 50.2]), 6.5, .5, 'lisse', b);
      p.panneau(0, 51.5, 2.94, 4.9, 9.4, 40, (k, L, H) => sebka(k, L, H, 4)); for (let i = 0; i < 4; i++) p.boite(-2.2 + i * 1.47, 62.2, 2.8, .6, .7, .4, 'lisse', b);
    });
    p.boite(0, 50.2, 0, 5.8, 11.6, 5.8, 'enduit', b); p.boite(0, 61.8, 0, 6.3, .4, 6.3, 'lisse', b); p.sphere(0, 62.2, 0, 2.3, 'enduit', '#d8d7cf', 1.05, .5); p.cyl(0, 64.5, 0, .1, 3, 'lisse', '#a88f4e'); for (const [y, r2] of [[65, .42], [65.8, .32], [66.4, .22]]) p.sphere(0, y, 0, r2, 'lisse', '#a88f4e');
  });
}

// ---------------------------------------------------------------- Immeuble administratif (Gouvernement)
function gouvernement(p) {
  const b = '#e6e0d1', o = '#d3cbb9', L = 122.6, cx = 5.4, z0 = 8.2, za = -10.2, y0 = 11.3, he = 3.32, n = 8, yt = y0 + n * he;
  p.boite(cx, 0, -1, L - .2, 42, z0 - za - 3.4, 'enduit', '#8f897c');
  let g = 7; const h = () => (g = (g * 16807) % 2147483647) / 2147483647;
  const bande = (k, W, H) => { k.fillStyle = '#3c454b'; k.fillRect(0, 0, W, H); const m = 9; for (let i = 0; i < m; i++) { const x = i * W / m, w = W / m, q = h(); if (q > .45) { k.fillStyle = q > .8 ? '#8d959a' : '#66727a'; k.fillRect(x, 0, w, H * (.4 + .6 * h())); } } k.fillStyle = '#d5cfc1'; for (let i = 0; i <= m; i++) k.fillRect(i * W / m - (i % 3 ? 2 : 5), 0, i % 3 ? 4 : 10, H); k.fillRect(0, H * .3, W, 4); k.fillRect(0, H * .66, W, 3); };
  const haut = (k, W, H) => { k.fillStyle = '#d9d2c2'; k.fillRect(0, 0, W, H); for (let i = 0; i < 4; i++) { const x = (i + .16) * W / 4, w = W / 4 * .68; k.fillStyle = '#434c51'; k.fillRect(x, H * .1, w, H * .72); k.fillStyle = '#dcd6c8'; for (let j = 1; j < 3; j++) k.fillRect(x + w * j / 3 - 2, H * .1, 4, H * .72); k.fillRect(x, H * .42, w, 4); } };
  for (const [tour, z, fx] of [[0, z0, cx], [180, -za, -cx]]) p.dans(0, 0, 0, tour, () => {
    for (let e = 0; e < n; e++) { const y = y0 + e * he; p.boite(fx, y, z - .4, L, 1.15, .9, 'enduit', b); p.boite(fx, y + 1.15, z - .25, L, .1, .8, 'lisse', o); for (let i = 0; i < 4; i++) p.panneau(fx - L / 2 + (i + .5) * L / 4, y + 1.2, z - .3, L / 4, he - 1.2, 28, bande, 5);
      for (let i = 0; i < 34; i++) if (h() > .42) p.boite(fx - L / 2 + (i + .2 + h() * .6) * L / 34, y + 1.28, z + .15, .85, .55, .6, 'lisse', h() > .4 ? '#c9c6bb' : '#8d8475'); }
    p.boite(fx, yt, z - .4, L, .7, .9, 'enduit', b); p.panneau(fx, yt + .7, z - .15, L, 2.7, 26, haut, 8); for (const x of rang(33, fx - L / 2, fx + L / 2)) p.boite(x + L / 66, yt + .7, z, .3, 2.7, .7, 'enduit', b); p.boite(fx, yt + 3.4, z - .3, L + 1, .55, 1.9, 'enduit', b);
    // Ordre colossal du soubassement : deux niveaux entre de hautes lames, au-dessus d'un rez-de-chaussée bas
    p.mur(fx - L / 2, fx + L / 2, 0, y0, z - .5, .4, 'enduit', o, rang(32, fx - L / 2, fx + L / 2).flatMap((x) => [fen(x, .8, 2.4, 1.5), fen(x, 3.7, 1.9, 2.7), fen(x, 7.7, 1.9, 2.1)]), { cadre: '#d9d3c5', verre: '#39434a', nx: 3, ny: 2 });
    for (let i = 0; i <= 32; i++) p.boite(fx - L / 2 + i * L / 32, 2.8, z + .15, .55, y0 - 2.8, 1.3, 'enduit', b); p.boite(fx, 2.7, z, L, .25, 1.2, 'lisse', b);
  });
  for (const t of [90, -90]) p.dans(cx, 0, -1, t, () => p.mur(-9.2, 9.2, 0, 42, L / 2 + .02, .3, 'enduit', b, grille([0], Array.from({ length: 10 }, (_, i) => 4 + i * 3.6), { l: 2, h: 1.8 }), { cadre: '#d9d3c5', verre: '#39434a' }));
  p.boite(cx, 41.9, -1, L - 6, 1.2, 8, 'enduit', o); p.boite(48, 42, -2, 16, 5, 9, 'enduit', b); p.boite(-5, 42, -2, 9, 3.4, 8, 'enduit', b);
  p.cyl(-59.5, 0, -3, 7, 6.4, 'enduit', b, 7, 32); p.boite(-57, 0, -3, 6, 6.4, 13, 'enduit', b);
  // Portique d'entrée
  const x = -5.35, l = 18.5, z = 13.1; p.boite(x, 14, z - 2.8, l, 1.5, 5.6, 'enduit', b); p.boite(x, 15.4, z - 2.7, l + .5, .3, 6, 'lisse', b); p.texte('GOUVERNEMENT DU SENEGAL', x, 14.4, z + .03, 16.6, .75, '#5b6b66');
  [-8.55, -5.3, -1.8, 1.8, 5.3, 8.55].forEach((q, i) => p.boite(x + q, i % 5 ? 3 : 0, z - .75, i % 5 ? .85 : 1.4, i % 5 ? 11 : 14, 1.5, 'enduit', b));
  p.mur(x - 9, x + 9, 3, 14, z0 + .3, .3, 'enduit', '#d8d1c1', [-7, 7].map((q) => fen(x + q, 4.2, 2.1, 4.4)).concat([-3.55, 0, 3.55].flatMap((q) => [fen(x + q, 0, 2.3, 3, { verre: '#4a4a48', nx: 6 }), fen(x + q, 3.4, 2.5, 4)]), [-7, -3.55, 0, 3.55, 7].map((q) => fen(x + q, 9, 2.4, 1.6))), { cadre: '#cfcabd', verre: '#3a444b', nx: 3, ny: 4 });
  p.boite(x, 0, z - 2, 17, 3, 5, 'pierre', '#ddd8cb'); p.marches(x, z + .4, 16, 18, 'pierre', '#ddd8cb', .165, .33); for (const s of [-1, 1]) { p.boite(x + s * 9.2, 0, z + 2.6, 2.4, 3.1, 6.2, 'pierre', b); p.sphere(x + s * 9.2, 3.9, z + 4.6, .5, 'pierre', '#4b4640', 1.2); p.boite(x + s * 9.2, 3.1, z + 4.2, .7, .9, 1.7, 'pierre', '#4b4640'); }
  drapeau(p, x, 15.6, z - 1, 6);
}

// ---------------------------------------------------------------- Musée des Civilisations noires
/** Anneau vertical, angles en degrés comptés depuis l'axe de façade vers la droite. */
function anneau(p, r0, r1, y, h, a0, a1, mat, c) {
  const q = (a) => (a - 90) * Math.PI / 180, s = new THREE.Shape(); if (a1 - a0 >= 360) { s.absarc(0, 0, r1, 0, Math.PI * 2, false); if (r0) s.holes.push(new THREE.Path().absarc(0, 0, r0, 0, Math.PI * 2, true)); } else { s.absarc(0, 0, r1, q(a0), q(a1), false); s.absarc(0, 0, r0, q(a1), q(a0), true); }
  return p.poser(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 72 }).rotateX(-Math.PI / 2).translate(0, y, 0), mat, c);
}
function civilisations(p) {
  const b = '#d3bfa6', o = '#b09a82', br = '#7d4f3b', v = '#2a3338', A = 37;
  const face = (r, a, f) => p.dans(0, 0, 0, a, () => f(r));
  // Anneau de pierre strié ; il se referme en bas sauf devant l'entrée
  const bandes = (y0, y1, a0, a1, n, r = 42.6) => { const h = (y1 - y0) / n; for (let i = 0; i < n; i++) { anneau(p, r - 1.2, r, y0 + i * h, h - .13, a0, a1, 'enduit', b); anneau(p, r - 1.3, r - .22, y0 + (i + 1) * h - .13, .13, a0, a1, 'lisse', o); } };
  bandes(12, 19, 0, 360, 8, 42.8); bandes(3.4, 12, A, 360 - A, 10, 42.4);
  anneau(p, 40.4, 41.2, 0, 3.4, A + 2, 358 - A, 'verre', '#46555a'); anneau(p, 40, 42, 0, .7, A, 360 - A, 'pierre', b); for (let a = A + 3; a < 358 - A; a += 3) face(0, a, () => p.boite(0, .7, 41.2, .12, 2.7, .12, 'lisse', br));
  for (const s of [-1, 1]) face(0, s * A, () => p.boite(s * .5, 0, 36.4, 1, 12.2, 12, 'enduit', b));
  anneau(p, 0, 42, 18.4, .5, 0, 360, 'enduit', '#c9c2b4'); anneau(p, 29, 42, 11.9, .25, -A, A, 'lisse', '#8a5c45');
  for (let a = -A + 1; a < A; a += 1.1) face(0, a, () => p.boite(0, 11.75, 35.5, .1, .16, 12, 'lisse', '#6b4332'));
  // Mur-rideau de l'entrée, brise-soleil bronze légèrement inclinés
  anneau(p, 30.6, 31, 1.6, 10.4, -A - 4, A + 4, 'verre', v); for (let a = -A - 2; a <= A + 2; a += 2.4) face(0, a, () => p.boite(0, 1.6, 31.3, .16, 10.3, .8, 'lisse', br)); for (const y of [4.6, 8]) anneau(p, 31, 31.25, y, .18, -A - 4, A + 4, 'lisse', br);
  for (let i = 0; i < 6; i++) { const a = -A + 4.6 + i * (2 * A - 9.2) / 5; face(0, a, () => { for (let k = 0; k < 9; k++) p.cyl(0, 1.6 + k * 1.02, 39.7, .8, .96, 'pierre', b, .8, 24); p.cyl(0, 1.6, 39.7, .72, 9.2, 'lisse', o, .72, 20); p.cyl(0, 10.78, 39.7, .86, 1.2, 'lisse', '#9a7357', 1.1, 20); }); }
  anneau(p, 0, 41.6, 0, 1.6, 0, 360, 'pierre', '#cdbfa8'); for (let i = 0; i < 9; i++) anneau(p, 40, 41.6 + (9 - i) * .36, i * .177, .177, -A + 3, A - 3, 'pierre', '#cdbfa8');
  // Lanterne vitrée au-dessus du hall
  p.dans(0, 0, -2, 0, () => { p.cyl(0, 18.4, 0, 28.6, 5.2, 'verre', '#8fa0a3', 29.4, 96); for (let a = 0; a < 360; a += 3) face(0, a, () => p.boite(0, 18.6, 29.2, .22, 5.2, .5, 'lisse', br)); p.cyl(0, 23.6, 0, 30, .5, 'lisse', br, 30, 96); p.cyl(0, 24.1, 0, 29.6, .15, 'enduit', '#cfc9bd', 29.6, 96); });
  // Enseigne réelle, lettre par lettre sur la courbe
  [...'MUSEE DES CIVILISATIONS NOIRES'].forEach((t, i) => { if (t !== ' ') face(0, 41 + i * 2.05, () => p.texte(t, 0, 15.7, 42.95, 1.25, 1.7, '#a8362c', null, '700 PXpx Arial, sans-serif')); });
  for (const x of [-8, 0, 8]) { p.boite(x, 0, 56, 2.2, 1.5, 1.8, 'pierre', b); p.cyl(x, 1.5, 56, .09, 16, 'lisse', '#d9d9d4', .05, 8); }
}

// ---------------------------------------------------------------- Obélisque
function obelisque(p) {
  const b = '#d8c49b', t = (a, c, y0, y1, m) => { const s = Math.SQRT1_2; p.poser(new THREE.CylinderGeometry(c / 2 / s, a / 2 / s, y1 - y0, 4, 1).rotateY(Math.PI / 4).translate(0, (y0 + y1) / 2, 0).toNonIndexed(), 'enduit', m); };
  p.boite(0, 0, 0, 13, .35, 13, 'pierre', '#cbbd9d'); p.boite(0, .35, 0, 10, .35, 10, 'pierre', '#d3c6a8'); t(4.9, 4.7, .7, 2.4, b); t(5, 7, 2.4, 5.6, '#4a4034'); t(4, 2.05, 5.6, 32, b); t(2.05, .1, 32, 33.4, b); p.cyl(0, 33.3, 0, .12, .7, 'lisse', '#6b5b3f');
  for (const a of [0, 90, 180, 270]) p.dans(0, 0, 0, a, () => { [...'MCMLX'].forEach((c, i) => { const y = 14.6 - i * 1.7; p.dans(0, y, 2.02 - (y - 5.6) / 26.4 * .975, 0, () => p.texte(c, 0, 0, 0, .95, .95, '#9c2f25', null, '700 PXpx Arial, sans-serif')); });
    p.dans(0, 2.5, 3.05, 0, () => { const g = p.panneaux.length; p.panneau(0, 0, 0, 4.8, 2.9, 60, (k, L, H) => { k.fillStyle = '#5a4527'; k.fillRect(0, 0, L, H); k.fillStyle = '#c89238'; k.beginPath(); k.ellipse(L * .46, H * .5, L * .2, H * .15, 0, 0, 7); k.fill(); k.beginPath(); k.arc(L * .27, H * .38, H * .18, 0, 7); k.fill(); for (const x of [.3, .37, .57, .64]) k.fillRect(x * L, H * .55, L * .035, H * .3); k.strokeStyle = '#c89238'; k.lineWidth = H * .04; k.beginPath(); k.arc(L * .7, H * .5, H * .16, Math.PI, 5.4); k.stroke(); k.fillStyle = '#d8b563'; k.fillRect(0, H * .86, L, H * .04); }); p.panneaux[g][0].applyMatrix4(p.m.clone().invert()).translate(0, 0, 0).rotateX(.3).applyMatrix4(p.m); }); });
}

// ---------------------------------------------------------------- Hôtel de Ville
function mairie(p) {
  const b = '#dcd0b8', c = '#ece5d6', ar = '#8b9093';
  const v = { cadre: '#ece8dc', verre: '#33383a', nx: 2, ny: 2 };
  const corps = (x, l, z, q) => { p.bloc(x, z, l, q, 0, 10.6, .45, 'pierre', b, { avant: (L) => L > 20 ? [...[-13.4, 13.4].flatMap((u) => [fen(u, 1.2, 1.5, 2.6), fen(u, 6, 1.5, 3)]), ...rang(5, -10.4, 10.4).flatMap((u) => [arc(u, .2, 2.4, 3.9), fen(u, 5.9, 2.2, 3.2)])] : rang(Math.max(1, Math.round(L / 4.2)), -L / 2, L / 2).flatMap((u) => [fen(u, 1.2, 1.4, 2.6), fen(u, 6, 1.4, 3)]), cote: (L) => rang(Math.max(1, Math.round(L / 3.8)), -L / 2, L / 2).flatMap((u) => [fen(u, 1.2, 1.4, 2.6), fen(u, 6, 1.4, 3)]) }, v);
    p.boite(x, 4.75, z, l + .3, .35, q + .3, 'lisse', c); p.boite(x, 10, z, l + .3, .3, q + .3, 'lisse', c); p.boite(x, 10.6, z, l + 1.1, .4, q + 1.1, 'lisse', c); for (const [L, d, t] of [[l, q, 0], [l, q, 180], [q, l, 90], [q, l, -90]]) p.dans(x, 0, z, t, () => { for (const u of rang(Math.round(L / .55), -L / 2, L / 2)) p.boite(u, 10.32, d / 2 + .3, .22, .28, .5, 'lisse', c); });
    // Comble à la Mansart et lucarnes
    const w = l / 2, d = q / 2, P = [[-w, d], [w, d], [w, -d], [-w, -d]], g = [], bv = 1.6; for (let i = 0; i < 4; i++) { const [a, f] = [P[i], P[(i + 1) % 4]], k = (s) => [s[0] - Math.sign(s[0]) * bv, s[1] - Math.sign(s[1]) * bv], A = k(a), F = k(f); g.push(a[0], 11, a[1], f[0], 11, f[1], F[0], 14.9, F[1], a[0], 11, a[1], F[0], 14.9, F[1], A[0], 14.9, A[1]); }
    const G = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(g, 3)); G.computeVertexNormals(); p.dans(x, 0, z, 0, () => p.poser(G, 'pave', ar)); p.dans(x, 14.9, z, 0, () => p.croupe(0, 0, 0, l - 3.2, q - 3.2, 1.3, Math.max(.2, l - q), 'pave', '#83898c')); p.boite(x, 14.8, z, l - 3, .16, q - 3, 'lisse', '#8d9193'); };
  corps(0, 31.6, 11.2, 8); corps(0, 31.6, -11.2, 8); corps(.7, 25.4, 0, 14.6);
  for (const t of [0, 180]) p.dans(0, 0, 0, t, () => { for (const u of [-13.4, -7.6, 0, 7.6, 13.4]) p.dans(u, 11.3, 14.1, 0, () => { p.boite(0, 0, 0, 1.3, 1.9, 1.5, 'lisse', c); p.boite(0, .35, .1, .75, 1.2, 1.5, 'lisse', '#2f3436'); p.decoupe([[-.85, 1.9], [.85, 1.9], [0, 2.5]], .8, 1.5, 'lisse', c); }); for (const u of [-13.4, 13.4]) p.decoupe([[u - 1.1, 9.35], [u + 1.1, 9.35], [u, 9.9]], 15.4, .3, 'lisse', c); });
  p.miroir(() => { for (const z of [11.2, -11.2]) p.cyl(13.6, 16, z, .06, 2.2, 'lisse', '#6b6f70', .02, 6); });
}

/** at : point situé dans l'emprise remplacée. centre, cap : repère du modèle (x vers la droite de la façade). */
export const MODELES = [
  { nom: 'Gare de Dakar', at: [[335.7, 1450]], centre: [335.7, 1457.3], cap: 27.1, couvre: [-24, 24, -13, 14], seuil: 14, faire: gare, photos: [['Seydina Aba Gueye (VOA)', 'domaine public'], ['Eolefr', 'CC BY-SA 3.0'], ['Ji-Elle', 'domaine public'], ['WILLAV-FR', 'CC BY-SA 4.0']] },
  { nom: 'Palais de la République', at: [[391, 202], [386, 218]], centre: [391.1, 202.3], cap: 249.5, couvre: [-29, 29, -14, 18], seuil: 22, faire: palais, etiquette: true, photos: [['Ron Przysucha', 'domaine public'], ['Bess Sadler', 'CC BY 2.0'], ['Benoît Prieur', 'CC0'], ['HaguardDuNord', 'CC BY-SA 3.0']] },
  { nom: 'Cathédrale du Souvenir africain', at: [[-135.7, 331.5]], centre: [-135.7, 331.5], cap: 162.1, couvre: [-18, 18, -31, 36], seuil: 30, faire: cathedrale, photos: [['Photowalk', 'CC BY-SA 3.0'], ['Balou46', 'CC BY-SA 4.0']] },
  { nom: 'Grande Mosquée de Dakar', at: [[-648, 1745]], centre: [-648.1, 1752.9], cap: 285.5, couvre: [-57, 57, -50, 50], seuil: 40, faire: mosquee, photos: [['M.GADJ!', 'CC BY-SA 4.0']] },
  { nom: 'Building administratif', at: [[216, 83]], centre: [216.1, 82.9], cap: 70.3, couvre: [-66, 66, -13, 13], seuil: 14, faire: gouvernement, photos: [['HaguardDuNord', 'CC BY-SA 3.0']] },
  { nom: 'Musée des Civilisations noires', at: [[153.8, 1663.5]], centre: [153.8, 1663.5], cap: 301, couvre: [-42, 42, -42, 42], seuil: 45, faire: civilisations, photos: [['4MAPS', 'CC BY 4.0'], ['PMO Barbados', 'domaine public']] },
  { nom: 'Obélisque de Dakar', centre: [-1249.6, 3544.3], cap: 0, couvre: [-7, 7, -7, 7], faire: obelisque, etiquette: true, vue: 160, note: 'Monument modelé d’après photographie. Hauteur estimée d’après la photo et le satellite.', photos: [['Aboubacarkhoraa', 'CC BY-SA 4.0']] },
  { nom: 'Hôtel de Ville de Dakar', at: [[499.6, 1086.1]], centre: [499.6, 1086.1], cap: 67.1, couvre: [-16, 16, -15, 15], faire: mairie, note: 'Bâtiment modelé d’après une carte postale ancienne : l’état actuel de la façade et du toit reste à vérifier.', photos: [['François-Edmond Fortier, vers 1910', 'domaine public']] },
];

const dedans = (p, x, y) => { let k = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i].y > y) !== (p[j].y > y) && x < (p[j].x - p[i].x) * (y - p[i].y) / (p[j].y - p[i].y) + p[i].x) k = !k; return k; };
/** Associe chaque modèle aux volumes génériques qu'il remplace. */
export function reperer(batiments) {
  const pris = new Map();
  for (const m of MODELES) {
    m.n = null; const c = Math.cos(m.cap * Math.PI / 180), s = Math.sin(m.cap * Math.PI / 180);
    if (m.couvre) batiments.forEach((b, n) => { const dx = b.x - m.centre[0], dy = b.y - m.centre[1], x = dx * c + dy * s, z = dx * s - dy * c; if (x > m.couvre[0] && x < m.couvre[1] && z > m.couvre[2] && z < m.couvre[3]) pris.set(n, m); });
    for (const [x, y] of m.at ?? []) batiments.forEach((b, n) => { if (Math.abs(b.x - x) < 120 && Math.abs(b.y - y) < 120 && dedans(b.bords[0], x, y)) { pris.set(n, m); m.n ??= n; } });
  }
  return pris;
}
/** Construit les modèles et les pose au sol. */
export async function dresser({ alt, eclairer, pause }) {
  const groupe = new THREE.Group(), mats = fabriquer(eclairer);
  for (const m of MODELES) {
    const p = new Piece(); m.faire(p); const o = p.monter(mats), c = Math.cos(m.cap * Math.PI / 180), s = Math.sin(m.cap * Math.PI / 180), [x, y] = m.centre;
    m.sol = m.y0 ?? alt(x + (m.seuil ?? 0) * s, y - (m.seuil ?? 0) * c); o.position.set(x, m.sol, -y); o.rotation.y = m.cap * Math.PI / 180;
    o.traverse((q) => { q.userData.modele = m; }); m.objet = o; groupe.add(o); await pause();
  }
  return { groupe, reperes: MODELES };
}
