// Many experiments in a row: running means that come together, random walks, a game until ruin.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { lawOf } from './exact.js';
import { exact, needRandom, thrown } from './hist.js';
import { hash, manyOf, outcomes, seedOf, shownOf, sizeOf, uniform } from './trials.js';

const LONG = 1000, SERIES = 60; // the panel shows 60 series of 1000 experiments each
const whole = (from, to, x) => { if (!Number.isInteger(number(x)) || x < from || x > to) throw new Error(T`Нужно целое число от ${from} до ${to}`); return x; };
const box = (plane, a, b, y0, y1, fill, alpha) => plane.line([[a, y0], [a, y1], [b, y1], [b, y0]], { closed: true, fill, width: 0, alpha });

export const funnel = { // funnel(X, n, e): means of n experiments, the band of the half-width e around the exact mean; the panel shows running means
  args: [2, 3], color: thrown,
  make([value, n, e]) { if (sizeOf(needRandom(value)) > 20) throw new Error(T`Слишком большая выборка для этой фигуры`); return { value: needRandom(value), n: whole(1, LONG, n), e: e === undefined ? null : number(e), law: lawOf(value) }; },
  /** Means of n experiments in a row, as many series as the experiments give, but not more than most. */
  means({ value, n }, options, most = 1000) {
    const xs = outcomes(value, seedOf(options), SERIES * LONG), out = [];
    for (let k = 0; (k + 1) * n <= xs.length && k < most; k++) { let s = 0; for (let j = k * n; j < (k + 1) * n; j++) s += xs[j]; out.push(s / n); }
    return out;
  },
  describe(shape, item, scene, options) {
    const { law, n, e } = shape, m = law?.mean, sd = law?.sd;
    if (!Number.isFinite(m) || !Number.isFinite(sd)) return T`среднего или разброса нет: воронка не сойдётся`;
    const said = [T`отклонение среднего: ${show(sd / Math.sqrt(n), 4)}`];
    if (e) { const got = funnel.means(shape, options); said.push(T`вне полосы: в опытах ${show(got.filter((x) => Math.abs(x - m) >= e).length / got.length, 3)}, по Чебышёву не больше ${show(Math.min(1, sd ** 2 / n / e ** 2), 3)}`); }
    return said;
  },
  draw(plane, shape, { options, s }) {
    const { law, e } = shape, all = funnel.means(shape, options), got = all.slice(0, Math.ceil(all.length * s)), [x0, x1, y0, y1] = plane.bounds, w = (x1 - x0) / 60, counts = new Map();
    if (e && Number.isFinite(law?.mean)) box(plane, law.mean - e, law.mean + e, y0, y1, exact(), 0.13);
    for (const x of got) { const k = Math.floor(x / w); counts.set(k, (counts.get(k) || 0) + 1); }
    for (const [k, c] of counts) box(plane, (k + 0.06) * w, (k + 0.94) * w, 0, c / got.length / w, thrown(), 0.55);
  },
};
export const funnelPanel = {
  label: 'Воронка', title: 'Шестьдесят серий: среднее после каждого опыта, опыты идут вниз', when: (items) => ofType(items, 'funnel').length > 0,
  draw(plane, { items, options, main }) {
    const [shape] = ofType(items, 'funnel');
    if (!shape) return { empty: T`Напиши funnel(X, 10), и здесь появятся бегущие средние.` };
    const { value, n, e, law } = shape, xs = outcomes(value, seedOf(options), SERIES * LONG), pad = 14;
    plane.view = { x: main.view.x, y: 0, scale: main.view.scale };
    const height = (t) => plane.at(0, pad + (plane.h - 2 * pad - 12) * Math.log(t) / Math.log(LONG))[1], [l, r] = plane.bounds, places = [...new Set(Array.from({ length: 160 }, (_, k) => Math.round(LONG ** (k / 159))))];
    for (let t = 1; t <= LONG; t *= 10) plane.line([[l, height(t)], [r, height(t)]], { color: colors.grid, width: 1 });
    if (e && Number.isFinite(law?.mean)) box(plane, law.mean - e, law.mean + e, height(1), height(LONG), exact(), 0.13);
    for (let k = 0; k < SERIES; k++) { let s = 0, j = 0; plane.line(places.map((t) => { for (; j < t; j++) s += xs[k * LONG + j]; return [s / t, height(t)]; }), { color: thrown(), width: k ? 1 : 3, alpha: k ? 0.35 : 1 }); }
    if (options.exact && Number.isFinite(law?.sd)) for (const side of [-2, 0, 2]) plane.line(places.map((t) => [law.mean + (side * law.sd) / Math.sqrt(t), height(t)]), { color: exact(), width: side ? 2 : 2.5 });
    plane.line([[l, height(n)], [r, height(n)]], { width: 1.5, dash: [5, 5] });
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    for (let t = 1; t <= LONG; t *= 10) plane.write(String(t), 6, plane.px([0, height(t)])[1] - (t === LONG ? 9 : -9));
    return { title: T`Шестьдесят бегущих средних, пунктир на опыте ${n}` };
  },
};

const STEP = hash('step');
/** Places of a walk: from start, up with probability p, until n steps are made or stop(place) is true. */
function road(p, seed, trial, start, n, stop = () => false) {
  const out = [start];
  for (let k = 0; k < n && !stop(out[k]); k++) out.push(out[k] + (uniform(seed, STEP + k, trial) < p ? 1 : -1));
  return out;
}
const share = (p) => { if (!(number(p) >= 0 && p <= 1)) throw new Error(T`Вероятность лежит от 0 до 1`); return p; };
const draw = (plane, roads, upTo) => roads.forEach((path, k) => { const last = k === roads.length - 1; plane.line(path.slice(0, upTo + 1).map((y, x) => [x, y]), { color: thrown(), width: last ? 3 : 1, alpha: last ? 1 : 0.3 }); });

export const walk = { // walk(p, n): a bundle of walks of n steps, up with probability p
  args: 2, color: thrown,
  make([p, n]) { return { p: share(p), n: whole(1, 2000, n) }; },
  describe({ p, n }, item, scene, options) {
    const seed = seedOf(options), many = Math.min(400, manyOf(options)); let square = 0;
    for (let t = 1; t <= many; t++) square += (road(p, seed, t, 0, n).at(-1) - n * (2 * p - 1)) ** 2;
    return T`после ${n} шагов: отклонение ${show(Math.sqrt(4 * n * p * (1 - p)), 4)}, в опытах ${show(Math.sqrt(square / many), 3)}`;
  },
  draw(plane, { p, n }, { options, s }) {
    const seed = seedOf(options);
    draw(plane, Array.from({ length: 80 }, (_, k) => road(p, seed, 80 - k, 0, n)), Math.round(n * s));
    if (options.exact) for (const side of [-2, 0, 2]) plane.line(Array.from({ length: 201 }, (_, k) => { const t = (n * k) / 200; return [t, t * (2 * p - 1) + side * Math.sqrt(4 * t * p * (1 - p))]; }), { color: exact(), width: side ? 2.5 : 1.5 });
  },
};

/** Probability to reach b before 0 from a, one step up with probability p. */
export function reach(p, a, b) { if (Math.abs(p - 0.5) < 1e-12) return a / b; const q = (1 - p) / p; return q > 1 ? (q ** (a - b) - q ** -b) / (1 - q ** -b) : (1 - q ** a) / (1 - q ** b); }
export const ruin = { // ruin(p, a, b): a player with a coins plays until b or until nothing is left
  args: 3, color: thrown,
  make([p, a, b]) { whole(1, 200, b); whole(0, b, a); return { p: share(p), a, b }; },
  describe({ p, a, b }, item, scene, options) {
    const seed = seedOf(options), many = Math.min(1000, manyOf(options)); let won = 0, over = 0;
    for (let t = 1; t <= many; t++) { const end = road(p, seed, t, a, 20000, (y) => y === 0 || y === b).at(-1); won += end === b; over += end === b || end === 0; }
    return [T`дойти до ${b} раньше нуля: точно ${show(reach(p, a, b), 4)}`, T`в опытах ${show(won / over, 3)}: ${won} из ${over}`];
  },
  draw(plane, { p, a, b }, { options, s }) {
    const seed = seedOf(options), [x0, x1] = plane.bounds;
    draw(plane, Array.from({ length: 30 }, (_, k) => road(p, seed, 30 - k, a, 3000, (y) => y === 0 || y === b)), Math.round(x1 * s));
    for (const y of [0, b]) plane.line([[x0, y], [x1, y]], { color: exact(), width: 3 });
  },
};
