// Two values at once: every experiment is a point (X, Y) of the plane. Blue is what has come out, orange is exact.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { fixedMean, joint, lawOf } from './exact.js';
import { exact, needRandom, thrown } from './hist.js';
import { inWorld, outcomes, roughOf, seedOf, shownOf } from './trials.js';

const MOST = 3000, TAKEN = 12000; // points on the plane, more only make a stain; experiments from which a cut is made
const box = (plane, a, b, y0, y1, fill, alpha) => plane.line([[a, y0], [a, y1], [b, y1], [b, y0]], { closed: true, fill, width: 0, alpha });
/** The first experiments as points: [{ x, y, marked }], those that satisfy the conditions. */
function pointsOf({ x, y, event, given = [] }, { options, s }, most = MOST) {
  const n = Math.min(most, shownOf({ options, s }, x, y, ...given)), seed = seedOf(options), [xs, ys, marks, ...conditions] = [x, y, event ?? 0, ...given].map((v) => outcomes(v, seed, n));
  return xs.map((u, k) => ({ x: u, y: ys[k], marked: marks[k] === 1, live: conditions.every((c) => c[k] === 1) })).filter((p) => p.live);
}
const spray = (plane, points, loud = () => true) => {
  const r = points.length > 1500 ? 1.7 : points.length > 300 ? 2.2 : 3;
  for (const p of points) { plane.fade = loud(p) ? 0.75 : 0.22; plane.dot([p.x, p.y], r, thrown(), null); }
  plane.fade = 1;
};
/** Both laws as columns at the edges of the plane, the height of a column is a share of the highest one. */
function edges(plane, points, laws, options) {
  const [x0, x1, y0, y1] = plane.bounds, room = 34;
  [0, 1].forEach((side) => {
    const [from, to] = side ? [y0, y1] : [x0, x1], cells = 40, w = (to - from) / cells, counts = Array(cells).fill(0), law = laws[side];
    for (const p of points) { const k = Math.floor(((side ? p.y : p.x) - from) / w); if (k >= 0 && k < cells) counts[k]++; }
    const exactAt = (v) => (law?.points ? 0 : law?.pdf(v) ?? 0), top = Math.max(...Array.from({ length: 120 }, (_, k) => exactAt(from + ((to - from) * (k + 0.5)) / 120)).filter(Number.isFinite), points.length ? Math.max(...counts) / points.length / w : 0) || 1;
    const at = (v, h) => (side ? [x0 + h * room * plane.view.scale, v] : [v, y0 + h * room * plane.scaleY]);
    counts.forEach((c, k) => { if (c) { const [a, b, h] = [from + k * w, from + (k + 0.9) * w, c / points.length / w / top]; plane.line([at(a, 0), at(a, h), at(b, h), at(b, 0)], { closed: true, fill: thrown(), width: 0, alpha: 0.45 }); } });
    if (options.exact && law && !law.points) plane.line(Array.from({ length: 200 }, (_, k) => { const v = from + ((to - from) * k) / 199; return at(v, Math.min(1.2, law.pdf(v) / top)); }), { color: exact(), width: 2 });
  });
}

export const dots = { // dots(X, Y): the cloud and the laws of X and Y at the edges, dots(X, Y, A) with an event, dots(X, Y | A) under a condition
  args: [2, 3], given: true, color: thrown,
  make: ([x, y, event], _, given) => ({ x: needRandom(x), y: needRandom(y), event, given, laws: [lawOf(x, given), lawOf(y, given)] }),
  draw(plane, shape, now) { const points = pointsOf(shape, now); edges(plane, points, shape.laws, now.options); spray(plane, points, (p) => !shape.event || p.marked); },
};

export const level = { // level(X, Y, X + Y, s): where X + Y < s; the panel shows the law of X + Y
  args: 4, color: exact,
  make([x, y, z, c]) { needRandom(x); needRandom(y); return { x, y, z: needRandom(z), c: number(c), law: lawOf(z) }; },
  draw(plane, { x, y, z, c }, now) {
    if (x.label && y.label) { // Z is known at every point of the plane
      const known = new Map(), world = { known }, [x0, x1, y0, y1] = plane.bounds, n = Math.ceil(plane.w / 3), m = Math.ceil(plane.h / 3), dx = (x1 - x0) / n, dy = (y1 - y0) / m;
      for (let j = 0; j < m; j++) {
        const v = y0 + (j + 0.5) * dy;
        known.set(y.label, v);
        for (let i = 0, from = -1; i <= n; i++) {
          known.set(x.label, x0 + (i + 0.5) * dx);
          const on = i < n && inWorld(z, world) < c;
          if (on && from < 0) from = i; else if (!on && from >= 0) { box(plane, x0 + from * dx, x0 + i * dx, v - 0.55 * dy, v + 0.55 * dy, exact(), 0.16); from = -1; }
        }
      }
    }
    const points = pointsOf({ x, y, event: z }, now), zs = outcomes(z, seedOf(now.options), points.length);
    spray(plane, points.map((p, k) => ({ ...p, low: zs[k] < c })), (p) => p.low);
  },
  describe: ({ c, law }) => (law ? T`закрашено, где величина меньше ${show(c, 4)}: вероятность ${show(law.points ? law.points.reduce((s, { x, p }) => s + (x < c ? p : 0), 0) : law.cdf(c), 3)}` : []),
};

export const rects = { // rects(X, Y): rectangles from the center of the cloud to its points; the mean signed area is the covariance
  args: 2,
  make([x, y]) { const { value: [mx, my, , , cov], exact: sure } = joint(needRandom(x), needRandom(y)); return { x, y, mx, my, cov, sure }; },
  describe: ({ cov, sure }) => (sure ? T`средняя площадь со знаком: ${show(cov, 4)}` : []),
  draw(plane, { x, y, mx, my }, { options, s, item }) {
    const points = pointsOf({ x, y }, { options, s }, 60), [x0, x1, y0, y1] = plane.bounds;
    plane.line([[mx, y0], [mx, y1]], { color: colors.axis, width: 1.5, dash: [4, 5] }); plane.line([[x0, my], [x1, my]], { color: colors.axis, width: 1.5, dash: [4, 5] });
    for (const p of points) { const plus = (p.x - mx) * (p.y - my) > 0; box(plane, mx, p.x, my, p.y, plus ? thrown() : item.color, 0.1); }
    for (const p of points) plane.dot([p.x, p.y], 3.5, (p.x - mx) * (p.y - my) > 0 ? thrown() : item.color, null);
  },
};

/** Half of the width of a cut: wide enough to get some points. */
const halfOf = (law) => 0.12 * (law?.sd < Infinity ? law.sd : 1);
const takenOf = (x, y) => Math.min(TAKEN, roughOf([x, y]));
export const cut = { // cut(X, Y, c): the experiments with X near c and the mean of Y among them; the curve is the mean of Y for every X
  args: 3, color: exact,
  make([x, y, c]) {
    const law = lawOf(needRandom(x)), alone = x.label && law && !law.points; // the mean under X = x is exact only if X is thrown by itself
    let road = null;
    if (alone) try { road = Array.from({ length: 41 }, (_, k) => { const v = law.pick((k + 0.5) / 41, 1 - (k + 0.5) / 41), m = fixedMean(needRandom(y), x, v); return m === null ? null : [v, m]; }); if (road.includes(null)) road = null; } catch { road = null; }
    if (road) { const [a, b] = [law.pick(0.002, 0.998), law.pick(0.998, 0.002)]; road.unshift([a, fixedMean(y, x, a)]); road.push([b, fixedMean(y, x, b)]); }
    return { x, y, c: number(c), law, half: halfOf(law), road, handles: [{ arg: 2, at: [c, road ? fixedMean(y, x, c) : 0], value: (z) => z[0] }] };
  },
  describe({ x, y, c, half, road }, item, scene, options) {
    const seed = seedOf(options), taken = takenOf(x, y), xs = outcomes(x, seed, taken), ys = outcomes(y, seed, taken), near = ys.filter((_, k) => Math.abs(xs[k] - c) < half);
    return [...(road ? [T`среднее Y при X = ${show(c, 4)}: точно ${show(fixedMean(y, x, c), 4)}`] : []), near.length ? T`в опытах рядом ${show(near.reduce((a, b) => a + b, 0) / near.length, 3)}, их ${near.length} из ${taken}` : T`в опытах условие ни разу не выполнилось`];
  },
  draw(plane, { c, half, road }, { options }) {
    const [, , y0, y1] = plane.bounds;
    box(plane, c - half, c + half, y0, y1, exact(), 0.2);
    if (road && options.exact) plane.line(road, { color: exact(), width: 3.5 });
  },
};

export const ellipse = { // ellipse(X, Y): where the cloud lies, one and two deviations from the center in every direction, and the long axis
  args: 2, color: exact,
  make([x, y]) { const { value: [mx, my, a, d, b] } = joint(needRandom(x), needRandom(y)), turn = 0.5 * Math.atan2(2 * b, a - d), half = (a + d) / 2, gap = Math.hypot((a - d) / 2, b); return { mx, my, turn, long: Math.sqrt(half + gap), short: Math.sqrt(Math.max(0, half - gap)) }; },
  draw(plane, { mx, my, turn, long, short }) {
    const [c, s] = [Math.cos(turn), Math.sin(turn)], at = (u, v) => [mx + u * c - v * s, my + u * s + v * c];
    for (const k of [1, 2]) plane.line(Array.from({ length: 121 }, (_, j) => at(k * long * Math.cos((j * Math.PI) / 60), k * short * Math.sin((j * Math.PI) / 60))), { color: exact(), width: 2.5 });
    plane.line([at(-2.4 * long, 0), at(2.4 * long, 0)], { color: exact(), width: 1.5, dash: [6, 6] });
  },
};

// ---------- panels ----------

/** Columns of numbers with a density over them, on a plane of their own. */
export function column(plane, xs, law, options, { from, to, line = null }) {
  const wide = to - from || 1, w = wide / 32, counts = Array(32).fill(0);
  for (const x of xs) { const k = Math.floor((x - from) / w); if (k >= 0 && k < 32) counts[k]++; }
  const tops = [...counts.map((c) => (xs.length ? c / xs.length / w : 0)), ...(law && !law.points ? Array.from({ length: 100 }, (_, k) => law.pdf(from + (wide * (k + 0.5)) / 100)).filter(Number.isFinite) : [])], top = Math.max(1e-9, ...tops), scale = (1.12 * wide) / plane.w;
  plane.view = { x: (from + to) / 2, y: 0.4 * top, scale, tall: (scale * plane.h) / (1.4 * top) };
  plane.axes();
  counts.forEach((c, k) => { if (c) box(plane, from + (k + 0.05) * w, from + (k + 0.95) * w, 0, c / xs.length / w, thrown(), 0.5); });
  if (options.exact && law && !law.points) plane.line(Array.from({ length: 300 }, (_, k) => { const x = from + (wide * k) / 299; return [x, law.pdf(x)]; }), { color: exact(), width: 3 });
  if (line !== null) plane.line([[line, -top], [line, 2 * top]], { color: exact(), width: 2, dash: [5, 5] });
}
const spanOf = (law, xs) => (law ? law.points ? [law.points[0].x - 0.5, law.points.at(-1).x + 0.5] : law.range : xs.length ? [Math.min(...xs), Math.max(...xs)] : [-1, 1]);

export const levelPanel = {
  label: 'Величина', title: 'Распределение величины и граница s', when: (items) => ofType(items, 'level').length > 0,
  draw(plane, { items, options, s }) {
    const [shape] = ofType(items, 'level');
    if (!shape) return { empty: T`Напиши level(X, Y, X + Y, 1), и здесь появится распределение суммы.` };
    const xs = outcomes(shape.z, seedOf(options), shownOf({ options, s }, shape.z)), [from, to] = spanOf(shape.law, xs);
    column(plane, xs, shape.law, options, { from, to, line: shape.c });
    return { title: T`Слева от границы ${show(xs.length ? xs.filter((x) => x < shape.c).length / xs.length : 0, 3)} опытов` };
  },
};
export const cutPanel = {
  label: 'Разрез', title: 'Как распределена Y, когда X рядом с c', when: (items) => ofType(items, 'cut').length > 0,
  draw(plane, { items, options }) {
    const [shape] = ofType(items, 'cut');
    if (!shape) return { empty: T`Напиши cut(X, Y, 1), и здесь появится распределение Y в разрезе.` };
    const { x, y, c, half } = shape, seed = seedOf(options), taken = takenOf(x, y), xs = outcomes(x, seed, taken), ys = outcomes(y, seed, taken), near = ys.filter((_, k) => Math.abs(xs[k] - c) < half), sorted = [...ys].sort((a, b) => a - b), mean = near.length ? near.reduce((a, b) => a + b, 0) / near.length : null;
    column(plane, near, null, options, { from: sorted[Math.floor(0.005 * taken)], to: sorted[Math.floor(0.995 * taken)], line: mean });
    return { title: mean === null ? T`В разрез не попал ни один опыт` : T`Y в разрезе: среднее ${show(mean, 3)}` };
  },
};
