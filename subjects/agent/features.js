// Values as a sum of features instead of a table: one update moves many cells. And what can go wrong with it: where TD stops, two states with one weight.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isNumber, isVector, number, pair, show } from '../../engine/values.js';
import { blue, centered, orange } from './grid.js';

import { acting, cellOf, isEnd, outcomes, placeIn, policyOf, share, whole, worldOf } from './world.js';
import { dice } from './trip.js';

/** Bumps of the width d around every cell, scaled so that they add up to one: x[k] is the list of features of the cell k. d = 0 is a table. */
function bumps(w, d) {
  const cells = Array.from({ length: w.w * w.h }, (_, k) => k), list = acting(w);
  return cells.map((k) => { if (!d) return cells.map((j) => +(j === k)); const [x, y] = cellOf(w, k), row = new Array(cells.length).fill(0); let sum = 0; for (const j of list) { const [a, b] = cellOf(w, j); sum += row[j] = Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (2 * d * d)); } return row.map((v) => v / (sum || 1)); });
}
const width = (d) => { if (!(number(d) >= 0 && d <= 5)) throw new Error(T`Ширина признака от 0 до 5`); return d; };
const table = (w, gamma, p, v, about) => Object.assign([...v], { table: { world: w, gamma, p, v, before: v, sweeps: 0 }, about: () => about });
const valueOf = (x, weights) => { let s = 0; for (let j = 0; j < x.length; j++) s += x[j] * weights[j]; return s; };

/** Semi-gradient TD(0) for the policy P: n episodes from z. The step is divided by |x|², so that α = 1 would bring the visited cell to its target. */
function blurred(P, z, alpha, gamma, d, n, seed = 1) {
  const { world: w, p } = policyOf(P), from = placeIn(w, z), X = bumps(w, width(d)), size = X.map((x) => x.reduce((s, v) => s + v * v, 0) || 1), weights = new Float64Array(X.length), u = dice(whole(seed, 1, 100000));
  share(gamma); whole(n, 0, 2000); if (!(number(alpha) >= 0 && alpha <= 1)) throw new Error(T`${'α'} стоит между 0 и 1`);
  const pick = (list, chance) => { let r = u(); return list.find((it) => (r -= chance(it)) < 0) ?? list.at(-1); }, all = new Map();
  const next = (k, a) => { const key = 4 * k + a; if (!all.has(key)) all.set(key, outcomes(w, k, a)); return all.get(key); };
  for (let e = 0; e < n; e++) for (let k = from, t = 0; !isEnd(w, k) && t < 400; t++) {
    const a = pick([0, 1, 2, 3].filter((b) => p[k][b]), (b) => p[k][b]), o = pick(next(k, a), (y) => y.p), miss = o.r + (o.end ? 0 : gamma * valueOf(X[o.to], weights)) - valueOf(X[k], weights);
    for (let j = 0; j < weights.length; j++) if (X[k][j]) weights[j] += (alpha / size[k]) * miss * X[k][j];
    k = o.to;
  }
  return table(w, gamma, p, X.map((x, k) => (isEnd(w, k) || w.walls.has(k) ? 0 : valueOf(x, weights))), [T`после ${n} эпизодов`]);
}
/** One correction: the cell z is moved to the value v, all the others follow as far as they share its features. */
function push(W, z, v, d) {
  const w = worldOf(W), at = placeIn(w, z), X = bumps(w, width(d)), size = X[at].reduce((s, x) => s + x * x, 0) || 1, weights = X[at].map((x) => (x * number(v)) / size);
  return table(w, 0, null, X.map((x, k) => (isEnd(w, k) || w.walls.has(k) ? 0 : valueOf(x, weights))), [T`одна правка в клетке (${cellOf(w, at).join(', ')})`]);
}

/** Two states that lead to each other for ever, one weight: v ≈ w·x. Rewards r, both are visited equally often. */
function swap(r, x, gamma) {
  pair(r); pair(x); if (!(number(gamma) >= 0 && gamma < 1)) throw new Error(T`Здесь γ меньше единицы`);
  if (!x[0] && !x[1]) throw new Error(T`Признаки не могут быть оба нулевыми`);
  const D = 1 - gamma * gamma, v = [(r[0] + gamma * r[1]) / D, (r[1] + gamma * r[0]) / D], xx = x[0] ** 2 + x[1] ** 2, near = (x[0] * v[0] + x[1] * v[1]) / xx, A = xx - 2 * gamma * x[0] * x[1], td = (x[0] * r[0] + x[1] * r[1]) / A;
  return { v, near, td, xx };
}
/** Mean course of w when the step from w to 2w is always replayed and the step from 2w to the end in the share p of cases. */
const drive = (gamma, alpha, p, n) => { share(gamma); if (!(number(alpha) >= 0 && alpha <= 1)) throw new Error(T`${'α'} стоит между 0 и 1`); if (!(number(p) >= 0 && p <= 1)) throw new Error(T`Доля стоит между 0 и 1`); const k = 1 + alpha * (2 * gamma - 1 - 4 * p), out = [1]; for (let i = 0; i < whole(n, 1, 500); i++) out.push(out[i] * k); return Object.assign(out, { about: () => [T`за шаг умножается на ${show(k, 4)}`] }); };

export const FEATURES = {
  blurred: { args: [6, 7], f: blurred },
  push: { args: 4, f: push },
  nearest: { args: 3, f: (r, x, g) => swap(r, x, g).near },
  tdstop: { args: 3, f: (r, x, g) => swap(r, x, g).td },
  drive: { args: 4, f: drive },
  final: { args: 1, f: (v) => { if (!isVector(v)) throw new Error(T`Нужны числа подряд: X = drift(100, 0.1) или (4, 8, 6)`); return v.at(-1); } },
};

export const FEATURE_SHAPES = {
  shadow: { // the plane of value tables of two states: the line of what one weight can say, the true values, the nearest point, the point of TD
    args: 4, fixed: true, color: blue,
    make([r, x, gamma, w]) { return { r, x, gamma, w: number(w), ...swap(r, x, gamma) }; },
    describe: ({ v, near, td }) => [T`точные ценности ${show(v, 4)}`, T`ближайшая точка w = ${show(near, 4)}, остановка TD w = ${show(td, 4)}`],
    draw(plane, { r, x, gamma, w, v, near, td, xx }) {
      const far = 100, on = (t) => [t * x[0], t * x[1]], now = on(w), goal = [r[0] + gamma * now[1], r[1] + gamma * now[0]], back = (goal[0] * x[0] + goal[1] * x[1]) / xx;
      plane.line([on(-far), on(far)], { color: blue(), width: 2.4 });
      plane.line([v, on(near)], { color: colors.ink, width: 1.4, dash: [5, 4] });
      plane.dot(v, 7, colors.ink); plane.tag('v', v);
      plane.dot(on(near), 6, colors.paper, colors.ink, 2.4);
      plane.dot(on(td), 7, colors.paper, orange(), 3);
      plane.arrow(now, goal, { color: orange(), width: 3 }); plane.line([goal, on(back)], { color: orange(), width: 1.6, dash: [5, 4] });
      plane.dot(now, 6.5, blue()); plane.dot(on(back), 4.5, orange());
    },
  },
  path: { // numbers one after another as a line
    args: 1, fixed: true, color: blue,
    make([v]) { if (!isVector(v) || !v.every(isNumber)) throw new Error(T`Нужны числа подряд: X = drift(100, 0.1) или (4, 8, 6)`); return { v }; },
    describe: ({ v }) => [T`последнее число ${show(v.at(-1), 4)}`],
    draw(plane, { v }, { nth }) { plane.line(v.map((y, k) => [k, Math.max(-1e6, Math.min(1e6, y))]), { color: nth ? orange() : blue(), width: 3 }); },
  },
  bars: { // a few numbers side by side
    args: 1, fixed: true, color: blue,
    make([v]) { if (!isVector(v) || !v.every(isNumber) || v.length > 12) throw new Error(T`Нужны числа, не больше двенадцати: bars((3, 5))`); return { v }; },
    draw(plane, { v }) {

      v.forEach((y, i) => { plane.line([[i + 0.62, 0], [i + 1.38, 0], [i + 1.38, y], [i + 0.62, y]], { color: blue(), width: 2, closed: true, fill: blue(), alpha: 0.45 }); const [a, b] = plane.px([i + 1, y]); centered(plane, show(y, 4), a, b + (y < 0 ? 15 : -14), colors.ink, 17); });
    },
  },
};
