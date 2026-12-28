// The law of a value: columns grow with the experiments, orange shows where they must come. The panels under it have the same x: the experiments
// one after another, and the share of them to the left of every x.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isHidden, isNumber, show } from '../../engine/values.js';
import { lawOf } from './exact.js';
import { affordable, inWorld, outcomes, seedOf, shownOf } from './trials.js';

/** Blue is what has come out in the experiments, orange is the exact answer. Rows never get these two colors. */
export const thrown = () => colors.series[1];
export const exact = () => colors.series[0];
export const needRandom = (value) => { if (!isHidden(value)) throw new Error(T`Нужна случайная величина, например X = die(6)`); return value; };

/** The first n experiments of a figure that satisfy its conditions: [{ x, trial, marked }]. */
export function trialsOf({ value, given = [], event }, options, n) {
  const seed = seedOf(options), xs = outcomes(value, seed, n), conditions = given.map((g) => outcomes(g, seed, n)), marks = event && outcomes(event, seed, n);
  return xs.map((x, k) => ({ x, trial: k + 1, marked: Boolean(marks?.[k]) })).filter((_, k) => conditions.every((c) => c[k]));
}
/** The value of a law next to x: what an experiment gives may differ from it in the last digits. */
function nearest(points, x) {
  let a = 0, b = points.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (points[m].x <= x) a = m; else b = m; }
  return Math.abs(points[a].x - x) <= Math.abs(points[b].x - x) ? points[a].x : points[b].x;
}
const gapOf = (xs) => { let gap = 1; for (let k = 1; k < xs.length; k++) gap = Math.min(gap, xs[k] - xs[k - 1]); return gap; };
/** 1, 2 or 5 times a power of ten, not less than x. */
const nice = (x) => { const p = 10 ** Math.floor(Math.log10(x)); return p * [1, 2, 5, 10].find((m) => m * p >= x * (1 - 1e-9)); };
/** Does the event hold when a source has the value x? null if it depends on something else. */
export function eventAt(event, value) {
  if (!event || !value.label) return null;
  return (x) => { try { return inWorld(event, { known: new Map([[value.label, x]]) }) === 1; } catch { return null; } };
}

export const hist = { // hist(X), hist(X, A) with an event marked, hist(X, 0.5) with columns of this width, hist(X | A) under a condition
  args: [1, 3], given: true, color: thrown,
  make([value, ...more], _, given) {
    needRandom(value);
    const event = more.find(isHidden), width = more.find(isNumber);
    if (width !== undefined && !(width > 0)) throw new Error(T`Ширина должна быть больше нуля`);
    return { value, event, width, given, law: lawOf(value, given) };
  },
  draw(plane, shape, { options, s }) {
    const trials = trialsOf(shape, options, shownOf({ options, s }, shape.value, ...shape.given)), n = trials.length, { law, event, value } = shape, few = shape.width !== undefined ? false : law ? Boolean(law.points) : new Set(trials.slice(0, 400).map((t) => t.x)).size < 41;
    const box = (a, b, from, to, alpha, fill = thrown()) => plane.line([[a, from], [a, to], [b, to], [b, from]], { closed: true, fill, width: 0, alpha });
    const columns = new Map(), wide = few ? 0 : shape.width ?? nice((6 * (law?.sd < Infinity ? law.sd : 1)) / 28);
    for (const { x, marked } of trials) { const key = few ? (law ? nearest(law.points, x) : +x.toPrecision(12)) : Math.floor(x / wide + 1e-9), c = columns.get(key) || { all: 0, marked: 0 }; c.all++; c.marked += marked; columns.set(key, c); }
    if (!few) {
      const [x0, x1] = plane.bounds, unit = n * wide, gap = Math.min(1, 0.06 * (wide / plane.view.scale)) * plane.view.scale;
      const curve = law && !law.points && options.exact ? Array.from({ length: Math.ceil(plane.w / 1.5) + 1 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / Math.ceil(plane.w / 1.5); return [x, law.pdf(x)]; }) : [], inside = eventAt(event, value);
      if (inside && curve.length) for (let k = 1, run = []; k < curve.length; k++) { // the exact area of the event
        const on = inside(curve[k][0]);
        if (on) run.push(curve[k]);
        if (run.length && (!on || k === curve.length - 1)) { plane.line([[run[0][0], 0], ...run, [run.at(-1)[0], 0]], { closed: true, fill: exact(), width: 0, alpha: 0.3 }); run = []; }
      }
      for (const [k, { all, marked }] of columns) { const [a, b] = [k * wide + gap, (k + 1) * wide - gap]; if (b < x0 || a > x1) continue; box(a, b, 0, marked / unit, 0.7); box(a, b, marked / unit, all / unit, event ? 0.25 : 0.5); }
      if (law?.points && options.exact) { // separate values gathered into wide columns
        const cells = new Map();
        for (const { x, p } of law.points) { const k = Math.floor(x / wide + 1e-9); cells.set(k, (cells.get(k) || 0) + p); }
        for (const [k, p] of cells) if (p > 1e-6) plane.line([[k * wide + gap, p / wide], [(k + 1) * wide - gap, p / wide]], { color: exact(), width: 3 });
      }
      if (curve.length) plane.line(curve.map(([x, y]) => [x, y < 1e6 ? y : null]), { color: exact(), width: 3 });
      return;
    }
    const xs = law?.points.map((v) => v.x) ?? [...columns.keys()].sort((a, b) => a - b), half = 0.4 * gapOf(xs);
    for (const [x, { all, marked }] of columns) { box(x - half, x + half, 0, marked / n, 0.85); box(x - half, x + half, marked / n, all / n, event ? 0.3 : 0.55); }
    if (options.exact) for (const { x, p } of law?.points || []) if (p > 1e-7) plane.line([[x - half, p], [x + half, p]], { color: exact(), width: 4 });
  },
};

export const law = { // law(X): only the exact law, in the color of the row, to compare with columns of another value
  args: 1, given: true,
  make([value], _, given) { const found = lawOf(needRandom(value), given); if (!found) throw new Error(T`Точный закон этой величины не посчитать`); return { value, law: found }; },
  over(plane, { law: { points, pdf } }, { item }) {
    if (points) { const seen = points.filter(({ p }) => p > 1e-6); plane.line(seen.map(({ x, p }) => [x, p]), { color: item.color, width: 1.5, alpha: 0.6 }); for (const { x, p } of seen) plane.dot([x, p], 4, item.color); return; }
    const [x0, x1] = plane.bounds, n = Math.ceil(plane.w / 1.5);
    plane.line(Array.from({ length: n + 1 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / n; return [x, pdf(x)]; }), { color: item.color, width: 3 });
  },
};

// ---------- panels ----------

const firstOf = (items) => ofType(items, 'hist')[0];
/** Shares x with the plane above. */
const under = (plane, main, y = 0, tall = 1) => { plane.view = { x: main.view.x, y, scale: main.view.scale, tall }; };

export const orderPanel = {
  label: 'По порядку', title: 'Опыты сверху вниз и среднее после каждого из них',
  when: (items) => ofType(items, 'hist').length > 0,
  draw(plane, { items, options, main, s }) {
    const shape = firstOf(items);
    if (!shape) return { empty: T`Напиши hist(X), и здесь появятся опыты по порядку.` };
    const many = affordable(options, shape.value, ...shape.given), trials = trialsOf(shape, options, shownOf({ options, s }, shape.value, ...shape.given)), pad = 16;
    under(plane, main);
    const height = (trial) => plane.at(0, pad + (plane.h - 2 * pad - 12) * Math.log(trial) / Math.log(many))[1]; // each next ten times takes the same room
    const [l, r] = plane.bounds, m = shape.law?.mean;
    for (let t = 1; t <= many; t *= 10) { const y = height(t); plane.line([[l, y], [r, y]], { color: colors.grid, width: 1 }); }
    if (options.exact && Number.isFinite(m)) plane.line([[m, height(1)], [m, height(many)]], { color: exact(), width: 3 });
    const few = trials.length > 1500 ? trials.filter((_, k) => k < 600 || k % 8 === 0) : trials;
    plane.fade = 0.45;
    for (const { x, trial } of few) if (x > l && x < r) plane.dot([x, height(trial)], 2.4, thrown(), null);
    plane.fade = 1;
    let sum = 0;
    const road = trials.map(({ x, trial }, k) => [(sum += x) / (k + 1), height(trial)]);
    plane.line(road, { color: thrown(), width: 3 });
    if (road.length) plane.dot(road.at(-1), 5, thrown());
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    for (let t = 1; t <= many; t *= 10) plane.write(String(t), 6, plane.px([0, height(t)])[1] - (t === many ? 9 : -9));
    return { title: trials.length ? T`Среднее после ${trials.length} опытов: ${show(sum / trials.length, 4)}` : T`Нажми «Бросать»: опыты лягут сюда по порядку` };
  },
};

export const sumPanel = {
  label: 'Накоплено', title: 'Доля опытов левее x: высота здесь равна площади слева наверху',
  when: (items) => ofType(items, 'hist').length > 0,
  draw(plane, { items, options, main, s }) {
    const shape = firstOf(items);
    if (!shape) return { empty: T`Напиши hist(X), и здесь появится накопленная доля.` };
    under(plane, main, 0.5, (plane.h / 1.3) * main.view.scale); // y from -0.15 to 1.15
    plane.axes();
    const { law: found, event, value } = shape, xs = trialsOf(shape, options, shownOf({ options, s }, shape.value, ...shape.given)).map((t) => t.x).sort((a, b) => a - b), [x0, x1] = plane.bounds, n = Math.ceil(plane.w / 1.5);
    const across = Array.from({ length: n + 1 }, (_, k) => x0 + ((x1 - x0) * k) / n), steps = [];
    xs.forEach((x, k) => { steps.push([x, k / xs.length], [x, (k + 1) / xs.length]); });
    if (xs.length) plane.line([[x0, 0], ...steps, [x1, 1]], { color: thrown(), width: 3 });
    if (options.exact && found) {
      if (found.points) { let sum = 0, last = x0; for (const { x, p } of [...found.points, { x: x1, p: 0 }]) { plane.line([[last, sum], [Math.max(last, x), sum]], { color: exact(), width: 2.5 }); last = x; sum += p; } } else plane.line(across.map((x) => [x, found.cdf(x)]), { color: exact(), width: 2.5 });
      const inside = eventAt(event, value), ends = [];
      if (inside && !found.points) { let was = inside(across[0]); for (let k = 1; k < across.length; k++) { const on = inside(across[k]); if (on !== was) { let [a, b] = [across[k - 1], across[k]]; for (let j = 0; j < 40; j++) { const m = (a + b) / 2; if (inside(m) === was) a = m; else b = m; } ends.push(b); } was = on; } }
      for (const x of ends) { const y = found.cdf(x); plane.line([[x, plane.bounds[3]], [x, y], [x0, y]], { color: colors.label, width: 1.5, dash: [4, 5] }); plane.dot([x, y], 5, exact()); }
      if (ends.length) return { title: ends.map((x) => T`слева от ${show(x, 4)}: ${show(found.cdf(x), 4)}`).join('; ') };
    }
    return { title: T`Доля левее x` };
  },
};

/** A line for a row with a random value: what the first experiments have given. */
export function firstThrows(value, options) {
  const said = outcomes(value, seedOf(options), 9), text = (x) => (isNumber(x) ? show(x, 3) : show(x.slice(0, 5), 2).replace(/\)$/, x.length > 5 ? ', …)' : ')'));
  return T`опыты: ${(isNumber(said[0]) ? said : said.slice(0, 1)).map(text).join(', ')}, …`;
}
