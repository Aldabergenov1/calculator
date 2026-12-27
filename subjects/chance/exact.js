// Exact answers. Discrete sources are gone through value by value. A continuous source is a number u from 0 to 1 put into the inverse of its cdf,
// so a probability is a length on the segment of u: the ends of an event are found by halving. Two continuous sources need one more integral,
// three or more are left to experiments. The segment of u is seen through t = ln(u/(1 - u)), which gives the tails as much room as the middle.
import { T } from '../../engine/i18n.js';
import { isHidden, isNumber } from '../../engine/values.js';
import { cellLaw, place } from './laws.js';
import { inWorld, lawIn, outcomes } from './trials.js';

const MOST = 3e5;    // outcomes; more would be felt while a slider moves
const ROUGH = 20000; // experiments when there is no exact answer
const END = 34, left = (t) => 1 / (1 + Math.exp(-t)), right = (t) => 1 / (1 + Math.exp(t));
/** Length of the segment of u between two places of t, without losing digits near one. */
const length = (a, b) => (a > 0 ? right(a) - right(b) : left(b) - left(a));

const grids = new Map();
/** Places of t that cut u into n equal parts, and beyond them places at even steps up to the ends: nothing wider than 1/n is missed. */
function grid(n) {
  if (!grids.has(n)) {
    const inner = Array.from({ length: n - 1 }, (_, k) => Math.log((k + 1) / (n - k - 1))), edge = inner.at(-1), steps = Math.ceil((END - edge) / 0.35), tail = Array.from({ length: steps }, (_, k) => edge + ((END - edge) * (k + 1)) / steps);
    grids.set(n, [...tail.map((t) => -t).reverse(), ...inner, ...tail]);
  }
  return grids.get(n);
}

/** Sources on which the values depend, parameters first; null if some of them have no exact law together. */
export function sourcesOf(values) {
  const found = new Map(), seen = new Set(), inside = new Set();
  let fine = true;
  (function look(list) {
    for (const v of list) {
      if (!isHidden(v) || seen.has(v)) continue;
      seen.add(v);
      if (v.many) { fine = false; continue; }
      if (v.inside) { for (const x of v.inside) { if (inside.has(x)) fine = false; inside.add(x); } } else look(v.of);
      if (v.label) found.set(v.label, v);
    }
  })(values);
  if ([...inside].some((x) => seen.has(x) || (x.label && found.has(x.label)))) fine = false; // two numbers of one sample know about each other
  return fine ? [...found.values()] : null;
}

/** fixed: names of sources whose values are given, name -> value. What is to be integrated: { steps: sources gone through one inside another, scan: the last continuous one or null }, null if it is too much. */
function plan(values, fixed = new Map()) {
  const sources = sourcesOf(values)?.filter((s) => !fixed.has(s.label));
  if (!sources) return null;
  const known = new Map(fixed), world = { known }, wide = [], needed = new Set();
  let count = 1;
  for (const s of sources) {
    const law = lawIn(s, world);
    known.set(s.label, law.pick(0.5, 0.5));
    if (law.values) count *= law.values.length; else wide.push(s);
    for (const p of sourcesOf(s.of) || []) needed.add(p.label);
  }
  const free = wide.filter((s) => !needed.has(s.label)), alone = values.map((v) => (sourcesOf([v]) || []).filter((s) => wide.includes(s))).filter((list) => list.length === 1).map(([s]) => s);
  const scan = free.findLast((s) => alone.includes(s)) ?? free.at(-1) ?? null; // a narrow condition on one source is found only by scanning this source
  if (count > MOST || wide.length - (scan ? 1 : 0) > 1 || (wide.length && count > 2000)) return null;
  let places = null; // with two continuous sources the scan is rough, so the ends of events about the scanned source alone are found beforehand
  if (wide.length > 1) {
    const own = values.filter((v) => { const list = sourcesOf([v]) || []; return list.length === 1 && list[0] === scan; }), law = scan && lawIn(scan, { known }), ends = [];
    for (const v of own) pieces((t) => inWorld(v, { known: new Map([[scan.label, place(law, left(t), right(t))]]) }), 3000, (a, b) => (a === 0 || a === 1) && (b === 0 || b === 1) && a !== b, (x, a) => x === a, (a, b) => { ends.push(a, b); });
    const jumps = ends.filter((t, k) => k && k < ends.length - 1 && !grid(3000).includes(t));
    places = jumps.length ? [...new Set([...grid(200), ...jumps, ...jumps.slice(1).map((t, k) => (t + jumps[k]) / 2)])].sort((a, b) => a - b) : null;
  }
  return { steps: sources.filter((s) => s !== scan), scan, wide: wide.length, places };
}

/** Adaptive Simpson rule for a function with several values, from the first of the places to the last. */
function simpson(f, places, size) {
  const add = (x, y, k) => x.map((v, i) => v + k * y[i]), rule = (h, x, y, z) => x.map((v, i) => (h / 6) * (v + 4 * y[i] + z[i]));
  const go = (l, r, fl, fm, fr, whole, depth) => {
    const m = (l + r) / 2, x = f((l + m) / 2), y = f((m + r) / 2), one = rule(m - l, fl, x, fm), two = rule(r - m, fm, y, fr), both = add(one, two, 1), gap = Math.max(...both.map((v, i) => Math.abs(v - whole[i]) / size));
    if (depth <= 0 || gap < 1e-7) return both.map((v, i) => v + (v - whole[i]) / 15);
    return add(go(l, m, fl, x, fm, one, depth - 1), go(m, r, fm, y, fr, two, depth - 1), 1);
  };
  const ends = places.map(f), middles = places.slice(1).map((r, k) => f((places[k] + r) / 2)), rough = middles.map((y, k) => rule(places[k + 1] - places[k], ends[k], y, ends[k + 1]));
  size = Math.max(size, ...ends[0].map((_, i) => rough.reduce((s, part) => s + Math.abs(part[i]), 0))); // the precision is relative to the answer
  return rough.map((whole, k) => go(places[k], places[k + 1], ends[k], middles[k], ends[k + 1], whole, 20)).reduce((a, b) => add(a, b, 1));
}

/**
 * The integral over all outcomes. point(usual values) is a list of numbers for one outcome; line(at, fine) is the same for a whole segment of the scanned
 * source, at(t) are the usual values there. size: how large the answer is, for the precision. Returns the list of sums, null if there are too many outcomes.
 */
function integrate(values, { point, line, size = 1, fixed }) {
  const road = plan(values, fixed);
  if (!road) return null;
  const { steps, scan, wide, places } = road, known = new Map(fixed), world = { known }, all = () => values.map((v) => inWorld(v, world));
  const go = (k) => {
    if (k === steps.length) {
      if (!scan) return point(all());
      const law = lawIn(scan, world);
      return line((t) => { known.set(scan.label, place(law, left(t), right(t))); return all(); }, wide === 1, places);
    }
    const s = steps[k], law = lawIn(s, world);
    if (law.values) {
      let sum = null;
      law.values.forEach((x, j) => { if (!(law.probs[j] > 0)) return; known.set(s.label, x); const part = go(k + 1); sum = sum ? sum.map((v, i) => v + law.probs[j] * part[i]) : part.map((v) => law.probs[j] * v); });
      return sum;
    }
    return simpson((t) => { known.set(s.label, place(law, left(t), right(t))); const w = left(t) * right(t); return go(k + 1).map((v) => v * w); }, grid(20), size);
  };
  return go(0);
}

/** Tells jumps from steep places by the two steps before: one step may be zero by chance, as at the bottom of a parabola. */
function leaps() {
  let before = Infinity, last = Infinity;
  return (d) => { const usual = Math.max(before, last); before = last; last = d; return d > 1e-9 && d > 40 * usual + 1e-3; };
}

/** Cuts the segment of t into pieces where the state does not jump: calls visit(from, to, values at from, values at to). near(x, a, b): is x of the kind of a? */
function pieces(at, n, jumps, near, visit, places = grid(n)) {
  let a = places[0], x = at(a);
  for (let k = 1; k < places.length; k++) {
    const b = places[k], y = at(b);
    if (!jumps(x, y)) visit(a, b, x, y); else {
      let l = a, r = b, xl = x, xr = y;
      for (let j = 0; j < 46; j++) { const m = (l + r) / 2, z = at(m); if (near(z, xl, xr)) { l = m; xl = z; } else { r = m; xr = z; } }
      visit(a, l, x, xl); visit(r, b, xr, y);
    }
    a = b; x = y;
  }
}

const isTrue = (x) => { if (x !== 0 && x !== 1) throw new Error(T`Вероятность бывает у события, например P(X > 2)`); return x === 1; };
const never = () => { throw new Error(T`Условие никогда не выполняется`); };

const answers = new WeakMap(); // list of events -> answer; the row asks once for its value and once more for the line under it
/** Probability that all events happen if all conditions do: { value, exact }. */
export function probability(events, given = []) {
  if (answers.has(events)) return answers.get(events);
  const state = (all) => { const xs = all.map(isTrue); return !xs.slice(events.length).every(Boolean) ? 0 : xs.slice(0, events.length).every(Boolean) ? 2 : 1; }; // no condition, only the condition, both
  const values = [...events, ...given], pair = (s) => [+(s === 2), +(s > 0)];
  let sums = integrate(values, {
    point: (all) => pair(state(all)),
    line(at, fine, places) { const out = [0, 0]; pieces((t) => state(at(t)), fine ? 2400 : 240, (a, b) => a !== b, (x, a) => x === a, (a, b, s) => { const w = length(a, b); if (s === 2) out[0] += w; if (s) out[1] += w; }, places ?? undefined); return out; },
  });
  const exact = Boolean(sums);
  if (!exact) { sums = [0, 0]; const lists = values.map((v) => outcomes(v, 1, ROUGH)); for (let k = 0; k < ROUGH; k++) pair(state(lists.map((l) => l[k]))).forEach((v, i) => { sums[i] += v; }); }
  if (!(sums[1] > 1e-13)) never();
  const answer = { value: Math.min(1, sums[0] / sums[1]), exact };
  answers.set(events, answer);
  return answer;
}

/** Means of the numbers f(...usual values) under conditions: { value: [numbers], exact }. */
export function means(values, given, f, size = 1, fixed = undefined) {
  const m = values.length, take = (all) => { for (const x of all.slice(0, m)) if (!isNumber(x)) throw new Error(T`Здесь нужно число`); return all.slice(m).map(isTrue).every(Boolean) ? [1, ...f(...all.slice(0, m))] : null; };
  const zero = () => take([...values.map(() => 0), ...given.map(() => 1)]).map(() => 0);
  let sums = integrate([...values, ...given], {
    size: Math.max(1, size), fixed,
    point: (all) => take(all) ?? zero(),
    line(at, fine, places) {
      const n = fine ? 1600 : 200, h = (2 * END) / n, plain = zero(), cut = zero();
      let leap = leaps();
      const weigh = (out, x, w) => { if (x) x.forEach((v, i) => { out[i] += v * w; }); };
      const jump = (x, y) => { if (!x !== !y) return true; if (!x) return false; return leap(Math.max(...x.map((v, i) => Math.abs(v - y[i])))); };
      const near = (z, a, b) => (!a || !b ? !z === !a : Math.max(...z.map((v, i) => Math.abs(v - a[i]))) < Math.max(...z.map((v, i) => Math.abs(v - b[i]))));
      const read = (t) => take(at(t)), u = (t) => left(t) * right(t);
      let last = null, jumped = Boolean(places);
      for (let k = 0; k < n && !jumped; k++) { const t = -END + (k + 0.5) * h, x = read(t); if (k) jumped = jump(last, x); weigh(plain, x, h * u(t)); last = x; }
      if (!jumped) return plain; // the midpoint rule for a smooth function on the whole line has almost no error
      leap = leaps();
      pieces(read, n, jump, near, (a, b, x, y) => {
        const m = (a + b) / 2;
        weigh(cut, x, ((b - a) / 6) * u(a)); weigh(cut, b - a > 1e-12 ? read(m) : x, ((b - a) / 6) * 4 * u(m)); weigh(cut, y, ((b - a) / 6) * u(b));
      }, places ?? undefined);
      return cut;
    },
  });
  const exact = Boolean(sums);
  if (!exact && fixed) return { value: null, exact };
  if (!exact) {
    const lists = [...values, ...given].map((v) => outcomes(v, 1, ROUGH));
    sums = zero();
    for (let k = 0; k < ROUGH; k++) take(lists.map((l) => l[k]))?.forEach((v, i) => { sums[i] += v; });
  }
  if (!(sums[0] > 1e-13)) never();
  return { value: sums.slice(1).map((s) => s / sums[0]), exact };
}

/** Does the mean exist? A tail that falls too slowly shows itself far away: there |x| times the rest of u does not vanish. */
function bounded(value, given) {
  if (value.law) return Number.isFinite(value.law.mean);
  const road = plan([value, ...given]);
  if (!road?.scan || road.steps.length) return true;
  const { scan } = road, law = lawIn(scan, { known: new Map() }), at = (t) => { const x = value.at({ known: new Map([[scan.label, place(law, left(t), right(t))]]) }); return Math.abs(x) * Math.min(left(t), right(t)); };
  return at(-30) < 1e-4 && at(30) < 1e-4;
}
const noMean = () => { throw new Error(T`У этой величины нет среднего: хвосты слишком тяжёлые`); };

export function mean(value, given = []) {
  if (!isHidden(value)) return { value, exact: true };
  if (!bounded(value, given)) noMean();
  if (value.law && !given.length) return { value: value.law.mean, exact: true };
  const { value: [m], exact } = means([value], given, (x) => [x]);
  return { value: m, exact };
}
/** The mean of y when the source x has come out equal to a number; null if it is not known exactly. */
export function fixedMean(y, x, at) { const { value } = means([y], [], (v) => [v], 1, new Map([[x.label, at]])); return value && value[0]; }
/** Both means, both variances and the covariance by one integral: { value: [mean a, mean b, var a, var b, cov], exact }. */
export function joint(a, b, given = []) {
  if (!bounded(a, given) || !bounded(b, given)) noMean();
  const [p, q] = [a, b].map((x) => (Number.isFinite(x.law?.mean) ? x.law.mean : 0)); // centered beforehand if possible, to keep the digits
  const { value: [x, y, xx, yy, xy], exact } = means([a, b], given, (s, t) => [s - p, t - q, (s - p) ** 2, (t - q) ** 2, (s - p) * (t - q)]);
  return { value: [x + p, y + q, xx - x * x, yy - y * y, xy - x * y], exact };
}
/** Variance. */
export function variance(a, given = []) {
  if (a.law && !given.length) { if (!Number.isFinite(a.law.sd)) throw new Error(T`У этой величины нет дисперсии: хвосты слишком тяжёлые`); return { value: a.law.sd ** 2, exact: true }; }
  if (!bounded(a, given)) noMean();
  const p = Number.isFinite(a.law?.mean) ? a.law.mean : 0, { value: [m, square], exact } = means([a], given, (x) => [x - p, (x - p) ** 2]), v = square - m * m;
  return { value: v, exact };
}

/**
 * The law of a number: { points: [{ x, p }], mean, sd } if it has separate values, a continuous law as in laws.js otherwise, null if it is not known.
 */
export function lawOf(value, given = []) {
  if (value.law && !given.length) return value.law.values ? pointsOf(value.law.values.map((x, k) => [x, value.law.probs[k]])) : value.law;
  const road = plan([value, ...given]);
  if (!road) return null;
  if (value.law && !value.law.values && road.wide) { const law = weighed(value, given); if (law) return law; }
  const { steps, scan } = road, known = new Map(), world = { known }, seen = []; // pieces of the law: [from, to, probability]
  const inner = steps.some((s) => !lawIn2(s, known).values), n = inner ? 200 : steps.length ? 800 : 3000;
  const read = () => { const x = inWorld(value, world); if (!isNumber(x)) throw new Error(T`Здесь нужно число`); return given.every((g) => isTrue(inWorld(g, world))) ? x : null; };
  let sides = null; // the ends of the cell in which the outer continuous source stands now
  (function go(k, w) {
    if (k === steps.length) {
      if (!scan) { const x = read(); if (x !== null) seen.push([x, x, w]); return; }
      const law = lawIn(scan, world), at = (t) => { known.set(scan.label, place(law, left(t), right(t))); return read(); };
      const leap = leaps(), jumps = (x, y) => ((x === null) !== (y === null) ? true : x === null ? false : leap(Math.abs(x - y)));
      pieces(at, n, jumps, (z, a, b) => (a === null || b === null ? (z === null) === (a === null) : Math.abs(z - a) < Math.abs(z - b)), (a, b, x, y) => {
        if (x === null || y === null) return;
        let blur = 0; // min(X, Y) with X fixed stands still for many Y: its mass must be spread over the cell of X
        if (sides) { const { label, from, to, middle } = sides, [p, q] = [from, to].map((z) => { known.set(label, z); return at((a + b) / 2); }); known.set(label, middle); if (p !== null && q !== null) blur = Math.abs(p - q) / 2; }
        seen.push([Math.min(x, y) - blur, Math.max(x, y) + blur, w * length(a, b)]);
      });
      return;
    }
    const s = steps[k], law = lawIn(s, world);
    if (law.values) law.values.forEach((x, j) => { if (law.probs[j] > 0) { known.set(s.label, x); go(k + 1, w * law.probs[j]); } });
    else { const N = scan ? 300 : 3000; for (let j = 0; j < N; j++) { const a = -END + (2 * END * j) / N, b = a + (2 * END) / N, m = (a + b) / 2, [from, middle, to] = [a, m, b].map((t) => place(law, left(t), right(t))); known.set(s.label, middle); if (scan) sides = { label: s.label, from, to, middle }; go(k + 1, w * length(a, b)); } sides = null; }
  })(0, 1);
  const whole = seen.reduce((s, [, , p]) => s + p, 0);
  if (!(whole > 1e-13)) never();
  const sum = new Map();
  for (const [a, b, p] of seen) { if (Math.abs(b - a) > 1e-9 * Math.max(1, Math.abs(a))) { sum.clear(); break; } const key = +a.toPrecision(12); sum.set(key, (sum.get(key) || 0) + p); if (road.wide && sum.size > 3000) break; } // sums of fractions may differ in the last digit
  const counted = value.label && lawIn(value, world).values; // a count whose parameter is random: K = binomial(100, Q)
  if (sum.size && (!road.wide || counted || sum.size < 60)) return pointsOf([...sum].map(([x, p]) => [x, p / whole]));
  // Separate cells: the pieces are spread evenly between their ends.
  seen.sort((p, q) => p[0] - q[0]);
  const end = (share) => { let s = 0; for (const [a, , p] of seen) { s += p; if (s >= share * whole) return a; } return seen.at(-1)[1]; };
  const [from, to] = [end(2e-4), end(1 - 2e-4)], N = 240, h = (to - from) / N, cells = new Float64Array(N + 2 * 60), x0 = from - 60 * h;
  for (const [a, b, p] of seen) {
    const l = Math.max(0, Math.min(cells.length - 1e-9, (a - x0) / h)), r = Math.max(0, Math.min(cells.length - 1e-9, (b - x0) / h));
    if (r - l < 1e-9) { cells[Math.floor(l)] += p; continue; }
    for (let k = Math.floor(l); k <= Math.floor(r); k++) cells[k] += (p * (Math.min(r, k + 1) - Math.max(l, k))) / (r - l);
  }
  const used = [...cells.keys()].filter((k) => cells[k] > 1e-9 * whole), first = used[0], last = used.at(-1);
  return cellLaw(x0 + first * h, h, [...cells.slice(first, last + 1)].map((p) => p / whole));
}
/** Bayes for a continuous source under conditions: its density times the probability of the conditions for each of its values. Cutting its segment into pieces would leave a comb. */
function weighed(value, given) {
  const { pdf, range: [a, b] } = value.law, N = 500, h = (b - a) / N, masses = [];
  for (let k = 0; k < N; k++) {
    const x = a + (k + 0.5) * h, yes = (all) => +all.map(isTrue).every(Boolean);
    const sums = integrate(given, { fixed: new Map([[value.label, x]]), point: (all) => [yes(all)], line(at, fine, places) { let sum = 0; pieces((t) => yes(at(t)), 240, (p, q) => p !== q, (p, q) => p === q, (p, q, s) => { if (s) sum += length(p, q); }, places ?? undefined); return [sum]; } });
    if (!sums) return null;
    masses.push(pdf(x) * h * sums[0]);
  }
  const all = masses.reduce((p, q) => p + q, 0);
  if (!(all > 1e-13)) never();
  return cellLaw(a, h, masses.map((p) => p / all));
}
const lawIn2 = (s, known) => { const law = lawIn(s, { known }); known.set(s.label, law.pick(0.5, 0.5)); return law; };
function pointsOf(list) {
  const points = list.map(([x, p]) => ({ x, p })).sort((a, b) => a.x - b.x), m = points.reduce((s, { x, p }) => s + x * p, 0);
  return { points, mean: m, sd: Math.sqrt(points.reduce((s, { x, p }) => s + p * (x - m) ** 2, 0)) };
}

/** "5/36" if the number is a fraction with a denominator that dice give, "0.3" for a short decimal. */
export function fraction(v) {
  if (Math.abs(v - +v.toFixed(3)) < 1e-12) return String(+v.toFixed(3));
  for (let q = 2; q <= 1296; q++) { const p = Math.round(v * q); if (p && Math.abs(v * q - p) < 1e-9) return `${p}/${q}`; }
  return null;
}

/** Calls visit(probability, usual values) for every outcome of discrete values. */
export function everyOutcome(values, visit) {
  const sources = sourcesOf(values), known = new Map(), world = { known };
  (function go(k, p) {
    if (k === sources.length) { visit(p, values.map((v) => inWorld(v, world))); return; }
    const law = lawIn(sources[k], world);
    law.values.forEach((x, j) => { if (law.probs[j] > 0) { known.set(sources[k].label, x); go(k + 1, p * law.probs[j]); } });
  })(0, 1);
}
