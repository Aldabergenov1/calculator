// Information in learning: scores turned into probabilities, a reader who remembers, the price of a model, a bound for what cannot be computed.
import { T, getLang } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isMatrix, isVector, number, round, show } from '../../engine/values.js';
import { hash, uniform } from '../chance/trials.js';
import { FONT, box, clamp, extra, needed, put, ruler } from './columns.js';
import { entropy, lawOf, letter, weight, whole } from './law.js';
import { PASSAGE } from './texts.js';

const sum = (list) => list.reduce((a, b) => a + b, 0);
const scores = (z) => { if (!isVector(z)) throw new Error(T`Нужны оценки классов: (2, 1, 0)`); return z; };
/** Probabilities of the classes with the scores z at the temperature t. */
export function softmax(z, t = 1) { if (!(number(t) > 0)) throw new Error(T`Температура должна быть больше нуля`); const most = Math.max(...scores(z)), raw = z.map((x) => Math.exp((x - most) / t)), all = sum(raw); return raw.map((x) => x / all); }

export const pull = { // pull(z, k): probabilities of the classes; the arrows show where a step against the gradient takes them, p − y with the other sign, when k is the right class
  args: 2, color: needed,
  make([z, k]) { const p = softmax(z); whole(1, p.length, k); return { p, k, z, handles: z.map((x, j) => ({ arg: 0, part: j, at: [(j + 0.5) / z.length, p[j]], value: ([, y]) => { const rest = sum(z.filter((_, i) => i !== j).map((v) => Math.exp(v))), q = clamp(y, 0.002, 0.998); return round(Math.log(rest * q / (1 - q)), 2); } })) }; },
  describe: ({ p, k }) => [T`потеря, бит: ${show(weight(p[k - 1]), 4)}`, T`градиент p − y: ${show(p.map((x, j) => x - (j === k - 1)), 3)}`],
  draw(plane, { p, k }) {
    const wide = 1 / p.length, unit = wide / plane.view.scale;
    ruler(plane); plane.line([[0, 0], [1, 0]], { color: colors.axis, width: 1.5 });
    p.forEach((x, j) => {
      const a = (j + 0.1) * wide, b = (j + 0.9) * wide, right = j === k - 1, goal = right ? 1 : 0, at = (j + 0.72) * wide;
      box(plane, a, b, 0, x, { fill: needed(), alpha: right ? 0.6 : 0.28, width: 0 }); box(plane, a, b, 0, x, { color: needed(), width: right ? 2.5 : 1.5 });
      if (right) box(plane, a, b, 0, 1, { color: colors.ink, width: 1.5, dash: [5, 5] });
      if (Math.abs(goal - x) > 12 * plane.scaleY) plane.arrow([at, x], [at, x + (goal - x) * 0.92], { color: extra(), width: 3.5 });
      if (unit > 30) put(plane, letter(j), [(j + 0.5) * wide, -13 * plane.scaleY], Infinity, colors.ink, 16);
      if (unit > 44) put(plane, show(x, 2), [(j + 0.3) * wide, x + 12 * plane.scaleY], Infinity, colors.ink, 14);
    });
  },
};

// ---------- a source with a memory ----------

function chainOf(P) { if (!isMatrix(P) || P.m.length !== P.m[0].length) throw new Error(T`Нужна таблица переходов: [0.9, 0.1; 0.5, 0.5]`); return P.m.map((row) => { try { return lawOf(row); } catch { throw new Error(T`В каждой строке сумма вероятностей должна быть 1`); } }); }
/** Shares of the states in a long record: the law that a step does not change. */
export function steady(P) {
  const rows = chainOf(P); let p = rows.map(() => 1 / rows.length);
  for (let k = 0; k < 4000; k++) { const next = rows[0].map((_, j) => sum(rows.map((row, i) => p[i] * (0.5 * row[j] + 0.5 * (i === j))))), far = Math.max(...next.map((x, j) => Math.abs(x - p[j]))); p = next; if (far < 1e-14) break; } // half of a step: a chain that goes in circles settles too
  return p;
}
/** Bits per step when the previous state is known. */
export const pace = (P) => { const rows = chainOf(P); return sum(steady(P).map((x, k) => x * entropy(rows[k]))); };
const STEP = hash('state');
export const record = { // record(P, n): n steps of the chain as colored cells and the price of every step for a reader who knows P
  args: 2, color: needed,
  make([P, n]) {
    const rows = chainOf(P), start = steady(P); whole(2, 2000, n);
    return { rows, start, n, rate: pace(P), alone: entropy(start) };
  },
  states({ rows, start, n }, seed) { const pick = (law, u) => { let k = 0; while (k < law.length - 1 && u >= law[k]) u -= law[k++]; return k; }, out = [pick(start, uniform(seed, STEP, 1))]; for (let k = 1; k < n; k++) out.push(pick(rows[out[k - 1]], uniform(seed, STEP, k + 1))); return out; },
  describe: ({ rate, alone }) => [T`бит на шаг с памятью: ${show(rate, 4)}`, T`без памяти: ${show(alone, 4)}`],
  draw(plane, shape, { options, s }) {
    const { rows, start, n, rate, alone } = shape, all = record.states(shape, options.seed ?? 1), got = Math.round(n * s), wide = 1 / n, high = 26 * plane.scaleY, unit = wide / plane.view.scale; let paid = 0;
    ruler(plane);
    all.slice(0, got).forEach((x, k) => { const b = weight(k ? rows[all[k - 1]][x] : start[x]); paid += b; box(plane, k * wide, (k + 1) * wide, 0, b, { fill: needed(), alpha: 0.4, width: 0 }); box(plane, k * wide, (k + 1) * wide, -high * 1.3, -high * 0.3, { fill: colors.series[2 + (x % 6)], alpha: 0.75, width: 0 }); if (unit > 13) put(plane, letter(x), [(k + 0.5) * wide, -high * 0.8], Infinity, colors.ink, 14); });
    const apart = Math.max(0, 17 - (alone - rate) / plane.scaleY) / 2; // the labels of close lines step aside
    for (const [y, color, text, by] of [[rate, colors.ink, show(rate, 3), apart], [alone, extra(), show(alone, 3), -apart]]) { plane.line([[0, y], [1, y]], { color, dash: [7, 5], width: 2 }); plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle'; plane.write(text, plane.px([1, 0])[0] + 8, plane.px([0, y])[1] + by, color, `italic 17px ${FONT}`); }
  },
};

/** Bits paid for every letter by a reader who looks back at most k letters and learns on the way. An unseen letter is passed on to a shorter context. */
export function letters(text, k) {
  const alphabet = new Set(text).size, seen = Array.from({ length: k + 1 }, () => new Map());
  return Array.from(text, (c, at) => {
    let p = 1 / alphabet; const here = [];
    for (let j = 0; j <= Math.min(k, at); j++) { const past = text.slice(at - j, at); let node = seen[j].get(past); if (!node) seen[j].set(past, node = { all: 0, by: new Map() }); here.push(node); if (node.all) { const kinds = node.by.size; p = ((node.by.get(c) || 0) + kinds * p) / (node.all + kinds); } }
    for (const node of here) { node.all++; node.by.set(c, (node.by.get(c) || 0) + 1); }
    return -Math.log2(p);
  });
}
const passage = () => PASSAGE[getLang()] ?? PASSAGE.en, known = new Map(), priced = (k) => { const key = `${getLang()}/${k}`; if (!known.has(key)) known.set(key, letters(passage(), k)); return known.get(key); };
export const reader = { // reader(k, n): the letter number n of a passage and its neighbours; the height is the price of a letter for a reader who remembers k previous ones
  args: 2, color: needed,
  make([k, n]) { whole(0, 6, k); return { k, n: Math.min(whole(1, 5000, n), passage().length) }; },
  describe({ k, n }) { const all = priced(k).slice(0, n); return [T`бит на букву за ${n} букв: ${show(sum(all) / n, 4)}`, T`вторая половина текста: ${show(sum(priced(k).slice(passage().length / 2)) / (passage().length / 2), 4)}`]; },
  draw(plane, { k, n }) {
    const text = passage(), all = priced(k), shown = clamp(Math.floor(1 / plane.view.scale / 13), 12, 36), from = clamp(n - Math.round((2 * shown) / 3), 0, Math.max(0, text.length - shown)), wide = 1 / shown;
    ruler(plane); plane.line([[0, 0], [1, 0]], { color: colors.axis, width: 1.5 });
    for (let j = 0; j < shown; j++) { const at = from + j; box(plane, (j + 0.06) * wide, (j + 0.94) * wide, 0, all[at], { fill: at === n - 1 ? extra() : needed(), alpha: at < n ? 0.5 : 0.15, width: 0 }); put(plane, text[at] === ' ' ? '·' : text[at], [(j + 0.5) * wide, -13 * plane.scaleY], Infinity, at < n ? colors.ink : colors.label, clamp((1.25 * wide) / plane.view.scale, 9, 18)); }
    const mean = sum(all.slice(0, n)) / n; plane.line([[0, mean], [1, mean]], { dash: [7, 5], width: 2 }); plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle'; plane.write(show(mean, 3), plane.px([1, 0])[0] + 8, plane.px([0, mean])[1], colors.ink, `italic 17px ${FONT}`);
  },
};

// ---------- the price of a model ----------

const POINT = hash('point'), TRUTH = (x) => 0.5 + 0.9 * (x - 0.15) * (x - 0.55) * (x - 0.95) * 9; // a cubic on the segment from 0 to 1
/** n points of the curve with normal noise of the deviation s. */
export function cloud(n, s, seed) { return Array.from({ length: n }, (_, k) => { const x = (k + 0.5) / n, u = uniform(seed, POINT, 2 * k + 1), v = uniform(seed, POINT, 2 * k + 2); return [x, TRUTH(x) + s * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)]; }); }
/** The least squares polynomial of the degree k: { f, square: the mean square of what is left }. */
export function polynomial(points, k) {
  // Orthogonal polynomials on the points themselves: exact enough for the degree 9, where powers of x would spoil the sums.
  const basis = [], dot = (a, b) => sum(a.map((x, i) => x * b[i])), xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), left = [...ys], parts = [];
  for (let j = 0; j <= k; j++) { let v = j ? basis[j - 1].v.map((x, i) => x * xs[i]) : xs.map(() => 1); const back = basis.map((b) => { const c = dot(v, b.v); v = v.map((x, i) => x - c * b.v[i]); return c; }), size = Math.sqrt(dot(v, v)); v = v.map((x) => x / size); basis.push({ v, back, size }); const c = dot(left, v); parts.push(c); left.forEach((_, i) => { left[i] -= c * v[i]; }); }
  const f = (x) => { const now = []; let y = 0; for (let j = 0; j <= k; j++) { let v = j ? now[j - 1] * x : 1; basis[j].back.forEach((c, i) => { v -= c * now[i]; }); now.push(v / basis[j].size); y += parts[j] * now[j]; } return y; };
  return { f, square: dot(left, left) / points.length };
}
const MOST = 9;
/** Bits of the data at the precision 0.01 and bits of the k + 1 parameters, a half of log2 n for each; the noise is known. */
export function bill(points, k, s) { const n = points.length, { square } = polynomial(points, k); return { data: n * (Math.log2((s * Math.sqrt(2 * Math.PI)) / 0.01) + square / (2 * s * s * Math.LN2)), model: ((k + 1) * Math.log2(n)) / 2 }; }
const seedOf = (options) => options?.seed ?? 1, checked = ([n, s]) => { whole(MOST + 3, 400, n); if (!(number(s) >= 0.01 && s <= 2)) throw new Error(T`Отклонение шума от 0.01 до 2`); return { n, s }; };
export const fitted = { // fitted(n, s, k): n noisy points of a hidden curve and the best polynomial of the degree k
  args: 3, color: needed, make: ([n, s, k]) => ({ ...checked([n, s]), k: whole(0, MOST, k) }),
  describe({ n, s, k }, item, scene, options) { const points = cloud(n, s, seedOf(options)), { data, model } = bill(points, k, s), other = cloud(n, s, seedOf(options) + 1000), { f } = polynomial(points, k); return [T`бит: данные ${show(data, 4)}, модель ${show(model, 3)}, всего ${show(data + model, 4)}`, T`ошибка на этих точках ${show(Math.sqrt(polynomial(points, k).square), 3)}, на новых ${show(Math.sqrt(sum(other.map(([x, y]) => (y - f(x)) ** 2)) / n), 3)}`]; },
  draw(plane, { n, s, k }, { options }) { const points = cloud(n, s, seedOf(options)), { f } = polynomial(points, k); plane.line(Array.from({ length: 201 }, (_, i) => [i / 200, TRUTH(i / 200)]), { color: colors.label, dash: [6, 5], width: 2 }); plane.line(Array.from({ length: 301 }, (_, i) => [i / 300, f(i / 300)]), { color: extra(), width: 3 }); for (const z of points) plane.dot(z, 4, needed()); },
};
export const totals = { // totals(n, s): for every degree the bits of the data and the bits of the parameters, counted from the smallest sum
  args: 2, color: needed, make: ([n, s]) => checked([n, s]),
  describe({ n, s }, item, scene, options) { const points = cloud(n, s, seedOf(options)), all = Array.from({ length: MOST + 1 }, (_, k) => { const { data, model } = bill(points, k, s); return data + model; }); return T`дешевле всего степень ${all.indexOf(Math.min(...all))}`; },
  draw(plane, { n, s }, { options }) {
    const points = cloud(n, s, seedOf(options)), all = Array.from({ length: MOST + 1 }, (_, k) => bill(points, k, s)), floor = Math.min(...all.map((x) => x.data)), least = Math.min(...all.map((x) => x.data + x.model)), wide = 1 / all.length, unit = wide / plane.view.scale;
    ruler(plane); plane.line([[0, 0], [1, 0]], { color: colors.axis, width: 1.5 });
    all.forEach(({ data, model }, k) => { const a = (k + 0.1) * wide, b = (k + 0.9) * wide, y = data - floor, best = data + model === least; box(plane, a, b, 0, y, { fill: needed(), alpha: 0.45, width: 0 }); box(plane, a, b, y, y + model, { fill: extra(), alpha: 0.5, width: 0 }); if (best) box(plane, a, b, 0, y + model, { color: colors.ink, width: 2.5 }); if (unit > 14) put(plane, String(k), [(k + 0.5) * wide, -13 * plane.scaleY], Infinity, best ? colors.ink : colors.label, 15); });
  },
};

// ---------- a bound for the evidence ----------

const joints = (p) => { if (!isVector(p) || p.some((x) => x < 0) || !(sum(p) > 0 && sum(p) <= 1 + 1e-9)) throw new Error(T`Нужны совместные вероятности P(x, z), в сумме не больше 1: (0.3, 0.1)`); return p; };
/** What z may be after x has been seen. */
export const posterior = (p) => { const all = sum(joints(p)); return p.map((x) => x / all); };
/** The bound: the mean over q of log2(p/q). */
export function elbo(p, q) { joints(p); const law = lawOf(q); if (law.length !== p.length) throw new Error(T`У двух распределений должно быть поровну исходов`); const value = sum(law.map((x, k) => (x > 0 ? x * Math.log2(p[k] / x) : 0))); if (value === -Infinity) throw new Error(T`Бесконечно: q верит в то, чего не бывает`); return value; }
export const levels = { // levels(p, q): columns q wide and log2(q/p) high; they are level only if q is the posterior, and then the height is the weight of x
  args: 2, color: needed,
  make([p, q]) {
    const law = lawOf(q), bound = elbo(p, q), exact = -Math.log2(sum(p)), ends = law.reduce((all, w) => [...all, all.at(-1) + w], [0]);
    const handles = law.slice(1).map((_, k) => ({ arg: 1, parts: [k, k + 1], at: [ends[k + 1], 0], value: ([x]) => { const two = q[k] + q[k + 1], least = Math.min(0.01, two / 2), left = round(clamp(x - ends[k], least, two - least), 2); return [left, two - left]; } }));
    return { p, law, ends, bound, exact, handles };
  },
  describe: ({ bound, exact }) => [T`ELBO: ${show(bound, 4)}, log2 P(x): ${show(-exact, 4)}`, T`разрыв: ${show(Math.max(0, -exact - bound), 4)}`],
  draw(plane, { p, law, ends, bound, exact }) {
    const unit = 1 / plane.view.scale;
    law.forEach((q, k) => {
      if (!q) return; const y = Math.log2(q / p[k]), [a, b] = [ends[k], ends[k + 1]], low = Math.min(y, exact), text = show(y, 3);
      box(plane, a, b, Math.min(0, low), Math.max(0, low), { fill: needed(), alpha: 0.3, width: 0 });
      if (y > exact + 1e-9) box(plane, a, b, exact, y, { fill: extra(), alpha: 0.45, width: 0 }); else if (y < exact - 1e-9) box(plane, a, b, y, exact, { color: needed(), width: 1.5, dash: [4, 4] });
      box(plane, a, b, 0, y, { color: y > exact ? extra() : needed(), width: 2 });
      if (q * unit > 15) put(plane, `z${k + 1}`, [(a + b) / 2, 14 * plane.scaleY], Infinity, colors.ink, 16); if (q * unit > 8 * text.length) put(plane, text, [(a + b) / 2, Math.max(y, exact) + 13 * plane.scaleY]);
    });
    for (const [y, color] of [[exact, colors.ink], [-bound, extra()]]) plane.line([[0, y], [1, y]], { color, dash: [7, 5], width: 2 });
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle'; const [x, at] = plane.px([1, exact]); plane.write(show(exact, 3), x + 8, at, colors.ink, `italic 17px ${FONT}`);
    if (-bound - exact > 17 * plane.scaleY) plane.write(show(-bound, 3), x + 8, plane.px([1, -bound])[1], extra(), `italic 17px ${FONT}`);
  },
};
