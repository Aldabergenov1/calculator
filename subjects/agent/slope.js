// Learning the policy itself: three cells that look the same, the cloud of gradient estimates, the shelf of PPO, a bell over a continuous action.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isNumber, isVector, number, show } from '../../engine/values.js';
import { blue, brief, centered, orange, square } from './grid.js';
import { dice, fit } from './trip.js';
import { whole } from './world.js';

const bell = (u) => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
const chance = (p, name = 'p') => { if (!(number(p) >= 0 && p <= 1)) throw new Error(T`${name} стоит между 0 и 1`); return p; };
const positive = (x, name) => { if (!(number(x) > 0)) throw new Error(T`${name} должно быть больше нуля`); return x; };

// ---------- three cells that look the same (Sutton & Barto, example 13.1): in the middle one right and left are swapped, a step costs 1 ----------

/** Values of the three cells if "right" is chosen with probability p in all of them. */
function blindValues(p) {
  // v1 = -1 + (1-p) v1 + p v2,  v2 = -1 + p v1 + (1-p) v3,  v3 = -1 + (1-p) v2
  if (p <= 0 || p >= 1) return [-Infinity, -Infinity, -Infinity];
  const q = 1 - p, k = q * q; // v1 = v2 - 1/p; v2 (1 - k) = -1 + p v1 - q
  const v2 = (-1 - 1 - q) / (1 - k - p);
  return [v2 - 1 / p, v2, -1 + q * v2];
}
/** REINFORCE on the corridor: p after every episode, from p = start. b: 0 no baseline, 1 half the mean length of the previous episodes. */
function reinforce(alpha, b, n, seed = 1, start = 0.5) {
  positive(alpha, 'α'); whole(n, 1, 5000); const u = dice(whole(seed, 1, 100000)), out = []; if (!(number(start) > 0 && start < 1)) throw new Error(T`${'p'} стоит между 0 и 1`); let t = Math.log(start / (1 - start)), base = 0;
  for (let e = 0; e < n; e++) {
    const p = 1 / (1 + Math.exp(-t)); let s = 0, g = 0, steps = 0; const moves = [];
    while (s < 3 && steps < 1000) { const right = u() < p; moves.push(right); s = Math.max(0, s + (right === (s !== 1) ? 1 : -1)); steps++; }
    moves.forEach((right, i) => { g += (i - steps - (number(b) ? base : 0)) * ((right ? 1 : 0) - p); }); // the return from the move i on is i - steps
    t = Math.max(-8, Math.min(8, t + alpha * g)); if (b) base += 0.05 * (-steps / 2 - base);
    out.push(1 / (1 + Math.exp(-t)));
  }
  return Object.assign(out, { about: () => [T`эпизодов ${n}`] });
}

// ---------- estimates of a gradient ----------

const softmax = (t) => { const m = Math.max(...t), e = t.map((x) => Math.exp(x - m)), s = e.reduce((a, b) => a + b, 0); return e.map((x) => x / s); };
/** n estimates (r - b)(1[a = i] - π_i) for levers with means q and noise 1, their exact mean and the exact sum of their variances. */
function estimates(q, t, b, n, seed) {
  if (![q, t].every((v) => isVector(v) && v.every(isNumber)) || q.length !== t.length || q.length < 2 || q.length > 6) throw new Error(T`Нужны средние рычагов и столько же предпочтений: (1, 0.5, 0), (0, 0, 0)`);
  const u = dice(seed), p = softmax(t), mean = p.map((x, i) => x * (q[i] - q.reduce((s, y, j) => s + y * p[j], 0)));
  const list = Array.from({ length: n }, () => { let x = u(), a = 0; while (a < p.length - 1 && (x -= p[a]) >= 0) a++; const r = q[a] + bell(u) - b; return p.map((y, i) => r * (+(i === a) - y)); });
  const spread = q.reduce((s, x, a) => s + p[a] * ((x - b) ** 2 + 1) * p.reduce((z, y, i) => z + (+(i === a) - y) ** 2, 0), 0) - mean.reduce((s, x) => s + x * x, 0); // exact, not of the list
  return { p, mean, list, spread };
}

// ---------- a continuous action ----------

/** Policy gradient for a normal policy N(μ, σ²) and the reward -(a - goal)²: [μ, σ] after n steps with batches of 16. */
function steer(goal, start, alpha, n, seed) {
  const u = dice(seed); let [m, l] = [start[0], Math.log(start[1])]; const way = [[m, Math.exp(l)]];
  for (let k = 0; k < n; k++) {
    const s = Math.exp(l), a = Array.from({ length: 16 }, () => m + s * bell(u)), r = a.map((x) => -((x - goal) ** 2)), base = r.reduce((x, y) => x + y, 0) / 16; let gm = 0, gl = 0;
    a.forEach((x, i) => { gm += ((r[i] - base) * (x - m)) / (s * s) / 15; gl += ((r[i] - base) * (((x - m) / s) ** 2 - 1)) / 15; });
    m += alpha * gm; if (!(Math.abs(m) < 1e9)) throw new Error(T`Среднее ушло в бесконечность, уменьши шаг`); l = Math.max(-5, Math.min(2, l + alpha * gl)); way.push([m, Math.exp(l)]);
  }
  return way;
}
const steered = (goal, start, alpha, n, seed = 1) => { if (!isVector(start) || start.length !== 2) throw new Error(T`Начало это среднее и разброс: (0, 1)`); positive(start[1], 'σ'); positive(alpha, 'α'); return steer(number(goal), start, alpha, whole(n, 0, 2000), whole(seed, 1, 100000)); };

/** Sums of later errors, each step further multiplied by m once more: A_t = δ_t + m A_{t+1}. */
function credit(d, m) {
  if (!isVector(d) || !d.every(isNumber) || d.length > 12) throw new Error(T`Нужны ошибки по шагам, не больше двенадцати: credit((1, -1, 2), 0.45)`);
  const out = [...d]; for (let i = d.length - 2; i >= 0; i--) out[i] += chance(m, 'γλ') * out[i + 1]; return out;
}
const clipped = (r, A, e) => Math.min(r * A, Math.max(1 - e, Math.min(1 + e, r)) * A);

export const SLOPE = {
  corridor: { args: 1, f: (p) => blindValues(chance(p))[0] },
  reinforce: { args: [3, 5], f: reinforce },
  softmax: { args: 1, f: (t) => { if (!isVector(t)) throw new Error(T`Нужны предпочтения: (1, 0, 0)`); return softmax(t); } },
  spread: { args: 3, f: (q, t, b) => estimates(q, t, number(b), 1, 1).spread },
  credit: { args: 2, f: credit },
  clip: { args: 3, f: (r, A, e) => clipped(number(r), number(A), chance(e, 'ε')) },
  steer: { args: [4, 5], f: (g, s, a, n, k) => steered(g, s, a, n, k).at(-1) },
};

export const SLOPE_SHAPES = {
  blind: { // the corridor of three cells; the agent does not know in which one it is
    args: 1, fixed: true, color: blue,
    make([p]) { return { p: chance(p), v: blindValues(p) }; },
    describe: ({ v }) => [Number.isFinite(v[0]) ? T`ценность первой клетки ${show(v[0], 4)}` : T`агент ходит по кругу вечно`],
    draw(plane, { p, v }) {
      const side = 1 / plane.view.scale;
      for (let i = 0; i < 4; i++) {
        const z = [i + 1, 1]; plane.line(square(z), { color: colors.axis, width: 1.6, closed: true });
        const [a, b] = plane.px(z);
        if (i === 3) { plane.line(square(z, 0.44), { color: orange(), width: 2.6, closed: true }); centered(plane, T`конец`, a, b, orange(), Math.min(18, side * 0.2)); continue; }
        const way = i === 1 ? -1 : 1; // where "right" really leads
        centered(plane, Number.isFinite(v[i]) ? brief(v[i]) : '−∞', a, b - side * 0.24, colors.ink, Math.min(20, side * 0.22));
        for (const [prob, dir] of [[p, way], [1 - p, -way]]) if (prob > 0.01) plane.arrow([z[0], 0.86], [z[0] + dir * (0.08 + 0.34 * prob), 0.86], { color: blue(), width: 1.5 + 2.5 * prob });
      }
    },
  },
  cloud: { // every estimate of the gradient is a point: its first two coordinates; the orange arrow is the exact mean
    args: [3, 4], fixed: true, color: blue,
    make([q, t, b, k = 1]) { return estimates(q, t, number(b), 300, whole(k, 1, 100000)); },
    describe: ({ mean, spread }) => [T`точный градиент ${show(mean, 3)}`, T`разброс оценок ${show(spread, 4)}`],
    draw(plane, { list, mean }) {
      for (const g of list) plane.dot([g[0], g[1]], 2.6, blue(), null);
      const some = list.reduce((s, g) => [s[0] + g[0] / list.length, s[1] + g[1] / list.length], [0, 0]);
      plane.dot(some, 6.5, colors.paper, colors.ink, 2.4); plane.arrow([0, 0], [mean[0], mean[1]], { color: orange(), width: 4 });
    },
  },
  credits: { // errors of the steps next to what every move gets for them
    args: 2, fixed: true, color: blue,
    make([d, m]) { return { d: [...d], A: credit(d, m) }; },
    describe: ({ A }) => [T`преимущества ${A.map((x) => show(x, 3)).join('; ')}`],
    draw(plane, { d, A }) {
      const bar = (x, y, color) => { plane.line([[x - 0.17, 0], [x + 0.17, 0], [x + 0.17, y], [x - 0.17, y]], { color, width: 2, closed: true, fill: color, alpha: 0.45 }); const [a, b] = plane.px([x, y]); centered(plane, brief(y), a, b + (y < 0 ? 15 : -15), colors.ink, 14); };
      d.forEach((y, i) => { bar(i + 0.8, y, orange()); bar(i + 1.2, A[i], blue()); });
    },
  },
  shelf: { // the goal of PPO against the ratio of probabilities, for the advantage A
    args: 3, fixed: true, color: blue,
    make([r, A, e]) { return { r: number(r), A: number(A), e: chance(e, 'ε') }; },
    describe: ({ r, A, e }) => { const h = 1e-6, y = clipped(r, A, e), [a, b] = [(y - clipped(r - h, A, e)) / h, (clipped(r + h, A, e) - y) / h].map((x) => (Math.abs(x) < 1e-4 ? 0 : x)); return [Math.abs(a - b) > 1e-3 ? T`цель ${show(y, 4)}, здесь излом: слева наклон ${show(a, 3)}, справа ${show(b, 3)}` : T`цель ${show(y, 4)}, наклон ${show(a, 3)}`]; },
    draw(plane, { r, A, e }) {
      const xs = Array.from({ length: 251 }, (_, i) => i / 100), far = 50;
      for (const x of [1 - e, 1 + e]) plane.line([[x, -far], [x, far]], { color: colors.axis, width: 1.2, dash: [4, 5] });
      plane.line(xs.map((x) => [x, x * A]), { color: colors.ink, width: 1.4, dash: [6, 5] });
      plane.line(xs.map((x) => [x, clipped(x, A, e)]), { color: blue(), width: 3.4 });
      plane.dot([r, clipped(r, A, e)], 7.5, orange());
    },
  },
  bellcurve: { // a normal policy over the axis of actions, the chosen action and where it pulls the mean
    args: [3, 4], fixed: true, color: blue,
    make([m, s, a, R = 1]) { return { m: number(m), s: positive(s, 'σ'), a: number(a), R: number(R) }; },
    describe: ({ m, s, a, R }) => [T`производная логарифма по μ ${show((a - m) / (s * s), 4)}, по ln σ ${show(((a - m) / s) ** 2 - 1, 4)}`, T`сдвиг среднего в сторону ${show((R * (a - m)) / (s * s), 4)}`],
    draw(plane, { m, s, a, R }) {
      const f = (x) => Math.exp(-((x - m) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI)), xs = Array.from({ length: 241 }, (_, i) => m + s * (i / 30 - 4));
      plane.line([...xs.map((x) => [x, f(x)]), [xs.at(-1), 0], [xs[0], 0]], { width: 0, closed: true, fill: blue(), alpha: 0.22 }); plane.line(xs.map((x) => [x, f(x)]), { color: blue(), width: 3 });
      plane.line([[m, 0], [m, f(m)]], { color: blue(), width: 1.4, dash: [4, 4] }); plane.line([[a, 0], [a, f(a)]], { color: colors.ink, width: 1.4 }); plane.dot([a, 0], 6.5, colors.ink);
      const pull = Math.max(-2, Math.min(2, (R * (a - m)) / (s * s) / 4)); const y = Math.min(f(m) + 0.06, plane.at(0, 22)[1]); if (Math.abs(pull) > 0.01) plane.arrow([m, y], [m + pull, y], { color: orange(), width: 3.4 });
    },
  },
  steering: { // the way of μ, and the strip of one σ on both sides, over the steps of learning
    args: [4, 5], fixed: true, color: blue,
    make([goal, start, alpha, n, k]) { return { goal: number(goal), way: steered(goal, start, alpha, n, k) }; },
    describe: ({ way }) => [T`в конце μ = ${show(way.at(-1)[0], 4)}, σ = ${show(way.at(-1)[1], 3)}`],
    draw(plane, { goal, way }) {
      plane.line([[0, goal], [way.length, goal]], { color: orange(), width: 2, dash: [6, 5] });
      plane.line([...way.map(([m, s], k) => [k, m + s]), ...way.map(([m, s], k) => [k, m - s]).reverse()], { width: 0, closed: true, fill: blue(), alpha: 0.22 });
      plane.line(way.map(([m], k) => [k, m]), { color: blue(), width: 3 });
    },
  },
};
export const blindPanel = {
  label: 'Итог от p', title: 'Ценность первой клетки при любой вероятности p сказать «вправо»', when: (items) => ofType(items, 'blind').length > 0,
  draw(plane, { items }) {
    const [shape] = ofType(items, 'blind'); if (!shape) return { empty: T`Напиши blind(0.5), и здесь появится кривая.` };
    const line = Array.from({ length: 99 }, (_, i) => [(i + 1) / 100, blindValues((i + 1) / 100)[0]]);
    fit(plane, -0.03, 1.03, -60, 0); plane.axes(); plane.line(line, { color: blue(), width: 3 });
    const best = 2 - Math.SQRT2; plane.line([[best, 0], [best, blindValues(best)[0]]], { color: colors.ink, width: 1.2, dash: [4, 4] });
    if (Number.isFinite(shape.v[0])) plane.dot([shape.p, Math.max(-60, shape.v[0])], 6.5, orange());
    return { title: Number.isFinite(shape.v[0]) ? T`При p = ${show(shape.p, 3)} ценность ${brief(shape.v[0])}` : T`При такой p до конца не дойти` };
  },
};
