// A network with one input and one output over the line: its graph, the bends, the distances to points and curves, and the line folded by it.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { kinks, oneToOne, tableOf, valueOf, worst } from './net.js';
import { lossOn } from './train.js';
import { ahead, back } from './wires.js';

const between = (net, from, to) => [from, ...kinks(net).filter((x) => x > from && x < to), to];
/** Inputs from 0 to 1 to which the network gives the same answer as to x. */
function twins(net, x) {
  const y = valueOf(net, x), xs = between(net, 0, 1), out = [];
  for (let k = 1; k < xs.length; k++) { const [p, q] = [valueOf(net, xs[k - 1]), valueOf(net, xs[k])], t = (y - p) / (q - p); if (p !== q && t >= -1e-9 && t < 1 - 1e-9) out.push(xs[k - 1] + t * (xs[k] - xs[k - 1])); }
  if (Math.abs(valueOf(net, 1) - y) < 1e-9) out.push(1);
  return out;
}
const sampled = (plane, f) => { const [x0, x1] = plane.bounds, n = Math.max(80, Math.round(plane.w / 2)); return Array.from({ length: n + 1 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / n; let y = NaN; try { y = f(x); } catch { /* a gap */ } return [x, y]; }); };

export const LINE_SHAPES = {
  curve: { args: 1, bind: 'x', color: back, make: ([g]) => ({ g }), draw(plane, { g }) { plane.line(sampled(plane, g), { color: back(), width: 3 }); } },
  graph: { // the broken line, with a ring at every bend; thin lines are the shares of the units
    args: [1, 2], color: ahead,
    make: ([f, each = 0]) => { oneToOne(f); return { f, each: Boolean(each) }; },
    describe: ({ f }) => [T`изломов ${kinks(f.net).length}`],
    draw(plane, { f, each }) {
      const { W, b, sizes } = f.net, [x0, x1] = plane.bounds, xs = between(f.net, x0, x1);
      if (each && sizes.length === 3) W[0].forEach(([w], j) => { const at = w ? -b[0][j] / w : x0, share = (x) => W[1][0][j] * Math.max(0, w * x + b[0][j]); plane.line([x0, ...(at > x0 && at < x1 ? [at] : []), x1].map((x) => [x, share(x)]), { color: colors.label, width: 1.3, alpha: 0.8 }); });
      plane.line(xs.map((x) => [x, valueOf(f.net, x)]), { color: ahead(), width: 3 });
      if (xs.length < 40) for (const x of xs.slice(1, -1)) plane.dot([x, valueOf(f.net, x)], 4.5, colors.paper, ahead(), 2);
    },
  },
  gaps: { // from every point to the graph
    args: 2, color: back, fixed: true,
    make([f, D]) { oneToOne(f); tableOf(D); return { f, D }; },
    describe: ({ f, D }) => [T`средний квадрат ошибки ${show(lossOn(f.net, D.m), 4)}`],
    under(plane, { f, D }) { for (const [x, y] of D.m) plane.line([[x, y], [x, valueOf(f.net, x)]], { color: back(), width: 2 }); },
  },
  off: { // the difference between a curve and the graph from 0 to 1, stretched so that it can be seen
    args: 3, bind: 'x', color: back,
    make([g, f, k]) { oneToOne(f); number(k); return { g, f, k }; },
    describe: ({ g, f, k }) => [T`наибольшее отличие от 0 до 1: ${show(worst(g, f.net), 3)}, на картинке увеличено в ${show(k, 3)}`],
    draw(plane, { g, f, k }) { const line = Array.from({ length: 1025 }, (_, n) => [n / 1024, k * (g(n / 1024) - valueOf(f.net, n / 1024))]); plane.line([[0, 0], ...line, [1, 0]], { color: back(), width: 1.6, fill: back(), closed: true, alpha: 0.55 }); },
  },
  glued: { // all inputs from 0 to 1 that the network does not tell from x
    args: 2, color: ahead,
    make([f, x]) { oneToOne(f); if (!(number(x) >= 0 && x <= 1)) throw new Error(T`Вход здесь от 0 до 1`); return { f, x }; },
    describe: ({ f, x }) => [T`с тем же ответом входов ${twins(f.net, x).length}`],
    over(plane, { f, x }) { const y = valueOf(f.net, x), all = twins(f.net, x); plane.line([[0, y], [1, y]], { color: colors.label, width: 1.4, dash: [5, 5] }); for (const at of all) { plane.line([[at, 0], [at, y]], { color: ahead(), width: 1, alpha: 0.5 }); plane.dot([at, y], all.length > 16 ? 3.2 : 5, ahead()); } plane.dot([x, y], 7, colors.ink); },
  },
};

/** The segment from 0 to 1 as a ribbon laid along the axis of answers: where the graph turns, the ribbon is folded. */
export const ribbonPanel = {
  label: 'Лента', title: 'Отрезок входов, сложенный сетью: каждая точка лежит над своим ответом', when: (items) => ofType(items, 'glued').length > 0,
  draw(plane, { items, s }) {
    const [shape] = ofType(items, 'glued');
    if (!shape) return { empty: T`Напиши glued(f, 0.3), и здесь появится отрезок, который сложила сеть.` };
    const { net } = shape.f, xs = between(net, 0, 1), rise = 0.62 / Math.max(xs.length - 1, 1), ys = xs.map((x) => valueOf(net, x)), least = Math.min(0, ...ys), most = Math.max(1, ...ys);
    plane.view = { x: (least + most) / 2, y: 0.28, scale: (1.16 * (most - least)) / plane.w, tall: (plane.h * 1.16 * (most - least)) / plane.w / 0.95 };
    const place = (x) => { let k = 1; while (k < xs.length - 1 && x > xs[k]) k++; const t = (x - xs[k - 1]) / (xs[k] - xs[k - 1]), y = valueOf(net, x); return [x + s * (y - x), s * rise * (k - 1 + t)]; };
    plane.line([[least, -0.06], [most, -0.06]], { color: colors.axis, width: 1 });
    for (const v of [0, 1]) { plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'top'; const [x, y] = plane.px([v, -0.08]); plane.write(String(v), x, y); }
    const y = valueOf(net, shape.x); if (s === 1) plane.line([[y, -0.06], [y, 0.66]], { color: colors.label, width: 1.2, dash: [4, 4] });
    plane.line(xs.map((x) => place(x)), { color: ahead(), width: xs.length > 20 ? 1.6 : 3 });
    for (const x of twins(net, shape.x)) plane.dot(place(x), xs.length > 16 ? 2.6 : 4.5, ahead());
    plane.dot(place(shape.x), 6, colors.ink);
    return { title: T`Слоёв ленты ${xs.length - 1}` };
  },
};
