// Exact answers. A sum of independent terms is taken apart first, see terms.js: its law and its moments follow from those of the terms. What cannot be
// taken apart is integrated over the sources. Discrete ones are gone through value by value. A continuous source is a number u from 0 to 1 put into the
// inverse of its cdf, so a probability is a length on the segment of u: the ends of an event are found by halving. Two continuous sources need one more
// integral, three or more are left to experiments. The segment of u is seen through t = ln(u/(1 - u)), which gives the tails as much room as the middle.
import { T } from '../../engine/i18n.js';
import { isHidden, isNumber } from '../../engine/values.js';
import { DOUBT, END, FINE, INFINITE, left, right, wholeLine } from './integral.js';
import { cauchyLaw, cellLaw, convolve, discrete, normalLaw, phi, place, scaled } from './laws.js';
import { aboutOne, asSource, formOf, groupsOf, isEvent, orderOf, rootOf, sourcesOf } from './terms.js';
import { inWorld, lawIn, outcomes, roughOf, unless } from './trials.js';

const MOST = 3e5;    // outcomes; more would be felt while a slider moves
/** Length of the segment of u between two places of t, without losing digits near one; the ends stand for 0 and 1 themselves. */
const length = (a, b) => (a > 0 ? right(a) - (b >= END ? 0 : right(b)) : left(b) - (a <= -END ? 0 : left(a)));

const grids = new Map();
/** Places of t that cut u into n equal parts, and beyond them places at even steps up to the ends: nothing wider than 1/n is missed. */
function grid(n) {
  if (!grids.has(n)) {
    const inner = Array.from({ length: n - 1 }, (_, k) => Math.log((k + 1) / (n - k - 1))), edge = inner.at(-1), steps = Math.ceil((END - edge) / 0.35), tail = Array.from({ length: steps }, (_, k) => edge + ((END - edge) * (k + 1)) / steps);
    grids.set(n, [...tail.map((t) => -t).reverse(), ...inner, ...tail]);
  }
  return grids.get(n);
}

let many = null;
/** Many more places than usual, for a narrow event: even in u and, for the tails, even in t. */
const dense = () => (many ??= [...grid(12000), ...Array.from({ length: 3000 }, (_, k) => (k - 1500) / 50 + 0.0037)].sort((a, b) => a - b));

/** Places right before and right after round values of X: the ends of a narrow event such as 0.5 < X < 0.5001 are typed by hand. */
function besideRound(law) {
  if (!law.cdf || !law.range) return [];
  const [a, b] = law.range, step = 10 ** Math.floor(Math.log10((b - a) / 1000)), out = [];
  if (!(step > 0 && step < Infinity)) return [];
  for (let k = Math.floor(a / step); k <= b / step; k++) for (const side of [-1e-4, 1e-4]) { const u = law.cdf((k + side) * step), t = Math.log(u / (1 - u)); if (Number.isFinite(t) && Math.abs(t) < END) out.push(t); }
  return out;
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
  if (count > MOST || wide.length - (scan ? 1 : 0) > 1 || (wide.length && count > (wide.length > 1 ? 10 : 2000))) return null; // every value of a discrete source costs a double integral
  let places = null; // with two continuous sources the scan is rough, so the ends of events about the scanned source alone are found beforehand
  if (wide.length > 1) {
    const own = values.filter((v) => { const list = sourcesOf([v]) || []; return list.length === 1 && list[0] === scan; }), law = scan && lawIn(scan, { known }), ends = [];
    for (const v of own) pieces((t) => inWorld(v, { known: new Map([[scan.label, place(law, left(t), right(t))]]) }), 3000, (a, b) => (a === 0 || a === 1) && (b === 0 || b === 1) && a !== b, (x, a) => x === a, (a, b) => { ends.push(a, b); });
    const jumps = ends.filter((t, k) => k && k < ends.length - 1 && !grid(3000).includes(t));
    places = jumps.length ? [...new Set([...grid(200), ...jumps, ...jumps.slice(1).map((t, k) => (t + jumps[k]) / 2)])].sort((a, b) => a - b) : null;
  }
  return { steps: sources.filter((s) => s !== scan), scan, wide: wide.length, places };
}

const TOO_LONG = new Error('too long'); // the function is so uneven that the integral is given up
/** Adaptive Simpson rule for a function with several values, from the first of the places to the last. */
function simpson(g, places, size) {
  let calls = 0;
  const precision = unless(1e-7, 1e-4), f = (t) => { if (++calls > 4000) throw TOO_LONG; return g(t); };
  const add = (x, y, k) => x.map((v, i) => v + k * y[i]), rule = (h, x, y, z) => x.map((v, i) => (h / 6) * (v + 4 * y[i] + z[i]));
  const go = (l, r, fl, fm, fr, whole, depth) => {
    const m = (l + r) / 2, x = f((l + m) / 2), y = f((m + r) / 2), one = rule(m - l, fl, x, fm), two = rule(r - m, fm, y, fr), both = add(one, two, 1), gap = Math.max(...both.map((v, i) => Math.abs(v - whole[i]) / size));
    if (depth <= 0 || gap < precision) return both.map((v, i) => v + (v - whole[i]) / 15);
    return add(go(l, m, fl, x, fm, one, depth - 1), go(m, r, fm, y, fr, two, depth - 1), 1);
  };
  const ends = places.map(f), middles = places.slice(1).map((r, k) => f((places[k] + r) / 2)), rough = middles.map((y, k) => rule(places[k + 1] - places[k], ends[k], y, ends[k + 1]));
  size = Math.max(size, ...ends[0].map((_, i) => rough.reduce((s, part) => s + Math.abs(part[i]), 0))); // the precision is relative to the answer
  return rough.map((whole, k) => go(places[k], places[k + 1], ends[k], middles[k], ends[k + 1], whole, 20)).reduce((a, b) => add(a, b, 1));
}

/**
 * The integral over all outcomes. point(usual values) is a list of numbers for one outcome; line(at, fine) is the same for a whole segment of the scanned
 * source, at(t, k) are the usual values there, k is the number of the place if it belongs to a grid, always the same one. size: how large the answer is, for the precision; smooth: try the quick rule for two continuous sources;
 * long: name of a source -> its law with a longer tail. Returns the list of sums, null if there are too many outcomes.
 */
function integrate(values, { point, line, size = 1, fixed, smooth = false, long = new Map() }) {
  const road = plan(values, fixed);
  if (!road) return null;
  const { steps, scan, wide, places } = road, known = new Map(fixed), world = { known }, all = () => values.map((v) => inWorld(v, world)), spot = scan && spots(scan);
  const go = (k) => {
    if (k === steps.length) {
      if (!scan) return point(all());
      const law = lawIn(scan, world);
      return line((t, k) => { known.set(scan.label, spot(law, t, k)); return all(); }, wide === 1, places);
    }
    const s = steps[k], law = long.get(s.label) ?? lawIn(s, world);
    if (law.values) {
      let sum = null;
      law.values.forEach((x, j) => { if (!(law.probs[j] > 0)) return; known.set(s.label, x); const part = go(k + 1); sum = sum ? sum.map((v, i) => v + law.probs[j] * part[i]) : part.map((v) => law.probs[j] * v); });
      return sum;
    }
    if (smooth && scan && k === steps.length - 1) { const quick = square(s, law); if (quick) return quick; }
    return simpson((t) => { known.set(s.label, place(law, left(t), right(t))); const w = left(t) * right(t); return go(k + 1).map((v) => v * w); }, grid(20), size);
  };
  /** Both sources through the normal law on a square grid. For a smooth function four parts of the points, by even and odd places of both, give the same; a jump along one source is seen only by comparing the places of that source. */
  function square(s, law) {
    const parts = [null, null, null, null];
    let size = null;
    for (const [i, { u, v, w }] of NODES.entries()) {
      known.set(s.label, place(law, u, v));
      const inner = lawIn(scan, world);
      for (const [j, node] of NODES.entries()) {
        known.set(scan.label, place(inner, node.u, node.v));
        const xs = point(all()), at = 2 * (i % 2) + (j % 2);
        parts[at] ??= xs.map(() => 0); size ??= xs.map(() => 0);
        for (let q = 0; q < xs.length; q++) { parts[at][q] += w * node.w * xs[q]; size[q] += w * node.w * Math.abs(xs[q]); }
      }
      if (i === 40 && !alike(1e-3)) return null; // no need to go on
    }
    return alike(1e-9) ? parts[0].map((_, q) => parts.reduce((s, p) => s + p[q], 0)) : null;
    function alike(eps) { return parts.every((p) => p.every((x, q) => Math.abs(x - parts[0][q]) <= eps * size[q])); }
  }
  try { return go(0); } catch (e) { if (e === TOO_LONG) return null; throw e; }
}
const NODES = Array.from({ length: 61 }, (_, k) => { const z = -7.5 + 0.25 * k; return { u: phi(z), v: phi(-z), w: (0.25 * Math.exp((-z * z) / 2)) / Math.sqrt(2 * Math.PI) }; });

/** Tells jumps from steep places by the two steps before: one step may be zero by chance, as at the bottom of a parabola. */
function leaps() {
  let before = Infinity, last = Infinity;
  return (d) => { const usual = Math.max(before, last); before = last; last = d; return d > 1e-9 && d > 40 * usual + 1e-3; };
}

/**
 * Cuts the segment of t into pieces where the state does not jump: calls visit(from, to, values at from, values at to, k). near(x, a, b): is x of the kind of a?
 * k is the number of the place in the grid, for at(t, k) and for the piece that ends there; a place found by halving and a piece cut by a jump have none.
 */
function pieces(at, n, jumps, near, visit, places = grid(n)) {
  let a = places[0], x = at(a, 0);
  for (let k = 1; k < places.length; k++) {
    const b = places[k], y = at(b, k);
    if (!jumps(x, y)) visit(a, b, x, y, k); else {
      let l = a, r = b, xl = x, xr = y;
      for (let j = 0; j < 46; j++) { const m = (l + r) / 2, z = at(m); if (near(z, xl, xr)) { l = m; xl = z; } else { r = m; xr = z; } }
      visit(a, l, x, xl); visit(r, b, xr, y);
    }
    a = b; x = y;
  }
}

/** Values of a source at the places of one grid. If its law does not change, they are found once for all the values of the outer source. */
function spots(source) {
  const list = [];
  return (law, t, k) => (k === undefined || law !== source.law ? place(law, left(t), right(t)) : (list[k] ??= place(law, left(t), right(t))));
}

const isTrue = (x) => { if (x !== 0 && x !== 1) throw new Error(T`Вероятность бывает у события, например P(X > 2)`); return x === 1; };
const never = () => { throw new Error(T`Условие никогда не выполняется`); };

const answers = new WeakMap(); // list of events -> answer; the row asks once for its value and once more for the line under it
/** Probability that all events happen if all conditions do: { value, exact }. */
export function probability(events, given = []) {
  if (answers.has(events)) return answers.get(events);
  let value = 1, exact = true;
  for (const group of apart(events.map(aboutOne), given.map(aboutOne))) { const p = together(group.events, group.given); value *= p.value; exact &&= p.exact; }
  const answer = { value: Math.min(1, value), exact };
  answers.set(events, answer);
  return answer;
}
/** Events that share no sources are independent, and their probabilities are multiplied. */
function apart(events, given) {
  const groups = groupsOf([], [...events, ...given])?.groups, plain = [...events, ...given].filter((x) => !isHidden(x));
  if (!groups || plain.length) return [{ events, given }];
  return groups.map(({ given: all }) => ({ events: events.filter((e) => all.includes(e)), given: given.filter((g) => all.includes(g)) }));
}
const pair = (s) => [+(s === 2), +(s > 0)];
function together(events, given) {
  const state = (all) => { const xs = all.map(isTrue); return !xs.slice(events.length).every(Boolean) ? 0 : xs.slice(0, events.length).every(Boolean) ? 2 : 1; }; // no condition, only the condition, both
  const values = [...events, ...given], root = rootOf(values), found = root && !root.shuffle && lawOf(root), alone = found && precise(found) ? found : null, ready = (sums, exact) => { if (!(sums[1] > 1e-13)) never(); return { value: sums[0] < 1e-15 ? 0 : Math.min(1, sums[0] / sums[1]), exact }; };
  if (alone) { // everything depends on one number
    const law = alone;
    if (law.points) return ready(law.points.reduce((sum, { x, p }) => pair(asSource(root, law, () => { const known = new Map([['#root', x]]); return state(values.map((v) => inWorld(v, { known }))); })).map((v, i) => sum[i] + p * v), [0, 0]), true);
    return ready(asSource(root, law, () => {
      const out = [0, 0], at = (t) => { const known = new Map([['#root', place(law, left(t), right(t))]]); return state(values.map((v) => inWorld(v, { known }))); };
      let runs; // neighbouring pieces with one state, so that the exact cdf is asked only at the ends of the event
      const cut = (places) => { runs = []; pieces(at, 2400, (a, b) => a !== b, (x, a) => x === a, (a, b, s) => { const run = runs.at(-1); if (run?.s === s) { run.b = b; run.n++; } else runs.push({ a, b, s, n: 1 }); }, places); };
      cut();
      if (!runs.some((run) => run.s === 2) || runs.some((run) => run.s && run.n < 4)) cut([...dense(), ...besideRound(law)].sort((a, b) => a - b)); // 3 < X < 3.01 may hide between the places
      const share = (t) => (!law.sharp || t <= -END || t >= END ? left(t) : law.sharp(place(law, left(t), right(t))));
      for (const { a, b, s } of runs) { if (!s || b - a < 1e-6) continue; // X = 3: a comparison forgives the last digits, so the event has a tiny width
        const w = law.sharp ? share(b) - share(a) : length(a, b); if (s === 2) out[0] += w; out[1] += w; }
      return out;
    }), true);
  }
  let sums = integrate(values, {
    point: (all) => pair(state(all)),
    line(at, fine, places) { const out = [0, 0]; pieces((t, k) => state(at(t, k)), fine ? 2400 : 400, (a, b) => a !== b, (x, a) => x === a, (a, b, s) => { const w = length(a, b); if (s === 2) out[0] += w; if (s) out[1] += w; }, places ?? undefined); return out; },
  });
  if (sums) return ready(sums, true);
  sums = [0, 0];
  const n = roughOf(values), lists = values.map((v) => outcomes(v, 1, n));
  for (let k = 0; k < n; k++) pair(state(lists.map((l) => l[k]))).forEach((v, i) => { sums[i] += v; });
  return ready(sums, false);
}

/**
 * Means of the numbers f(...usual values) under conditions: { value: [numbers], state: what is known about each, see integral.js, exact }.
 * This is the integral itself, for what cannot be taken apart.
 */
function means(values, given, f, size = 1, fixed = undefined) {
  const m = values.length, take = (all) => { for (const x of all.slice(0, m)) if (!isNumber(x)) throw new Error(T`Здесь нужно число`); return all.slice(m).map(isTrue).every(Boolean) ? [1, ...f(...all.slice(0, m))] : null; };
  const count = 1 + f(...values.map(() => 0)).length, zero = () => Array(count).fill(0), worst = zero();
  const alike = () => { let leap = leaps(); return { // when do two neighbouring outcomes stand on different sides of a jump
    jumps: (x, y) => { if (!x !== !y) return true; if (!x) return false; return leap(Math.max(...x.map((v, i) => Math.abs(v - y[i])))); },
    near: (z, a, b) => (!a || !b ? !z === !a : Math.max(...z.map((v, i) => Math.abs(v - a[i]))) < Math.max(...z.map((v, i) => Math.abs(v - b[i])))),
  }; };
  const whole = (read) => wholeLine(read, count, alike()), all = [...values, ...given], long = far(all, take, fixed, worst);
  const several = (sourcesOf(all) ?? []).filter((s) => !fixed?.has(s.label) && !s.law?.values).length > 1;
  if (several) { slices(all, take, fixed, worst, whole); if (worst[1] === INFINITE) return { value: worst.slice(1).map(() => NaN), state: worst.slice(1), exact: false }; }
  let sums = integrate(all, {
    size: Math.max(1, size), fixed, smooth: true, long,
    point: (xs) => take(xs) ?? zero(),
    line(at, fine, places) {
      const read = (t, k) => take(at(t, k));
      if (fine) { const { sums: got, state } = whole(read); state.forEach((s, i) => { worst[i] = Math.max(worst[i], s); }); return got; }
      const cuts = zero(), add = (x, w) => { if (x) x.forEach((v, i) => { cuts[i] += v * w; }); }, u = (t) => left(t) * right(t), { jumps, near } = alike();
      pieces(read, 200, jumps, near, (a, b, x, y) => { const c = (a + b) / 2, h = (b - a) / 6; add(x, h * u(a)); add(b - a > 1e-12 ? read(c) : x, 4 * h * u(c)); add(y, h * u(b)); }, places ?? undefined);
      return cuts;
    },
  });
  const exact = Boolean(sums);
  if (!exact && fixed) return { value: null, exact, state: worst };
  if (!exact || worst.includes(DOUBT)) {
    const n = roughOf(all), lists = all.map((v) => outcomes(v, 1, n));
    if (!exact) sums = zero();
    const got = zero();
    if (!fixed) { for (let k = 0; k < n; k++) take(lists.map((l) => l[k]))?.forEach((v, i) => { got[i] += v; }); sums = sums.map((v, i) => (!exact || worst[i] ? got[i] / (exact ? got[0] : 1) * (exact ? sums[0] : 1) : v)); }
  }
  if (!(sums[0] > 1e-13)) never();
  return { value: sums.slice(1).map((s) => s / sums[0]), state: worst.slice(1), exact: exact && !worst.includes(DOUBT) };
}
/** Sources with infinitely many separate values: is the tail that was cut off really small for this function? Returns the laws that need a longer one. */
function far(values, take, fixed, worst) {
  const sources = (sourcesOf(values) ?? []).filter((s) => !fixed?.has(s.label)), long = new Map();
  for (const s of sources) if (s.law?.longer) {
    const law = s.law.longer(), known = middles(sources, fixed, 0.52), n = law.values.length, at = (k) => { known.set(s.label, law.values[k]); let x; try { x = take(values.map((v) => inWorld(v, { known }))); } catch { x = null; } return x?.map((v) => Math.abs(v) * law.probs[k]); };
    const most = law.values.reduce((big, x, k) => (k < s.law.values.length ? (at(k) ?? big).map((v, i) => Math.max(v, big[i] ?? 0)) : big), []), end = at(n - 1), half = at(Math.floor(n * 0.6)), here = at(Math.min(n - 1, s.law.values.length - 1));
    if (!most.length) continue;
    if ((here ?? []).some((v, i) => v > 1e-13 * most[i])) long.set(s.label, law);
    for (let i = 0; i < worst.length; i++) { const [a, b] = [half?.[i], end?.[i]]; if (a === undefined || b === undefined) continue; if (!Number.isFinite(b) || !Number.isFinite(a) || b >= 0.999999 * a && b > 1e-13 * most[i]) worst[i] = INFINITE; else if (b > 1e-9 * most[i]) worst[i] = Math.max(worst[i], DOUBT); }
  }
  return long;
}
const middles = (sources, fixed, q) => { const known = new Map(fixed), world = { known }; sources.forEach((s, k) => { const p = (q + 0.137 * k) % 1; known.set(s.label, lawIn(s, world).pick(p, 1 - p)); }); return known; };
/** With several continuous sources: does the mean over each of them exist when the others stand still? */
function slices(values, take, fixed, worst, whole) {
  const sources = (sourcesOf(values) ?? []).filter((s) => !fixed?.has(s.label));
  for (const s of sources) {
    const look = (q) => { const known = middles(sources, fixed, q), law = lawIn(s, { known }); if (law.values) return null; return whole((t) => { known.set(s.label, place(law, left(t), right(t))); return take(values.map((v) => inWorld(v, { known }))); }).state; };
    const one = look(0.52);
    if (!one?.some(Boolean)) continue;
    const two = look(0.31);
    one.forEach((a, i) => { const b = two[i]; worst[i] = Math.max(worst[i], a === INFINITE && b === INFINITE ? INFINITE : a || b ? DOUBT : FINE); });
  }
}

const noMean = () => { throw new Error(T`У этой величины нет среднего: хвосты слишком тяжёлые`); }, noSpread = () => { throw new Error(T`У этой величины нет дисперсии: хвосты слишком тяжёлые`); };
/** The law of a term if it is known without an integral, with its mean and deviation. */
const lawAlone = (node) => (node.law ? node.law : orderLaw(node));
/** The only term of a part and its coefficient. */
const single = (part) => { const all = isHidden(part) ? [...formOf(part).terms] : []; return all.length === 1 ? all[0] : null; };

export function mean(value, given = []) {
  if (!isHidden(value)) return { value, exact: true };
  const split = groupsOf([value], given);
  if (!split) return plainMean(value, given);
  let sum = split.constants[0], exact = true;
  for (const { parts: [part], given: mine } of split.groups) {
    if (!isHidden(part)) { possible(mine); continue; }
    const one = single(part), law = !mine.length && one && lawAlone(one[0]);
    if (law && Number.isNaN(law.mean)) noMean();
    const m = law ? { value: one[1] * law.mean, exact: true } : one && !mine.length && isEvent(one[0]) ? scaledBy(probability([one[0]]), one[1]) : ofNormals([part], mine)?.mean ?? plainMean(part, mine);
    if (law && !Number.isFinite(law.mean)) noMean();
    sum += m.value; exact &&= m.exact;
  }
  return { value: sum, exact };
}
const scaledBy = ({ value, exact }, k) => ({ value: k * value, exact });
const possible = (given) => { if (given.length && !(probability(given).value > 1e-13)) never(); };
function plainMean(value, given) { const { value: [m], state: [s], exact } = means([value], given, (x) => [x]); if (s === INFINITE) noMean(); return { value: m, exact }; }

/** The mean of y when the source x has come out equal to a number; null if it is not known exactly. */
export function fixedMean(y, x, at) {
  const split = groupsOf([y]), known = new Map([[x.label, at]]);
  if (!split) { const { value } = means([y], [], (v) => [v], 1, known); return value && value[0]; }
  let sum = split.constants[0];
  for (const { parts: [part] } of split.groups) {
    if (!isHidden(part)) continue;
    const names = sourcesOf([part]).map((s) => s.label);
    if (!names.includes(x.label)) { const m = mean(part); if (!m.exact) return null; sum += m.value; } else if (names.length === 1) sum += inWorld(part, { known }); else { const { value } = means([part], [], (v) => [v], 1, known); if (!value) return null; sum += value[0]; }
  }
  return sum;
}
/** Both means, both variances and the covariance: { value: [mean a, mean b, var a, var b, cov], exact }. */
export function joint(a, b, given = []) {
  const split = groupsOf([a, b], given);
  if (!split) return plainJoint(a, b, given);
  const out = [...split.constants, 0, 0, 0];
  let exact = true;
  for (const { parts, given: mine } of split.groups) {
    if (!parts.some(isHidden)) { possible(mine); continue; }
    const [p, q] = parts.map(single), node = p?.[0] ?? q?.[0], law = !mine.length && (!p || !q || p[0] === q[0]) && (p || !isHidden(parts[0])) && (q || !isHidden(parts[1])) && lawAlone(node);
    if (law && !Number.isFinite(law.mean)) noMean();
    if (law && !Number.isFinite(law.sd)) noSpread();
    const [k, l] = [p?.[1] ?? 0, q?.[1] ?? 0], got = law ? { value: [k * law.mean, l * law.mean, k * k * law.sd ** 2, l * l * law.sd ** 2, k * l * law.sd ** 2], exact: true } : ofNormals(parts, mine)?.joint ?? plainJoint(...parts, mine);
    got.value.forEach((v, i) => { out[i] += v; }); exact &&= got.exact;
  }
  return { value: out, exact };
}
function plainJoint(a, b, given) {
  const [p, q] = [a, b].map((x) => (Number.isFinite(x.law?.mean) ? x.law.mean : 0)); // centered beforehand if possible, to keep the digits
  const { value: [x, y, xx, yy, xy], state, exact } = means([a, b], given, (s, t) => [s - p, t - q, (s - p) ** 2, (t - q) ** 2, (s - p) * (t - q)]);
  if (state[0] === INFINITE || state[1] === INFINITE) noMean();
  if (state.includes(INFINITE)) noSpread();
  return { value: [x + p, y + q, xx - x * x, yy - y * y, xy - x * y], exact };
}
/** Variance. */
export function variance(a, given = []) { const { value, exact } = joint(a, 0, given); return { value: Math.max(0, value[2]), exact }; }

/**
 * Sums of normal sources under conditions that concern one more such sum C. A normal value is a multiple of C plus something independent of it, so only
 * the mean and the variance of C under the conditions have to be integrated. { mean, joint } as the functions of the same names return, or null.
 */
function ofNormals(parts, given) {
  if (!given.length) return null;
  const root = rootOf(given.map(aboutOne)), forms = [...parts, root].map(formOf), about = given.map(aboutOne);
  if (!root || !forms.every(({ terms }) => [...terms.keys()].every((t) => t.law?.family === 'normal'))) return null;
  const c = forms.at(-1), dot = (f, g) => [...f.terms].reduce((s, [t, k]) => s + k * (g.terms.get(t) ?? 0) * t.law.s ** 2, 0), center = (f) => [...f.terms].reduce((s, [t, k]) => s + k * t.law.m, f.c), v = dot(c, c), m = center(c), law = normalLaw(m, Math.sqrt(v));
  const { value: [cm, cv], exact } = asSource(root, law, () => { const { value: [x, xx], ...rest } = means([root], about, (z) => [z - m, (z - m) ** 2]); return { value: [x, xx - x * x], ...rest }; });
  const by = forms.slice(0, -1).map((f) => dot(f, c) / v), mid = forms.slice(0, -1).map((f, i) => center(f) + by[i] * cm), cov = (i, j) => dot(forms[i], forms[j]) + by[i] * by[j] * (cv - v);
  return { mean: { value: mid[0], exact }, joint: parts.length > 1 && { value: [mid[0], mid[1], cov(0, 0), cov(1, 1), cov(0, 1)], exact } };
}

// ---------- laws ----------

/**
 * The law of a number: { points: [{ x, p }], mean, sd } if it has separate values, a continuous law as in laws.js otherwise, null if it is not known.
 */
const laws = new WeakMap();
export function lawOf(value, given = []) {
  if (given.length) return anyLaw(value, given);
  if (!laws.has(value)) laws.set(value, anyLaw(value, given));
  return laws.get(value);
}
function anyLaw(value, given) {
  if (value.law && !given.length) return value.law.values ? pointsOf(value.law.values.map((x, k) => [x, value.law.probs[k]])) : value.law;
  const split = groupsOf([value], given), mine = split?.groups.filter((g) => isHidden(g.parts[0])) ?? [];
  if (split && (mine.length > 1 || (mine.length === 1 && mine[0].parts[0] !== value && (split.constants[0] !== 0 || single(mine[0].parts[0]))))) {
    split.groups.forEach((g) => { if (!isHidden(g.parts[0])) possible(g.given); });
    const law = sumOf(split.constants[0], mine.map(({ parts: [part], given: here }) => { const one = single(part), own = one ? lawOf(one[0], here) : anyLaw(part, here); return own && (one ? shifted(own, one[1], 0) : own); }));
    if (law) return law;
  }
  if (split && !formOf(value).terms.size) { split.groups.forEach((g) => possible(g.given)); return pointsOf([[split.constants[0], 1]]); } // X - X
  const without = split && !split.groups.some((g) => isHidden(g.parts[0]) && g.given.length); // the conditions concern other sources
  if (given.length && without) { split.groups.forEach((g) => possible(g.given)); return lawOf(value); }
  if (!given.length) {
    const order = orderLaw(value) ?? counted(value);
    if (order) return order;
    const root = rootOf([value]);
    if (root && root !== value && !root.law) { const law = lawOf(root); if (law) return asSource(root, law.points ? discrete(law.points.map((q) => q.x), law.points.map((q) => q.p)) : law, () => anyLawBySources(value, [])); }
  }
  return anyLawBySources(value, given);
}
/** A sum that is zero up to the last digits of its terms is zero: 1/3 - 1/3 may leave 5e-17. */
const plus = (x, y) => { const s = x + y; return Math.abs(s) < 1e-13 * Math.max(Math.abs(x), Math.abs(y)) ? 0 : s; };
/** Of k X + c, for both kinds of laws. */
const shifted = (law, k, c) => (law.points ? pointsOf(law.points.map(({ x, p }) => [plus(k * x, c), p])) : k === 1 && !c ? law : scaled(law, k, c));
/** Can the last digits of its cdf be believed? Not if the law was gathered in cells from the values. */
const precise = (law) => Boolean(!law.cells || law.sharp);
/** The law of the constant plus independent terms with these laws, null if it is not known. */
function sumOf(c, list) {
  if (list.includes(null) || !list.length) return null;
  const separate = list.filter((l) => l.points), smooth = list.filter((l) => !l.points), normals = smooth.filter((l) => l.family === 'normal'), rest = smooth.filter((l) => l.family !== 'normal');
  let values = new Map([[c, c]]), points = new Map([[c, 1]]); // the key is rounded, the value is not: roundings would add up
  for (const law of separate) {
    if (points.size * law.points.length > 2e6) return null;
    const next = new Map(), exact = new Map();
    for (const [key, p] of points) { const x = values.get(key); for (const q of law.points) { const s = plus(x, q.x), to = Number.isInteger(s) && Math.abs(s) < 1e11 ? s : +s.toPrecision(12); if (!exact.has(to)) exact.set(to, s); next.set(to, (next.get(to) || 0) + p * q.p); } }
    points = next; values = exact;
    if (points.size > 2e5) return null;
  }
  if (!smooth.length) return pointsOf([...points].map(([key, p]) => [values.get(key), p]));
  if (normals.length) rest.unshift(normals.length === 1 ? normals[0] : normalLaw(normals.reduce((s, l) => s + l.m, 0), Math.sqrt(normals.reduce((s, l) => s + l.s ** 2, 0))));
  let whole = rest[0];
  if (rest.length > 1) whole = rest.every((l) => l.family === 'cauchy') ? cauchyLaw(rest.reduce((s, l) => s + l.m, 0), rest.reduce((s, l) => s + l.s, 0)) : rest.every((l) => l.sd < Infinity && l.family !== 'student') ? blend(rest) : null;
  if (!whole) return null;
  if (points.size === 1) return shifted(whole, 1, [...points.keys()][0]);
  if (points.size > 400 || !(whole.sd < Infinity) || whole.family === 'student') return null;
  // a mixture of shifted copies
  const shifts = [...points].map(([x, p]) => ({ x, p })), [a, b] = whole.range, xs = shifts.map((q) => q.x), from = a + Math.min(...xs), to = b + Math.max(...xs), N = 1500, h = (to - from) / N, cdf = (x) => shifts.reduce((s, q) => s + q.p * whole.cdf(x - q.x), 0), pdf = (x) => shifts.reduce((s, q) => s + q.p * whole.pdf(x - q.x), 0);
  const heights = Array.from({ length: N + 1 }, (_, k) => cdf(from + k * h)), found = cellLaw(from, h, heights.slice(1).map((y, k) => Math.max(0, y - heights[k]))), m = shifts.reduce((s, q) => s + q.p * q.x, 0);
  return { ...found, cdf, pdf, sharp: whole.sharp ? (x) => shifts.reduce((s, q) => s + q.p * whole.sharp(x - q.x), 0) : whole.cells ? undefined : cdf, mean: m + whole.mean, sd: Math.sqrt(whole.sd ** 2 + shifts.reduce((s, q) => s + q.p * (q.x - m) ** 2, 0)) };
}
/** Continuous laws added by cells of one width. */
function blend(list, cells = 2048) {
  const total = list.reduce((s, l) => s + l.range[1] - l.range[0], 0), h = total / cells, ready = new Map();
  let row = null, from = 0;
  for (const law of list) {
    const [a, b] = law.range, n = Math.max(1, Math.ceil((b - a) / h));
    if (!ready.has(law)) { const heights = Array.from({ length: n + 1 }, (_, k) => law.cdf(a + k * h)); ready.set(law, Float64Array.from({ length: n }, (_, k) => heights[k + 1] - heights[k])); }
    row = row ? convolve(row, ready.get(law)) : ready.get(law); from += a;
  }
  // A sum of two numbers spread evenly over their cells is not spread evenly over one: it is wider, and this widens the columns by as much.
  const a = (list.length - 1) / 24, wide = Array.from({ length: row.length + 2 }, (_, k) => (1 - 2 * a) * (row[k - 1] || 0) + a * ((row[k - 2] || 0) + (row[k] || 0)));
  const law = cellLaw(from + ((list.length - 1) / 2 - 1) * h, h, wide), mean = list.reduce((s, l) => s + l.mean, 0), sd = Math.sqrt(list.reduce((s, l) => s + l.sd ** 2, 0));
  if (!list.every(precise)) return { ...law, mean, sd };
  if (list.length > 2) { let fine = null; return { ...law, mean, sd, sharp: cells > 2048 ? law.cdf : (x) => (fine ??= blend(list, 16384)).cdf(x) }; }
  const [one, two] = list, none = { jumps: () => false, near: () => true };
  return { ...law, mean, sd, sharp: (x) => wholeLine((t) => [two.cdf(x - place(one, left(t), right(t)))], 1, none).sums[0] }; // for the ends of events
}
/** The greatest or the least of independent continuous values: their cdfs are multiplied. */
const orders = new WeakMap();
function orderLaw(node) {
  if (!orders.has(node)) orders.set(node, (() => {
    const order = orderOf(node), list = order?.kids.map((k) => lawOf(k));
    if (!list || list.some((l) => !l || l.points || !(l.sd < Infinity) || !precise(l))) return null;
    const max = order.name === 'max', cdf = (x) => (max ? list.reduce((s, l) => s * l.cdf(x), 1) : 1 - list.reduce((s, l) => s * (1 - l.cdf(x)), 1));
    const pdf = (x) => list.reduce((s, l, i) => s + l.pdf(x) * list.reduce((p, r, j) => (i === j ? p : p * (max ? r.cdf(x) : 1 - r.cdf(x))), 1), 0), end = (k) => (max ? Math.max : Math.min)(...list.map((l) => l.range[k])), [a, b] = [end(0), end(1)], N = 1200, h = (b - a) / N;
    const F = Array.from({ length: 2 * N + 1 }, (_, k) => cdf(a + (k * h) / 2)), law = cellLaw(a, h, Array.from({ length: N }, (_, k) => F[2 * k + 2] - F[2 * k])), simpson = (g) => Array.from({ length: N }, (_, k) => (h / 6) * (g(2 * k) + 4 * g(2 * k + 1) + g(2 * k + 2))).reduce((s, x) => s + x, 0);
    const over = simpson((k) => 1 - F[k]), square = simpson((k) => (k * h) * (1 - F[k])); // the mean of what exceeds a is the area over the cdf
    return { ...law, cdf, pdf, sharp: cdf, mean: a + over, sd: Math.sqrt(Math.max(0, square - over * over)) };
  })());
  return orders.get(node);
}
/** A count whose parameter is one continuous source, K = binomial(100, Q): the probabilities are averaged over it. */
function counted(value) {
  const [s, ...more] = value.label && !value.law ? sourcesOf(value.of) ?? [] : [];
  if (!s?.law || s.law.values || more.length) return null;
  const rows = [new Map(), new Map()], known = new Map();
  for (let n = 400; n <= 3200; n *= 2) {
    rows.forEach((r) => r.clear());
    const h = (2 * END) / n;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) * h - END, w = h * left(t) * right(t), row = rows[k % 2];
      if (w < 1e-16) continue;
      known.set(s.label, place(s.law, left(t), right(t)));
      const law = lawIn(value, { known });
      if (!law.values) return null;
      law.values.forEach((x, j) => { if (law.probs[j] * w > 1e-18) row.set(x, (row.get(x) || 0) + 2 * w * law.probs[j]); });
    }
    if ([...rows[0]].every(([x, p]) => Math.abs(p - (rows[1].get(x) || 0)) < 1e-9)) return pointsOf([...new Set([...rows[0].keys(), ...rows[1].keys()])].map((x) => [x, ((rows[0].get(x) || 0) + (rows[1].get(x) || 0)) / 2]));
  }
  return null;
}
/** The law found by going through the sources. */
function anyLawBySources(value, given) {
  const road = plan([value, ...given]);
  if (!road) return null;
  if (value.law && !value.law.values && road.wide) { const law = weighed(value, given); if (law) return law; }
  const { steps, scan } = road, known = new Map(), world = { known }, seen = []; // pieces of the law: [from, to, probability]
  const inner = steps.some((s) => !lawIn2(s, known).values), n = inner ? unless(200, 60) : steps.length ? 800 : 3000;
  const read = () => { const x = inWorld(value, world); if (!isNumber(x)) throw new Error(T`Здесь нужно число`); return given.every((g) => isTrue(inWorld(g, world))) ? x : null; };
  const spot = scan && spots(scan), between = scan && spots(scan);
  let sides = null; // the ends of the cell in which the outer continuous source stands now
  let edge = []; // values at its right end in the middles of the cells of the scan: the next cell begins there
  (function go(k, w) {
    if (k === steps.length) {
      if (!scan) { const x = read(); if (x !== null) seen.push([x, x, w]); return; }
      const law = lawIn(scan, world), at = (t, k) => { known.set(scan.label, spot(law, t, k)); return read(); };
      const before = edge; edge = [];
      const leap = leaps(), jumps = (x, y) => ((x === null) !== (y === null) ? true : x === null ? false : leap(Math.abs(x - y)));
      pieces(at, n, jumps, (z, a, b) => (a === null || b === null ? (z === null) === (a === null) : Math.abs(z - a) < Math.abs(z - b)), (a, b, x, y, k) => {
        if (x === null || y === null) return;
        let blur = 0; // min(X, Y) with X fixed stands still for many Y: its mass must be spread over the cell of X
        if (sides) {
          const { label, from, to, middle } = sides, c = (a + b) / 2, there = (z) => { known.set(label, z); known.set(scan.label, between(law, c, k)); return read(); }, p = scan.law && before[k] !== undefined ? before[k] : there(from), q = there(to);
          if (k !== undefined) edge[k] = q;
          known.set(label, middle); if (p !== null && q !== null) blur = Math.abs(p - q) / 2;
        }
        seen.push([Math.min(x, y) - blur, Math.max(x, y) + blur, w * length(a, b)]);
      });
      return;
    }
    const s = steps[k], law = lawIn(s, world);
    if (law.values) law.values.forEach((x, j) => { if (law.probs[j] > 0) { known.set(s.label, x); go(k + 1, w * law.probs[j]); } });
    else { edge = []; const N = scan ? unless(300, 90) : 3000; for (let j = 0; j < N; j++) { const a = -END + (2 * END * j) / N, b = a + (2 * END) / N, m = (a + b) / 2, [from, middle, to] = [a, m, b].map((t) => place(law, left(t), right(t))); known.set(s.label, middle); if (scan) sides = { label: s.label, from, to, middle }; go(k + 1, w * length(a, b)); } sides = null; }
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
  const [from, to] = [end(2e-4), end(1 - 2e-4)], N = road.wide > 1 ? unless(240, 80) : 1600, pad = N / 4, h = (to - from) / N, cells = new Float64Array(N + 2 * pad), x0 = from - pad * h;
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
  const { pdf, range: [a, b] } = value.law, N = unless(500, 150), h = (b - a) / N, masses = [];
  for (let k = 0; k < N; k++) {
    const x = a + (k + 0.5) * h, yes = (all) => +all.map(isTrue).every(Boolean);
    const sums = integrate(given, { fixed: new Map([[value.label, x]]), point: (all) => [yes(all)], line(at, fine, places) { let sum = 0; pieces((t, k) => yes(at(t, k)), 240, (p, q) => p !== q, (p, q) => p === q, (p, q, s) => { if (s) sum += length(p, q); }, places ?? undefined); return [sum]; } });
    if (!sums) return null;
    masses.push(pdf(x) * h * sums[0]);
  }
  const all = masses.reduce((p, q) => p + q, 0);
  if (!(all > 1e-13)) never();
  return cellLaw(a, h, masses.map((p) => p / all));
}
const lawIn2 = (s, known) => { const law = lawIn(s, { known }); known.set(s.label, law.pick(0.5, 0.5)); return law; };
/** Values that differ only in the last digits, like 1/3 reached by two sums, are one value. */
function pointsOf(list) {
  const points = [], all = list.map(([x, p]) => ({ x, p })).sort((a, b) => a.x - b.x);
  for (const q of all) { const last = points.at(-1); if (last && q.x - last.x <= 1e-10 * Math.abs(q.x)) { last.p += q.p; last.x = +last.x.toPrecision(10); } else points.push(q); }
  const m = points.reduce((s, { x, p }) => s + x * p, 0);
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
