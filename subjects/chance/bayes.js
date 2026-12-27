// Figures of Bayesian statistics: hypotheses weighed by data, a curve of opinion, credible intervals, bets of two models, groups pulled together,
// a mixture taken apart by the EM algorithm and the walk of Metropolis. Orange is what is computed exactly, blue is data and experiments.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isHidden, isNumber, isVector, number, show } from '../../engine/values.js';
import { ticks } from './continuous.js';
import { lawOf } from './exact.js';
import { exact, needRandom, thrown } from './hist.js';
import { betaPart, betaLaw, binomialLaw, invert, phiInverse } from './laws.js';
import { dataOf } from './samples.js';
import { area, box, graph, pile, smooth } from './statistics.js';
import { hash, manyOf, outcomes, seedOf, shownOf, uniform } from './trials.js';

const wrong = (text) => { throw new Error(text); };
const whole = (x, from, to) => { if (!Number.isInteger(number(x)) || x < from || x > to) wrong(T`Нужно целое число от ${from} до ${to}`); return x; };
const above = (x) => { if (!(number(x) > 0)) wrong(T`Это число должно быть больше нуля`); return x; };
const order = (a, b) => { if (!(number(a) < number(b))) wrong(T`Левый конец должен быть меньше правого`); };
const normal = (seed, name, trial) => phiInverse(uniform(seed, name, trial));
const list = (xs) => xs.map((x) => show(x, 3)).join(', ');
const bell = (x, m, s) => Math.exp(-(((x - m) / s) ** 2) / 2) / (s * Math.sqrt(2 * Math.PI));

export const weigh = { // weigh((1, 1, 1), (0.03, 0.16, 0.41)): weights of hypotheses and the probability of the data for each of them
  args: 2, color: exact,
  make([before, fits]) {
    if (!isVector(before) || !isVector(fits) || before.length !== fits.length || before.length > 12) wrong(T`Нужны два набора одной длины: веса гипотез и вероятности данных, например (1, 1, 1), (0.1, 0.2, 0.4)`);
    if ([...before, ...fits].some((x) => !(x >= 0))) wrong(T`Веса и вероятности не бывают отрицательными`);
    const sum = before.reduce((a, b) => a + b, 0), prior = before.map((w) => w / sum), product = prior.map((w, k) => w * fits[k]), all = product.reduce((a, b) => a + b, 0);
    if (!(all > 0)) wrong(T`Ни одна гипотеза не допускает таких данных`);
    return { prior, product, all, after: product.map((p) => p / all) };
  },
  describe: ({ after, all }) => [T`после данных: ${list(after)}`, T`вероятность данных в среднем по гипотезам ${show(all, 4)}`],
  draw(plane, { prior, product, all }, { s }) {
    const shrink = Math.min(1, 2 * s), grow = Math.max(0, 2 * s - 1), scale = 1 + (1 / all - 1) * grow; // first times the likelihood, then all by one factor
    prior.forEach((w, k) => {
      const h = (w + (product[k] - w) * shrink) * scale, x = k + 1;
      box(plane, x - 0.35, x + 0.35, 0, h, exact(), 0.6);
      plane.line([[x - 0.35, 0], [x - 0.35, w], [x + 0.35, w], [x + 0.35, 0]], { color: colors.label, width: 1.5, dash: [5, 4] });
      const [px, py] = plane.px([x, h]); plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle'; plane.write(show(h, 3), px, py - 12);
    });
  },
};

const CELLS = 400;
export const update = { // update(coin(x), (1, 0, 1), beta(1, 1), 0, 1): what is known about x before the data and after them
  args: 5, bind: 'x', color: exact,
  make([model, data, prior, from, to]) {
    order(from, to);
    const start = smooth(prior), h = (to - from) / CELLS, places = Array.from({ length: CELLS }, (_, k) => from + (k + 0.5) * h);
    const heights = places.map((x) => { let law; try { law = lawOf(needRandom(model(x))); } catch { return () => 0; } if (!law) wrong(T`Точный закон этой величины не посчитать`); if (!law.points) return law.pdf; const map = new Map(law.points.map(({ x: v, p }) => [+v.toPrecision(12), p])); return (v) => map.get(+v.toPrecision(12)) ?? 0; });
    const point = (() => { try { return Boolean(lawOf(model(places[CELLS >> 1])).points); } catch { return true; } })();
    if (!isHidden(data)) dataOf(data);
    const before = places.map(start.pdf), shape = { data, places, heights, before, start, h, point, from, to };
    if (!isHidden(data)) state(shape, dataOf(data), 1);
    return shape;
  },
  describe(shape, item, scene, options) {
    const xs = numbersOf(shape, options), { mean, sd, top } = state(shape, xs, 1);
    return [T`после данных: среднее ${show(mean, 4)}, отклонение ${show(sd, 3)}, вершина ${show(top, 4)}`, ...(isHidden(shape.data) ? [T`данных ${xs.length}, их сумма ${show(xs.reduce((a, b) => a + b, 0), 4)}`] : [])];
  },
  draw(plane, shape, { options, s }) {
    const xs = numbersOf(shape, options), { after, fit } = state(shape, xs, s), { places, before, h } = shape, row = (ys) => places.map((x, k) => [x, ys[k] < 1e5 ? ys[k] : null]);
    plane.line(row(before), { color: colors.series[2], width: 2.5 });
    if (s > 0) plane.line(row(fit), { color: thrown(), width: 2, dash: [6, 5] });
    plane.line([[places[0] - h / 2, 0], ...row(after), [places.at(-1) + h / 2, 0]], { closed: true, fill: exact(), width: 0, alpha: 0.2 });
    plane.line(row(after), { color: exact(), width: 3.5 });
    if (!shape.point) { const y = plane.at(0, plane.px([0, 0])[1] + 34)[1]; xs.slice(0, Math.ceil(s * xs.length)).forEach((x) => plane.dot([x, y], 4.5, thrown())); }
  },
};
const numbersOf = ({ data }, options) => (isHidden(data) ? [outcomes(data, seedOf(options), 1)[0]].flat() : dataOf(data));
/** The curves when the share s of the data has come: the last number comes in gradually, as its likelihood to a power below one. */
function state(shape, xs, s) {
  const { places, heights, before, h } = shape, whole = s * xs.length, counts = new Map(); // equal numbers go together: 400 tosses are only two different numbers
  xs.forEach((x, j) => { const w = Math.min(1, whole - j); if (w > 0) counts.set(x, (counts.get(x) || 0) + w); });
  const logs = places.map((_, k) => { let sum = 0; for (const [x, w] of counts) sum += w * Math.log(heights[k](x)); return sum; });
  const peak = Math.max(...logs);
  if (peak === -Infinity) wrong(T`Такие данные невозможны ни при каком значении параметра`);
  const level = (ys) => { const sum = ys.reduce((a, b) => a + b, 0) * h; if (!(sum > 0)) wrong(T`Такие данные невозможны ни при каком значении параметра`); return ys.map((y) => y / sum); };
  const fit = level(logs.map((l) => Math.exp(l - peak))), after = level(logs.map((l, k) => Math.exp(l - peak) * before[k])), mean = after.reduce((sum, y, k) => sum + y * places[k], 0) * h;
  const best = after.reduce((b, y, k) => (y > after[b] ? k : b), 0), [l, m, r] = [after[best - 1] ?? 0, after[best], after[best + 1] ?? 0], bend = l - 2 * m + r; // the top of a parabola through three places
  return { fit, after, mean, sd: Math.sqrt(after.reduce((sum, y, k) => sum + y * (places[k] - mean) ** 2, 0) * h), top: best === 0 ? shape.from : best === CELLS - 1 ? shape.to : places[best] + (bend < 0 ? (0.5 * (l - r) * h) / bend : 0) };
}

/** Where the density is the highest. */
function topOf(law) {
  const [a, b] = law.range, n = 2000, at = (k) => a + ((b - a) * (k + 0.5)) / n;
  let best = 0;
  for (let k = 1; k < n; k++) if (law.pdf(at(k)) > law.pdf(at(best))) best = k;
  let [l, r] = [at(best - 1), at(best + 1)];
  for (let k = 0; k < 60; k++) { const [p, q] = [l + (r - l) / 3, r - (r - l) / 3]; if (law.pdf(p) < law.pdf(q)) l = p; else r = q; }
  return Math.min(b, Math.max(a, (l + r) / 2));
}
export const marks = { // marks(beta(3, 9)): the top, the median and the mean of one curve
  args: 1, color: exact,
  make([value]) { const law = smooth(value); if (!Number.isFinite(law.mean)) wrong(T`У этой величины нет среднего: хвосты слишком тяжёлые`); return { law, places: [topOf(law), invert(law.cdf, law.range, 0.5), law.mean] }; },
  describe: ({ places: [top, middle, mean] }) => T`вершина ${show(top, 4)}, медиана ${show(middle, 4)}, среднее ${show(mean, 4)}`,
  draw(plane, { law, places }) {
    area(plane, law.pdf, -Infinity, Infinity, exact()); graph(plane, law.pdf, exact());
    [T`вершина`, T`медиана`, T`среднее`].forEach((name, k) => {
      const x = places[k], color = colors.series[k + 2], [px, py] = plane.px([x, 0]);
      plane.line([[x, 0], [x, law.pdf(x)]], { color, width: 3 }); plane.dot([x, 0], 5, color);
      plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle'; plane.write(name, px + 8, py + 46 + 17 * k); plane.line([plane.at(px, py), plane.at(px, py + 46 + 17 * k)], { color, width: 1.5 });
    });
  },
};

const PAIR = [hash('credible p'), hash('credible k')], ends = new Map();
/** The middle share q of beta(a, b). */
function middleOf(a, b, q) { const key = `${a} ${b} ${q}`; if (!ends.has(key)) ends.set(key, [(1 - q) / 2, (1 + q) / 2].map((u) => invert((x) => betaPart(a, b, x), [0, 1], u))); return ends.get(key); }
export const credible = { // credible(20, 0.95, 1, 1): twenty tosses of a coin with p thrown from beta(1, 1) and the interval after them; a fifth number is a fixed p
  args: [4, 5], color: thrown,
  make([n, share, a, b, p]) {
    whole(n, 1, 2000); above(a); above(b);
    if (!(number(share) > 0 && share < 1)) wrong(T`Доля лежит между 0 и 1`);
    if (p !== undefined && !(number(p) >= 0 && p <= 1)) wrong(T`Вероятность лежит от 0 до 1`);
    return { n, share, a, b, p, law: betaLaw(a, b), counts: new Map() };
  },
  one(shape, seed, k) {
    const { n, share, a, b, p, law, counts } = shape, truth = p ?? law.pick(uniform(seed, PAIR[0], k + 1)), u = uniform(seed, PAIR[1], k + 1);
    if (p !== undefined && !counts.has(p)) counts.set(p, binomialLaw(n, p));
    const good = (counts.get(p) ?? binomialLaw(n, truth)).pick(u), [from, to] = middleOf(a + good, b + n - good, share);
    return { from, to, middle: (a + good) / (a + b + n), truth, miss: truth < from || truth > to };
  },
  describe(shape, item, scene, options) {
    const many = Math.min(2000, manyOf(options)), seed = seedOf(options);
    let hit = 0;
    for (let k = 0; k < many; k++) hit += !credible.one(shape, seed, k).miss;
    return T`накрыли правду ${show(hit / many, 3)}: ${hit} из ${many}`;
  },
  draw(plane, shape, { options, s }) { pile(plane, s, (k) => credible.one(shape, seedOf(options), k), shape.p); },
};

export const bets = { // bets(binomial(100, 0.5), binomial(100, Q), 60): what two models have put on every result, and on the one that has happened
  args: 3, color: exact,
  make([one, two, seen]) {
    const laws = [one, two].map((v) => lawOf(needRandom(v)));
    if (laws.some((l) => !l?.points)) wrong(T`Сравниваются величины с отдельными значениями, например binomial(10, 0.5)`);
    const [p, q] = laws.map((l) => l.points.find(({ x }) => Math.abs(x - number(seen)) < 1e-9)?.p ?? 0);
    return { laws, seen, p, q, handles: [{ arg: 2, at: [seen, 0], value: (z) => Math.round(z[0]) }] };
  },
  describe: ({ p, q }) => [T`ставки на увиденное: ${show(p, 4)} и ${show(q, 4)}`, T`первая к второй: ${q > 0 ? show(p / q, 4) : '∞'}`],
  draw(plane, { laws, seen, p, q }) {
    laws.forEach(({ points }, k) => { for (const { x, p: h } of points) if (h > 1e-7) box(plane, x - 0.4, x + 0.4, 0, h, k ? colors.series[2] : exact(), x === seen ? 0.75 : 0.28); });
    plane.line([[seen, 0], [seen, Math.max(p, q)]], { color: thrown(), width: 2, dash: [5, 4] });
  },
};

const GROUPS = Array.from({ length: 24 }, (_, k) => Math.round(4 * 1.2 ** k)), HOME = hash('group'), CLASS = hash('class');
export const shrink = { // shrink(500, 20, 100): 24 groups of 4 to 265 people, their true means are spread by 20 around 500, one person by 100
  args: 3, color: thrown,
  make([m, t, s]) { number(m); above(t); above(s); return { m, t, s }; },
  /** World number trial: true means, means of the data and the latter pulled to the center. */
  world({ m, t, s }, seed, trial) {
    return GROUPS.map((n, k) => { const truth = m + t * normal(seed, HOME + k, trial), raw = truth + (s / Math.sqrt(n)) * normal(seed, CLASS + k, trial), w = t ** 2 / (t ** 2 + s ** 2 / n); return { n, truth, raw, near: m + w * (raw - m) }; });
  },
  describe(shape, item, scene, options) {
    const seed = seedOf(options), error = (all, key) => all.reduce((sum, g) => sum + (g[key] - g.truth) ** 2, 0) / all.length, many = Array.from({ length: 300 }, (_, t) => shrink.world(shape, seed, t + 1)), usual = (key) => many.reduce((sum, w) => sum + error(w, key), 0) / many.length;
    return [T`средний квадрат ошибки: ${show(error(many[0], 'raw'), 4)}, после стягивания ${show(error(many[0], 'near'), 4)}`, T`то же в среднем по 300 опытам: ${show(usual('raw'), 4)} и ${show(usual('near'), 4)}`];
  },
  draw(plane, shape, { options, s }) {
    const [x0, , y0, y1] = plane.bounds, step = (0.76 * (y1 - y0)) / GROUPS.length, top = y1 - 0.07 * (y1 - y0);
    plane.line([[shape.m, y0], [shape.m, y1]], { color: colors.label, width: 1.5, dash: [6, 5] });
    shrink.world(shape, seedOf(options), 1).forEach(({ n, truth, raw, near }, k) => {
      const y = top - k * step, x = raw + (near - raw) * s, [, py] = plane.px([x0, y]);
      plane.line([[raw, y], [x, y]], { color: thrown(), width: 2, alpha: 0.5 });
      plane.line([plane.at(plane.px([truth, y])[0], py - 7), plane.at(plane.px([truth, y])[0], py + 7)], { color: exact(), width: 3 });
      plane.dot([raw, y], 3, thrown()); plane.dot([x, y], 6, s > 0 ? colors.series[2] : thrown());
      plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle'; if (k % 3 === 0) plane.write(`n = ${n}`, 8, py);
    });
    ticks(plane);
  },
};

const POINTS = 150, CLUMP = hash('clump'), PLACE = hash('place');
export const em = { // em((0, 5), (1, 2), 20): points from clumps around 0 and 5, bells that start at 1 and 2, twenty steps of the algorithm
  args: 3, color: exact,
  make([truth, start, steps]) {
    if (!isVector(truth) || !isVector(start) || truth.length > 4 || start.length > 4) wrong(T`Нужны центры сгустков и начальные центры колоколов, например (0, 5), (1, 2)`);
    [...truth, ...start].forEach(number); whole(steps, 0, 200);
    return { truth, start, steps, kept: new Map() };
  },
  /** All steps for one seed: [{ bells: [{ w, m, s }], log }], and the points. */
  road(shape, seed) {
    if (!shape.kept.has(seed)) {
      const { truth, start, steps } = shape, xs = Array.from({ length: POINTS }, (_, k) => truth[Math.floor(truth.length * uniform(seed, CLUMP, k + 1))] + normal(seed, PLACE, k + 1));
      let bells = start.map((m) => ({ w: 1 / start.length, m, s: 1.5 }));
      const road = [{ bells, log: logOf(xs, bells) }];
      for (let k = 0; k < steps; k++) {
        const shares = xs.map((x) => sharesOf(bells, x));
        bells = bells.map((b, j) => { const n = shares.reduce((sum, r) => sum + r[j], 0), m = shares.reduce((sum, r, i) => sum + r[j] * xs[i], 0) / n, v = shares.reduce((sum, r, i) => sum + r[j] * (xs[i] - m) ** 2, 0) / n; return n > 1e-9 ? { w: n / POINTS, m, s: Math.max(0.05, Math.sqrt(v)) } : b; });
        road.push({ bells, log: logOf(xs, bells) });
      }
      shape.kept.set(seed, { xs, road });
    }
    return shape.kept.get(seed);
  },
  describe(shape, item, scene, options) {
    const { road } = em.road(shape, seedOf(options)), { bells, log } = road.at(-1);
    return [T`шаг ${shape.steps}: центры ${list(bells.map((b) => b.m))}, доли ${list(bells.map((b) => b.w))}`, T`логарифм правдоподобия ${show(log, 5)}, в начале ${show(road[0].log, 5)}`];
  },
  draw(plane, shape, { options, s }) {
    const { xs, road } = em.road(shape, seedOf(options)), at = s * shape.steps, k = Math.min(road.length - 1, Math.floor(at)), next = road[Math.min(road.length - 1, k + 1)].bells, part = at - k;
    const bells = road[k].bells.map((b, j) => ({ w: b.w + (next[j].w - b.w) * part, m: b.m + (next[j].m - b.m) * part, s: b.s + (next[j].s - b.s) * part })), tint = (j) => colors.series[j + 2], wide = 0.5, columns = new Map();
    for (const x of xs) { const key = Math.floor(x / wide), c = columns.get(key) ?? bells.map(() => 0); sharesOf(bells, x).forEach((r, j) => { c[j] += r / (POINTS * wide); }); columns.set(key, c); }
    for (const [key, c] of columns) { let low = 0; c.forEach((h, j) => { box(plane, key * wide + 0.02, (key + 1) * wide - 0.02, low, low + h, tint(j), 0.4); low += h; }); }
    graph(plane, (x) => bells.reduce((sum, b) => sum + b.w * bell(x, b.m, b.s), 0), colors.label, 2);
    bells.forEach((b, j) => { graph(plane, (x) => b.w * bell(x, b.m, b.s), tint(j)); plane.dot([b.m, 0], 6, tint(j)); });
  },
};
/** Which share of the point x belongs to each bell. */
function sharesOf(bells, x) { const logs = bells.map((b) => Math.log(b.w) - Math.log(b.s) - ((x - b.m) / b.s) ** 2 / 2), top = Math.max(...logs), all = logs.map((l) => Math.exp(l - top)), sum = all.reduce((a, b) => a + b, 0); return all.map((p) => p / sum); }
function logOf(xs, bells) { return xs.reduce((sum, x) => { const logs = bells.map((b) => Math.log(b.w) - Math.log(b.s * Math.sqrt(2 * Math.PI)) - ((x - b.m) / b.s) ** 2 / 2), top = Math.max(...logs); return sum + top + Math.log(logs.reduce((a, l) => a + Math.exp(l - top), 0)); }, 0); }
export const emPanel = {
  label: 'Правдоподобие по шагам', title: 'Логарифм правдоподобия после каждого шага', when: (items) => ofType(items, 'em').length > 0,
  draw(plane, { items, options, s }) {
    const [shape] = ofType(items, 'em');
    if (!shape) return { empty: T`Напиши em((0, 5), (1, 2), 20), и здесь появится правдоподобие.` };
    const { road } = em.road(shape, seedOf(options)), logs = road.map((r) => r.log), at = Math.min(road.length - 1, Math.floor(s * shape.steps)), low = Math.min(...logs), tall = Math.max(1, Math.max(...logs) - low), n = Math.max(1, shape.steps), scale = (1.15 * n) / plane.w;
    plane.view = { x: n / 2, y: low + 0.45 * tall, scale, tall: (scale * plane.h) / (1.5 * tall) };
    plane.axes();
    plane.line(logs.map((y, k) => [k, y]), { color: colors.label, width: 1.5 });
    plane.line(logs.slice(0, at + 1).map((y, k) => [k, y]), { color: exact(), width: 3 });
    logs.forEach((y, k) => { if (n <= 40) plane.dot([k, y], 3, k <= at ? exact() : colors.label); }); plane.dot([at, logs[at]], 6, exact());
    return { title: T`Шаг ${at}, логарифм правдоподобия ${show(logs[at], 5)}` };
  },
};

const TRY = hash('try'), KEEP = hash('keep');
export const chain = { // chain(x^7 (1 - x)^3, 0.5, 0.2, 0, 1): the walk of Metropolis over a curve known up to a factor, from 0.5 with steps about 0.2
  args: 5, bind: 'x', color: thrown,
  make([f, start, step, from, to]) {
    order(from, to); above(step);
    const height = (x) => { if (x < from || x > to) return 0; const y = f(x); if (!isNumber(y) || !(y >= 0)) wrong(T`Высота кривой не бывает отрицательной`); return y; };
    if (!(height(number(start)) > 0)) wrong(T`Начинать надо там, где кривая выше нуля`);
    const n = 1000, h = (to - from) / n, xs = Array.from({ length: n }, (_, k) => from + (k + 0.5) * h), ys = xs.map(height), sum = ys.reduce((a, b) => a + b, 0) * h, mean = (ys.reduce((a, y, k) => a + y * xs[k], 0) * h) / sum;
    return { height, start, step, from, to, xs, ys: ys.map((y) => y / sum), mean, sd: Math.sqrt((ys.reduce((a, y, k) => a + y * (xs[k] - mean) ** 2, 0) * h) / sum), kept: new Map() };
  },
  /** Places after 0, 1, 2, … steps, what has been proposed and how many proposals were accepted. */
  road(shape, seed, many) {
    const key = `${seed} ${many}`;
    if (!shape.kept.has(key)) {
      const places = [shape.start], tries = [shape.start];
      let taken = 0, x = shape.start, y = shape.height(x);
      for (let k = 1; k <= many; k++) { const next = x + shape.step * normal(seed, TRY, k), z = shape.height(next); tries.push(next); if (uniform(seed, KEEP, k) * y < z) { x = next; y = z; taken++; } places.push(x); }
      shape.kept.set(key, { places, tries, taken });
    }
    return shape.kept.get(key);
  },
  describe(shape, item, scene, options) {
    const many = manyOf(options), { places, taken } = chain.road(shape, seedOf(options), many), m = places.reduce((a, b) => a + b, 0) / places.length;
    return [T`принято ${show(taken / many, 3)} шагов; среднее ${show(m, 4)}, точно ${show(shape.mean, 4)}`, T`${many} шагов стоят примерно ${Math.round(many / slowness(places))} независимых бросков`];
  },
  draw(plane, shape, { options, s }) {
    const n = shownOf({ options, s }), { places, tries } = chain.road(shape, seedOf(options), manyOf(options)), wide = (shape.to - shape.from) / 40, columns = new Map(), y = plane.at(0, plane.px([0, 0])[1] + 30)[1];
    if (n) for (const x of places.slice(0, n + 1)) { const key = Math.min(39, Math.floor((x - shape.from) / wide)); columns.set(key, (columns.get(key) || 0) + 1); }
    for (const [key, c] of columns) box(plane, shape.from + (key + 0.05) * wide, shape.from + (key + 0.95) * wide, 0, c / ((n + 1) * wide), thrown(), 0.5);
    if (options.exact) plane.line(shape.xs.map((x, k) => [x, shape.ys[k]]), { color: exact(), width: 3 });
    const now = places[n], before = places[Math.max(0, n - 1)], tried = tries[n], stayed = n > 0 && now === before;
    if (stayed) { plane.line([[before, y], [tried, y]], { color: colors.series[5], width: 2, dash: [5, 4] }); plane.dot([tried, y], 5, colors.series[5]); } else plane.line([[before, y], [now, y]], { color: thrown(), width: 2 });
    plane.dot([now, y], 7, thrown());
  },
};
/** How many steps are worth one independent throw: 1 + 2 (sum of correlations with the lag), as far as they are above the noise. */
function slowness(places) {
  const n = places.length, m = places.reduce((a, b) => a + b, 0) / n, square = places.reduce((sum, x) => sum + (x - m) ** 2, 0);
  let out = 1;
  if (!(square > 0)) return n;
  for (let lag = 1; lag < n / 2; lag++) { let sum = 0; for (let k = lag; k < n; k++) sum += (places[k] - m) * (places[k - lag] - m); if (sum / square < 0.05) break; out += (2 * sum) / square; }
  return out;
}
export const chainPanel = {
  label: 'Путь', title: 'Где была точка: время идёт вниз', when: (items) => ofType(items, 'chain').length > 0,
  draw(plane, { items, options, main, s }) {
    const [shape] = ofType(items, 'chain');
    if (!shape) return { empty: T`Напиши chain(x^7 (1 - x)^3, 0.5, 0.2, 0, 1), и здесь появится путь.` };
    plane.view = { x: main.view.x, y: 0, scale: main.view.scale, tall: 1 };
    const n = shownOf({ options, s }), { places } = chain.road(shape, seedOf(options), manyOf(options)), seen = Math.min(n, 300), first = n - seen, pad = 14, height = (k) => plane.at(0, pad + ((plane.h - 2 * pad) * k) / Math.max(20, seen))[1];
    plane.line([[shape.mean, height(0)], [shape.mean, height(Math.max(20, seen))]], { color: exact(), width: 2 });
    plane.line(places.slice(first, n + 1).map((x, k) => [x, height(k)]), { color: thrown(), width: 1.8 }); plane.dot([places[n], height(seen)], 5, thrown());
    return { title: first ? T`Последние ${seen} шагов из ${n}` : T`Шагов ${n}` };
  },
};
