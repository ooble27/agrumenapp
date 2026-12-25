// Bâtiments des quartiers, chargés autour du point regardé : une dalle de 2 km par fichier, montée bloc par bloc.
const BLOC = 300;

export async function quartiers({ lire, ajouter, construire, planter, jeter, tactile }) {
  const { cote, dalles } = await lire('quartiers/index.json').then((r) => r.json());
  const fichiers = new Map(dalles.map(([i, j]) => [i + ',' + j, { i, j, etat: 0 }])), blocs = new Map(), attente = [];
  /** Repère seulement où commence chaque bâtiment : le reste est lu quand le bloc approche. */
  function ranger(f, buf) {
    const v = new DataView(buf), n = v.getUint32(0, true), m = v.getUint32(4, true), X = f.i * cote, Y = f.j * cote; let o = 8;
    const bloc = (x, y) => { const i = Math.floor(x / BLOC), j = Math.floor(y / BLOC), k = f.i + ',' + f.j + ',' + i + ',' + j; return blocs.get(k) ?? blocs.set(k, { x: (i + .5) * BLOC, y: (j + .5) * BLOC, v, X, Y, bat: [], arbres: [] }).get(k); };
    for (let k = 0; k < n; k++) { bloc(X + v.getInt16(o + 6, true) / 10, Y + v.getInt16(o + 8, true) / 10).bat.push(o); o += 6 + v.getUint8(o + 4) * 4; }
    for (let k = 0; k < m; k++, o += 4) { const x = X + v.getInt16(o, true) / 10, y = Y + v.getInt16(o + 2, true) / 10; bloc(x, y).arbres.push([x, y]); }
  }
  function lireBatiment({ v, X, Y }, o) {
    const h = v.getUint16(o, true), c = v.getUint16(o + 2, true), n = v.getUint8(o + 4), osm = v.getUint8(o + 5), p = [];
    for (let i = 0, q = o + 6; i < n; i++, q += 4) p.push([X + v.getInt16(q, true) / 10, Y + v.getInt16(q + 2, true) / 10]);
    return ajouter(p, h || null, h ? (osm ? 0 : 3) : 1, (c >> 11) * 8.2 << 16 | (c >> 5 & 63) * 4.05 << 8 | (c & 31) * 8.2);
  }
  return {
    blocs,
    /** À chaque image : demande les dalles proches, monte des blocs pendant `budget` ms (au moins un). Vrai si la scène a changé. */
    suivre(x, y, d, budget = 12) {
      const max = tactile ? 1500 : 2400, r = d > 4500 ? 0 : Math.min(max, Math.max(900, d * 1.1)); let change = false;
      if (r) for (const f of fichiers.values()) if (!f.etat) {
        const dx = Math.max(f.i * cote - x, 0, x - (f.i + 1) * cote), dy = Math.max(f.j * cote - y, 0, y - (f.j + 1) * cote);
        if (Math.hypot(dx, dy) < r) { f.etat = 1; lire(`quartiers/${f.i}_${f.j}.bin`).then((q) => q.arrayBuffer()).then((b) => attente.push([f, b])).catch(() => setTimeout(() => { f.etat = 0; }, 5000)); }
      }
      if (attente.length) { ranger(...attente.shift()); return true; }
      const aFaire = [];
      for (const b of blocs.values()) {
        const e = Math.hypot(b.x - x, b.y - y);
        if (b.objets) { if (e > max * 1.5) { jeter(b.objets); b.objets = null; change = true; } } else if (e < r) aFaire.push([e, b]);
      }
      aFaire.sort((a, b) => a[0] - b[0]); const debut = performance.now();
      for (const [, b] of aFaire) {
        b.ids ??= b.bat.map((o) => lireBatiment(b, o)); b.objets = [construire(b.ids), planter(b.arbres)].filter(Boolean); change = true;
        if (performance.now() - debut > budget) break;
      }
      return change;
    },
  };
}
