// A network with two inputs over the plane: pieces where it is one linear function, and the boundary between two answers.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { show } from '../../engine/values.js';
import { drawScore } from '../learn/regions.js';
import { afford, hand, piecesOfPlane, quickly, twoToOne, valueOf } from './net.js';
import { isClasses, wrongOn } from './train.js';
import { ahead } from './wires.js';

const STEP = 5, WORLD = 4, GRID = 240;
const kept = new WeakMap();
/** Different sets of units that are on somewhere in the square |x|, |y| < 4. Pieces thinner than a cell of the grid are missed. */
export function patterns(net) {
  if (kept.has(net)) return kept.get(net);
  const all = new Set(), run = quickly(net), n = hand.quick ? GRID / 3 : GRID;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { run.at(WORLD * ((2 * i + 1) / n - 1), WORLD * ((2 * j + 1) / n - 1)); all.add(run.key()); }
  if (!hand.quick) kept.set(net, all.size);
  return all.size;
}
const hash = (key) => { const h = key % 2 ** 32; return (h ^ (h >>> 7)) >>> 0; };

export const PLANE_SHAPES = {
  regions: { // every piece has a tint of its own, dark lines are where units switch on
    args: 1, color: ahead, fixed: true,
    make([f]) { twoToOne(f); afford(f.length, 4000); return { f }; },
    describe: ({ f }) => (f.net.sizes.length === 3 ? [T`кусков на всей плоскости ${piecesOfPlane(f.net)}`] : [T`разных наборов узлов в квадрате 8 × 8: ${patterns(f.net)}`]),
    under(plane, { f }) {
      const { net } = f, { ctx } = plane, step = plane.rough ? 2 * STEP : STEP, run = quickly(net), nx = Math.ceil(plane.w / step), ny = Math.ceil(plane.h / step), tint = (s) => colors.series[2 + (hash(s) % 6)];
      ctx.save();
      for (let j = 0; j < ny; j++) for (let i = 0, from = 0, last = null; i <= nx; i++) {
        if (i < nx) run.at(...plane.at((i + 0.5) * step, (j + 0.5) * step));
        const s = i < nx ? run.key() : null;
        if (s === last) continue;
        if (last !== null) { ctx.globalAlpha = (0.1 + 0.05 * (hash(last) % 4)) * plane.fade; ctx.fillStyle = tint(last); ctx.fillRect(from * step, j * step, (i - from) * step, step); }
        from = i; last = s;
      }
      ctx.restore();
    },
    draw(plane, { f }) {
      const { net } = f, [x0, x1, y0, y1] = plane.bounds, far = 2 * Math.hypot(x1 - x0, y1 - y0) + Math.hypot(plane.view.x, plane.view.y);
      net.W[0].forEach(([p, q], j) => { const l = Math.hypot(p, q); if (!l) return; const c = [(-p * net.b[0][j]) / l ** 2, (-q * net.b[0][j]) / l ** 2], d = [(-q * far) / l, (p * far) / l]; plane.line([[c[0] - d[0], c[1] - d[1]], [c[0] + d[0], c[1] + d[1]]], { color: colors.ink, width: 1.6 }); });
      const run = quickly(net), seen = []; // drawScore asks about the same points in the same order for every unit
      for (let c = net.sizes[1]; c < run.count; c++) { let nth = 0; drawScore(plane, (x, y) => (seen[nth++] ??= run.at(x, y).slice())[c], { color: colors.ink, tint: 0, width: 1.1, alpha: 0.75 }); }
    },
  },
  border: { // where the output is above zero, and the boundary
    args: [1, 2], color: ahead, fixed: true,
    make([f, D = null]) { twoToOne(f); if (D && !isClasses(D)) throw new Error(T`Нужны точки двух классов: rings(60)`); return { f, D }; },
    describe: ({ f, D }) => (D ? [T`ошибок на точках ${wrongOn(f.net, D.m)} из ${D.m.length}`] : []),
    draw(plane, { f }) { drawScore(plane, (x, y) => valueOf(f.net, x, y), { color: ahead(), tint: 0.14, width: 3 }); },
  },
};
/** Points of two classes: a circle and a cross, the wrong ones are ringed. */
export function drawClasses(plane, rows) {
  const r = rows.length > 60 ? 3.6 : 5;
  for (const [x, y, c] of rows) if (c > 0) plane.dot([x, y], r, colors.paper, colors.ink, 1.8); else { const [a, b] = plane.px([x, y]), at = (i, j) => plane.at(a + i * r, b + j * r); plane.line([at(-1, -1), at(1, 1), null, at(-1, 1), at(1, -1)], { color: colors.ink, width: 2 }); }
}
export const outputAt = (f, z) => show(valueOf(f.net, ...z), 3);
