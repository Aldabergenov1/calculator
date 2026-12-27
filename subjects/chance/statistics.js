// Figures of statistics: a sample under its histogram, likelihood, a pile of intervals, two bells with a threshold, two groups, a fan of lines.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isVector, number, show } from '../../engine/values.js';
import { column } from './cloud.js';
import { lawOf } from './exact.js';
import { ticks } from './continuous.js';
import { exact, needRandom, thrown } from './hist.js';
import { normalLaw, phiInverse, studentLaw } from './laws.js';
import { average, chosen, dataOf, variance } from './samples.js';
import { experiment, hash, manyOf, outcomes, seedOf, shownOf, uniform } from './trials.js';

export const box = (plane, a, b, y0, y1, fill, alpha) => plane.line([[a, y0], [a, y1], [b, y1], [b, y0]], { closed: true, fill, width: 0, alpha });
export const smooth = (value) => { const law = lawOf(needRandom(value)); if (!law || law.points) throw new Error(T`Нужна величина с плотностью, например exponential(1)`); return law; };
export const graph = (plane, f, color, width = 3) => { const [x0, x1] = plane.bounds, n = Math.ceil(plane.w / 1.5); plane.line(Array.from({ length: n + 1 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / n; return [x, f(x)]; }), { color, width }); };
/** The area under a graph from a to b. */
export const area = (plane, f, a, b, fill) => { const [x0, x1] = plane.bounds, from = Math.max(a, x0), to = Math.min(b, x1); if (to > from) plane.line([[from, 0], ...Array.from({ length: 161 }, (_, k) => { const x = from + ((to - from) * k) / 160; return [x, f(x)]; }), [to, 0]], { closed: true, fill, width: 0, alpha: 0.4 }); };

export const data = { // data(D): the numbers of the last experiment under the axis and their mean
  args: 1, color: thrown,
  make([list]) { if (!isVector(list) && !list?.many) throw new Error(T`Нужна выборка: sample(X, 20) или числа (3, 5, 4)`); return { list }; },
  draw(plane, { list }, { options, s }) {
    const n = isVector(list) ? 1 : shownOf({ options, s }, list);
    if (!n) return;
    const xs = isVector(list) ? list : outcomes(list, seedOf(options), n).at(-1), y = plane.at(0, plane.px([0, 0])[1] + 34)[1], m = average(xs);
    for (const x of xs) plane.dot([x, y], 4.5, thrown());
    plane.line([[m, y], [m, plane.at(0, plane.px([0, 0])[1] + 4)[1]]], { color: thrown(), width: 3 });
  },
};

export const likelihood = { // likelihood(exponential(x), D, r, 0, 3): the density for x = r over the data; the panel shows the likelihood for x from 0 to 3
  args: 5, bind: 'x', color: exact,
  make([model, list, c, from, to]) {
    const xs = dataOf(list), lawAt = (x) => { const law = lawOf(needRandom(model(x))); if (!law) throw new Error(T`Точный закон этой величины не посчитать`); return law; };
    if (!(number(from) < number(to))) throw new Error(T`Левый конец должен быть меньше правого`);
    const height = (law, x) => (law.points ? law.points.find((p) => Math.abs(p.x - x) < 1e-9)?.p ?? 0 : law.pdf(x)), log = (x) => { try { const law = lawAt(x); return xs.reduce((s, v) => s + Math.log(height(law, v)), 0); } catch { return -Infinity; } };
    const places = Array.from({ length: 241 }, (_, k) => from + ((to - from) * (k + 0.5)) / 241), logs = places.map(log), top = logs.reduce((best, v, k) => (v > logs[best] ? k : best), 0);
    let [a, b] = [places[Math.max(0, top - 1)], places[Math.min(240, top + 1)]]; // the top is found by thirds
    for (let k = 0; k < 60; k++) { const [p, q] = [a + (b - a) / 3, b - (b - a) / 3]; if (log(p) < log(q)) a = p; else b = q; }
    const best = (a + b) / 2;
    return { xs, c: number(c), law: lawAt(c), height, places, logs, best, now: log(c), peak: log(best) };
  },
  describe: ({ xs, now, peak, best }) => [T`правдоподобие составляет ${show(Math.exp(now - peak), 3)} от наибольшего`, xs.length > 1 ? T`логарифм правдоподобия ${show(now, 5)}, наибольший ${show(peak, 5)}` : T`наибольшее при ${show(best, 4)}`],
  draw(plane, { xs, law, height }) {
    if (law.points) for (const { x, p } of law.points) { if (p > 1e-7) box(plane, x - 0.4, x + 0.4, 0, p, exact(), xs.includes(x) ? 0.8 : 0.25); } else graph(plane, law.pdf, exact());
    for (const x of xs) { const h = height(law, x); plane.line([[x, 0], [x, h]], { color: thrown(), width: 3 }); plane.dot([x, 0], 5, thrown()); plane.dot([x, h], 4, thrown()); }
  },
};
export const likelihoodPanel = {
  label: 'Правдоподобие', title: 'Насколько хорошо каждый параметр объясняет данные', when: (items) => ofType(items, 'likelihood').length > 0,
  draw(plane, { items }) {
    const [shape] = ofType(items, 'likelihood');
    if (!shape) return { empty: T`Напиши likelihood(exponential(x), D, 1, 0, 3), и здесь появится правдоподобие.` };
    const { places, logs, peak, c, now, best } = shape, [from, to] = [places[0], places.at(-1)], scale = (1.12 * (to - from)) / plane.w;
    plane.view = { x: (from + to) / 2, y: 0.42, scale, tall: (scale * plane.h) / 1.4 };
    plane.axes();
    plane.line(places.map((x, k) => [x, Math.exp(logs[k] - peak)]), { color: exact(), width: 3 });
    plane.line([[c, 0], [c, Math.exp(now - peak)]], { color: thrown(), width: 3 }); plane.dot([c, Math.exp(now - peak)], 6, thrown());
    return { title: T`Доля от наибольшего правдоподобия, вершина при ${show(best, 4)}` };
  },
};

const ROWS = 60;
export const intervals = { // intervals(X, n, 0.95): sixty samples of n and an interval from each; with 0 at the end the normal factor is taken in place of Student's
  args: [3, 4], color: thrown,
  make([value, n, share, student = 1]) {
    const law = lawOf(needRandom(value));
    if (!law || !Number.isFinite(law.mean)) throw new Error(T`У этой величины нет среднего: хвосты слишком тяжёлые`);
    if (!Number.isInteger(number(n)) || n < 2 || n > 2000) throw new Error(T`Нужно целое число от ${2} до ${2000}`);
    if (!(number(share) > 0 && share < 1)) throw new Error(T`Доля лежит между 0 и 1`);
    const coin = law.points?.every(({ x }) => x === 0 || x === 1);
    return { value, n, share, law, coin, factor: student && !coin ? quantileOf(studentLaw(n - 1), (1 + share) / 2) : phiInverse((1 + share) / 2) };
  },
  /** The interval of the sample number k: [middle, half]. */
  one({ value, n, factor, coin }, seed, k) {
    const xs = Array.from({ length: n }, (_, j) => value.at(experiment(seed, k * 2003 + j + 1))), m = average(xs);
    return [m, factor * Math.sqrt((coin ? m * (1 - m) : variance(xs)) / n)];
  },
  describe(shape, item, scene, options) {
    const many = Math.min(2000, manyOf(options), Math.ceil(2e5 / shape.n)), seed = seedOf(options);
    let hit = 0;
    for (let k = 0; k < many; k++) { const [m, h] = intervals.one(shape, seed, k); hit += Math.abs(m - shape.law.mean) <= h; }
    return [T`накрыли правду ${show(hit / many, 3)}: ${hit} из ${many}`, T`множитель при ошибке среднего ${show(shape.factor, 4)}`];
  },
  draw(plane, shape, { options, s }) { pile(plane, s, (k) => { const [m, h] = intervals.one(shape, seedOf(options), k); return { from: m - h, to: m + h, middle: m, miss: Math.abs(m - shape.law.mean) > h }; }, shape.law.mean); },
};
/** A pile of intervals, one(k) gives { from, to, middle, miss, truth }; truth is one for all, or each has its own. */
export function pile(plane, s, one, truth) {
  const [, , y0, y1] = plane.bounds, count = Math.ceil(ROWS * s), step = (0.72 * (y1 - y0)) / ROWS, top = y1 - 0.09 * (y1 - y0);
  for (let k = 0; k < count; k++) {
    const it = one(k), y = top - k * step, color = it.miss ? colors.series[5] : thrown();
    plane.line([[it.from, y], [it.to, y]], { color, width: it.miss ? 4 : 2.5 }); plane.dot([it.middle, y], it.miss ? 4 : 2.5, color, null);
    if (truth === undefined) plane.dot([it.truth, y], 4, exact(), null);
  }
  if (truth !== undefined) plane.line([[truth, y0], [truth, y1]], { color: exact(), width: 3 });
  ticks(plane);
}
function quantileOf(law, q) { let [a, b] = [0, 1]; while (law.cdf(b) < q) b *= 2; for (let k = 0; k < 70; k++) { const m = (a + b) / 2; if (law.cdf(m) < q) a = m; else b = m; } return (a + b) / 2; }

export const errors = { // errors(X, Y, c): X if nothing is going on, Y if there is an effect, the threshold c
  args: 3, color: exact,
  make([zero, other, c]) { const [a, b] = [smooth(zero), smooth(other)]; return { a, b, c: number(c), handles: [{ arg: 2, at: [c, 0], value: (z) => z[0] }] }; },
  describe: ({ a, b, c }) => [T`ложная тревога: ${show(1 - a.cdf(c), 4)}`, T`пропуск: ${show(b.cdf(c), 4)}, мощность ${show(1 - b.cdf(c), 4)}`],
  draw(plane, { a, b, c }, { item }) {
    const [, , y0, y1] = plane.bounds, second = colors.series[2];
    area(plane, a.pdf, c, Infinity, exact()); area(plane, b.pdf, -Infinity, c, second);
    graph(plane, a.pdf, exact()); graph(plane, b.pdf, second);
    plane.line([[c, y0], [c, y1]], { width: 2, dash: [6, 5] });
  },
};

export const groups = { // groups(A, B): both groups and their means; while the labels are dealt, the colors change places
  args: 2, color: thrown,
  make([a, b]) { return { xs: dataOf(a), ys: dataOf(b) }; },
  describe: ({ xs, ys }) => T`средние ${show(average(xs), 4)} и ${show(average(ys), 4)}, разность ${show(average(xs) - average(ys), 4)}`,
  draw(plane, { xs, ys }, { options, s, items }) {
    const mixer = items.find((it) => it.shape?.value?.groups)?.shape.value, trial = shownOf({ options, s }), all = [...xs, ...ys], top = plane.at(0, 0.24 * plane.h)[1], low = plane.at(0, 0.36 * plane.h)[1];
    const first = new Set(mixer && trial && s < 1 ? chosen(all.length, xs.length, (j) => experiment(seedOf(options), trial).u(mixer.name, j)) : xs.map((_, k) => k)), means = [0, 1].map((side) => average(all.filter((_, k) => first.has(k) === !side))), tint = [thrown(), colors.series[2]];
    all.forEach((x, k) => { const side = first.has(k) ? 0 : 1; plane.dot([x, side ? low : top], 6, tint[side]); });
    means.forEach((m, side) => { const [x, y] = plane.px([m, side ? low : top]); plane.line([plane.at(x, y - 16), plane.at(x, y + 16)], { color: tint[side], width: 4 }); });
  },
};

/** Points x of a regression, evenly from -w to w. */
const placesOf = (n, w) => Array.from({ length: n }, (_, k) => -w + (2 * w * k) / (n - 1));
const NOISE = hash('noise');
/** One set of data around y = k x + b and the line fitted to it. */
function fitted({ k, b, s, xs, fine }, seed, trial) {
  const ys = xs.map((x, j) => k * x + b + s * phiInverse(uniform(seed, NOISE + j, trial))), my = average(ys), square = xs.reduce((q, x) => q + x * x, 0), slope = xs.reduce((q, x, j) => q + x * (ys[j] - my), 0) / (square + fine);
  return { ys, slope, start: my, noise: Math.sqrt(xs.reduce((q, x, j) => q + (ys[j] - my - slope * x) ** 2, 0) / (xs.length - 2)) };
}
export const fan = { // fan(0.5, 1, 1, 10, 3): data around y = 0.5 x + 1 with the noise 1, ten points for x from -3 to 3, and the lines fitted to them; a sixth number is the fine for a steep slope
  args: [5, 6], color: thrown,
  make([k, b, s, n, w, fine = 0]) {
    [k, b].forEach(number);
    if (!(number(s) > 0) || !(number(w) > 0)) throw new Error(T`Это число должно быть больше нуля`);
    if (!Number.isInteger(number(n)) || n < 3 || n > 200) throw new Error(T`Нужно целое число от ${3} до ${200}`);
    if (!(number(fine) >= 0)) throw new Error(T`Штраф не бывает отрицательным`);
    const xs = placesOf(n, w), square = xs.reduce((q, x) => q + x * x, 0);
    return { k, b, s, xs, fine, usual: (k * square) / (square + fine), sd: (s * Math.sqrt(square)) / (square + fine) };
  },
  describe(shape, item, scene, options) {
    const many = Math.min(1000, manyOf(options)), seed = seedOf(options), all = Array.from({ length: many }, (_, t) => fitted(shape, seed, t + 1).slope);
    if (shape.fine) return [T`наклон в среднем ${show(shape.usual, 4)}, отклонение ${show(shape.sd, 4)}`, T`средний квадрат ошибки: точно ${show(shape.sd ** 2 + (shape.usual - shape.k) ** 2, 4)}, в опытах ${show(average(all.map((x) => (x - shape.k) ** 2)), 3)}`];
    return [T`ошибка наклона: точно ${show(shape.sd, 4)}, в опытах ${show(Math.sqrt(variance(all)), 3)}`];
  },
  draw(plane, shape, { options, s }) {
    const [x0, x1] = plane.bounds, seed = seedOf(options), count = Math.max(1, Math.ceil(60 * s)), last = fitted(shape, seed, count);
    for (let t = 1; t < count; t++) { const f = fitted(shape, seed, t); plane.line([x0, x1].map((x) => [x, f.start + f.slope * x]), { color: thrown(), width: 1, alpha: 0.3 }); }
    plane.line([x0, x1].map((x) => [x, shape.k * x + shape.b]), { color: exact(), width: 3 });
    plane.line([x0, x1].map((x) => [x, last.start + last.slope * x]), { color: thrown(), width: 3 });
    shape.xs.forEach((x, j) => { plane.line([[x, last.ys[j]], [x, last.start + last.slope * x]], { color: colors.label, width: 1 }); plane.dot([x, last.ys[j]], 5, thrown()); });
  },
};
export const slopePanel = {
  label: 'Наклоны', title: 'Наклоны подобранных прямых', when: (items) => ofType(items, 'fan').length > 0,
  draw(plane, { items, options, s }) {
    const [shape] = ofType(items, 'fan');
    if (!shape) return { empty: T`Напиши fan(0.5, 1, 1, 10, 3), и здесь появятся наклоны.` };
    const many = Math.min(1000, manyOf(options)), all = Array.from({ length: Math.ceil(many * s) }, (_, t) => fitted(shape, seedOf(options), t + 1).slope);
    column(plane, all, normalLaw(shape.usual, shape.sd), options, { from: Math.min(shape.usual - 4 * shape.sd, -0.05), to: Math.max(shape.usual + 4 * shape.sd, shape.k + shape.sd, 0.05), line: shape.k });
    return { title: T`Наклоны ${all.length} прямых, настоящий ${show(shape.k, 3)}` };
  },
};
