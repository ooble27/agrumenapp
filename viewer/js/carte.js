// Plan 2D : miniature pendant la balade et grande carte cliquable.
import { points } from './outils.js';

export function plan(D) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const a of D.commune) for (const p of points(a[0])) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  x0 -= 60; y0 -= 60; x1 += 60; y1 += 60;
  const K = 0.62, W = Math.round((x1 - x0) * K), H = Math.round((y1 - y0) * K), fond = document.createElement('canvas'); fond.width = W; fond.height = H;
  const c = fond.getContext('2d'), X = (x) => (x - x0) * K, Y = (y) => (y1 - y) * K;
  const remplir = (l, f) => { c.fillStyle = f; c.beginPath(); for (const an of l) for (const a of an) { for (let i = 0; i < a.length; i += 2) c[i ? 'lineTo' : 'moveTo'](X(a[i] / 10), Y(a[i + 1] / 10)); c.closePath(); } c.fill('evenodd'); };
  c.fillStyle = '#7cc0d3'; c.fillRect(0, 0, W, H); remplir(D.contexte, '#ddd8ca'); remplir(D.commune, '#f4eedf'); remplir(D.verts.map((v) => v[1]), '#bcd39a'); remplir(D.batiments.map((b) => b[0]), '#dccdb0');
  c.lineCap = c.lineJoin = 'round';
  for (const [cl, l, f] of [[['service'], 1.6, '#fff'], [['residential', 'unclassified'], 3.6, '#fff'], [['tertiary', 'secondary'], 5.4, '#ffe9a3'], [['primary', 'trunk'], 6.6, '#f7cf4d']]) { c.strokeStyle = f; c.lineWidth = l; c.beginPath(); for (const a of D.aretes) if (cl.includes(a[3])) a.p.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](X(p.x), Y(p.y))); c.stroke(); }
  const fleche = (g, x, y, a, t) => { g.save(); g.translate(x, y); g.rotate(Math.PI - a); g.beginPath(); g.moveTo(0, -t); g.lineTo(t * 0.72, t * 0.8); g.lineTo(0, t * 0.4); g.lineTo(-t * 0.72, t * 0.8); g.closePath(); g.fillStyle = '#d8321f'; g.strokeStyle = '#fff'; g.lineWidth = t * 0.22; g.stroke(); g.fill(); g.restore(); };
  return {
    rapport: W / H,
    mini(cv, j) { const g = cv.getContext('2d'), L = cv.width, z = 1.15, s = L / z; g.fillStyle = '#7cc0d3'; g.fillRect(0, 0, L, L); g.drawImage(fond, X(j.x) - s / 2, Y(j.y) - s / 2, s, s, 0, 0, L, L); fleche(g, L / 2, L / 2, j.a, L * 0.065); },
    grande(cv, j, lieux) {
      const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio, 2); cv.width = r.width * d; cv.height = r.height * d; const g = cv.getContext('2d'); g.drawImage(fond, 0, 0, cv.width, cv.height);
      const k = cv.width / W; g.textBaseline = 'middle'; g.font = `600 ${13 * d}px Outfit,sans-serif`;
      for (const [n, x, y] of lieux) { const a = X(x) * k, b = Y(y) * k, w = g.measureText(n).width, gauche = a + w + 14 * d > cv.width; g.fillStyle = '#1d5fb4'; g.beginPath(); g.arc(a, b, 4.5 * d, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3.5 * d; g.lineJoin = 'round'; g.textAlign = gauche ? 'right' : 'left'; const o = (gauche ? -9 : 9) * d; g.strokeText(n, a + o, b); g.fillStyle = '#12283f'; g.fillText(n, a + o, b); }
      if (j) fleche(g, X(j.x) * k, Y(j.y) * k, j.a, 10 * d);
    },
    versMonde(cv, e) { const r = cv.getBoundingClientRect(); return [x0 + ((e.clientX - r.left) / r.width) * (x1 - x0), y1 - ((e.clientY - r.top) / r.height) * (y1 - y0)]; },
  };
}
