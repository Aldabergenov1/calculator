// Figures for continuous values: reading the cdf from y to x, buses on a line of time, strips under a density and their images.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { niceStep } from '../../engine/plane.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { lawOf } from './exact.js';
import { exact, needRandom, thrown } from './hist.js';
import { hash, manyOf, outcomes, seedOf, shownOf, uniform } from './trials.js';

const smooth = (value) => { const law = lawOf(needRandom(value)); if (!law || law.points) throw new Error(T`Нужна величина с плотностью, например exponential(1)`); return law; };
const box = (plane, a, b, y0, y1, fill, alpha) => plane.line([[a, y0], [a, y1], [b, y1], [b, y0]], { closed: true, fill, width: 0, alpha });

export const pull = { // pull(X): a uniform number on the axis y goes sideways to the graph of the cdf and falls on the axis x
  args: 1, color: thrown,
  make([value]) { return { value, law: smooth(value) }; },
  draw(plane, { value, law }, { options, s }) {
    const n = Math.min(3000, shownOf({ options, s }, value)), xs = outcomes(value, seedOf(options), n), [x0, x1, y0] = plane.bounds, w = (x1 - x0) / 44, columns = new Map(), rows = Array(10).fill(0);
    for (const x of xs) { const k = Math.floor(x / w); columns.set(k, (columns.get(k) || 0) + 1); rows[Math.min(9, Math.floor(10 * law.cdf(x)))]++; }
    const deep = 0.85 * -y0, top = Math.max(...Array.from({ length: 200 }, (_, k) => law.pdf(x0 + ((x1 - x0) * k) / 199)).filter(Number.isFinite)); // the columns hang down from the axis, the density takes most of the room
    for (const [k, c] of columns) box(plane, k * w, (k + 0.9) * w, 0, -deep * Math.min(1.1, c / n / w / top), thrown(), 0.5);
    rows.forEach((c, k) => { if (n) box(plane, 0, -0.09 * (x1 - x0) * (c / n) * 10, k / 10 + 0.005, (k + 1) / 10 - 0.005, thrown(), 0.5); });
    if (options.exact) plane.line(Array.from({ length: 240 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / 239; return [x, -deep * Math.min(1.1, law.pdf(x) / top)]; }), { color: exact(), width: 2.5 });
    for (let k = Math.max(0, n - 12); k < n; k++) { const u = law.cdf(xs[k]), last = k === n - 1; plane.line([[0, u], [xs[k], u], [xs[k], 0]], { color: thrown(), width: last ? 3 : 1, alpha: last ? 1 : 0.4 }); plane.dot([0, u], last ? 5 : 3, thrown()); plane.dot([xs[k], 0], last ? 5 : 3, thrown()); }
    plane.line(Array.from({ length: 400 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / 399; return [x, law.cdf(x)]; }), { width: 3 });
  },
};

const BUS = hash('bus');
/** Buses of one experiment on the segment from -reach to reach, with exponential gaps on both sides of zero: that is how they look to one who comes at a random time. */
function buses(r, seed, trial, reach) {
  const side = (first) => { const out = []; for (let t = 0, k = first; t < reach && k < 2000; k += 2) { t -= Math.log(uniform(seed, BUS + k, trial)) / r; out.push(t); } return out; };
  return { after: side(0), before: side(1).map((t) => -t) };
}
/** Numbers of the axis x at the bottom, for figures where y means nothing. */
export function ticks(plane) {
  const [x0, x1] = plane.bounds, mark = niceStep(plane.view.scale);
  plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle';
  for (let k = Math.ceil(x0 / mark); k * mark <= x1; k++) plane.write(show(k * mark, 4), plane.px([k * mark, 0])[0], plane.h - 66);
}
export const stop = { // stop(r): buses come at random moments, r of them in a unit of time; you come at the moment 0
  args: 1, color: thrown,
  make([r]) { if (!(number(r) > 0) || r > 20) throw new Error(T`Это число должно быть больше нуля и не больше 20`); return { r }; },
  describe({ r }, item, scene, options) {
    const n = manyOf(options), seed = seedOf(options);
    let wait = 0, gap = 0;
    for (let t = 1; t <= n; t++) { const { after, before } = buses(r, seed, t, 0.001); wait += after[0]; gap += after[0] - before[0]; }
    return [T`промежуток, в который ты попал, в опытах ${show(gap / n, 4)}, между автобусами в среднем ${show(1 / r, 4)}`, T`ждать в опытах ${show(wait / n, 4)}`];
  },
  draw(plane, { r }, { options, s }) {
    const [x0, x1, y0, y1] = plane.bounds, reach = Math.max(-x0, x1), lines = 14, first = Math.max(0, shownOf({ options, s }) - 1), step = (y1 - y0) / (lines + 3), ends = [];
    for (let k = 0; k < Math.min(lines, first + 1); k++) {
      const y = y1 - (k + 1.7) * step, { after, before } = buses(r, seedOf(options), first + 1 - k, reach);
      plane.line([[x0, y], [x1, y]], { color: colors.grid, width: 1 });
      plane.line([[before[0], y], [after[0], y]], { color: thrown(), width: 6, alpha: 0.55 });
      for (const t of [...before, ...after]) plane.dot([t, y], 4, thrown());
      ends.push(after[0]);
    }
    plane.line([[0, y0], [0, y1]], { color: exact(), width: 2.5 });
    ticks(plane);
  },
};

export const strips = { // strips(f, X, 12, c): the density of X in strips, the panel shows where f takes them; the strip over c is marked
  args: [3, 4], bind: 'x', color: exact,
  make([f, value, n, c]) {
    const law = smooth(value), count = Math.max(1, Math.min(60, Math.floor(number(n)))), [from, to] = law.range, h = (to - from) / count;
    const list = Array.from({ length: count }, (_, k) => { const [a, b] = [from + k * h, from + (k + 1) * h], p = law.cdf(b) - law.cdf(a), ends = [f(a), f(b)].sort((x, y) => x - y); return { a, b, p, height: p / h, ends, tall: p / Math.max(1e-9, ends[1] - ends[0]), marked: c !== undefined && c >= a && c < b }; });
    if (!list.every(({ ends }) => ends.every(Number.isFinite))) throw new Error(T`В этой точке функция не определена`);
    return { f, law, value, list, ...(c !== undefined && { handles: [{ arg: 3, at: [c, law.pdf(c)], value: (z) => Math.max(from, Math.min(to - 1e-9, z[0])) }] }) };
  },
  describe({ list }) { const m = list.find((x) => x.marked); return m ? [T`полоска: ширина ${show(m.b - m.a, 3)} → ${show(m.ends[1] - m.ends[0], 3)}, высота ${show(m.height, 3)} → ${show(m.tall, 3)}`, T`вероятность та же: ${show(m.p, 3)}`] : []; },
  draw(plane, { law, list }) {
    for (const { a, b, height, marked } of list) { box(plane, a, b, 0, height, exact(), marked ? 0.85 : 0.35); plane.line([[a, 0], [a, height], [b, height], [b, 0]], { color: exact(), width: 1 }); }
    const [x0, x1] = plane.bounds;
    plane.line(Array.from({ length: 400 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / 399; return [x, law.pdf(x)]; }), { width: 2 });
  },
};

export const imagePanel = {
  label: 'После функции', title: 'Те же полоски после функции: площадь каждой прежняя',
  when: (items) => ofType(items, 'strips').length > 0,
  draw(plane, { items, main }) {
    const [shape] = ofType(items, 'strips');
    if (!shape) return { empty: T`Напиши strips(x^2, X, 12), и здесь появятся полоски после функции.` };
    plane.view = { ...main.view };
    plane.axes();
    for (const { ends: [a, b], tall, marked } of shape.list) { box(plane, a, b, 0, tall, exact(), marked ? 0.85 : 0.35); plane.line([[a, 0], [a, tall], [b, tall], [b, 0]], { color: exact(), width: 1 }); }
    return { title: T`Площадь каждой полоски осталась прежней` };
  },
};

/** The number with the share q of the law to the left of it. */
export function quantile(value, q) {
  if (!(number(q) > 0 && q < 1)) throw new Error(T`Доля лежит между 0 и 1`);
  const law = lawOf(needRandom(value));
  if (!law) throw new Error(T`Точный закон этой величины не посчитать`);
  if (law.points) { let s = 0; for (const { x, p } of law.points) if ((s += p) >= q - 1e-12) return x; return law.points.at(-1).x; }
  let [a, b] = [law.pick(q / 2, 1 - q / 2), law.pick((1 + q) / 2, (1 - q) / 2)]; // the quick inverse is rough, so it is only a beginning
  while (law.cdf(a) > q) a -= b - a; while (law.cdf(b) < q) b += b - a;
  for (let k = 0; k < 70; k++) { const m = (a + b) / 2; if (law.cdf(m) < q) a = m; else b = m; }
  return (a + b) / 2;
}
