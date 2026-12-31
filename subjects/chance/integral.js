// The mean of a function of one continuous source. The source is a number u from 0 to 1, seen through t = ln(u/(1 - u)); the weight of t is u(1 - u).
// Besides the number the integral tells whether it exists: a program that only adds up finds a mean for everything, for 1/X as well.

import { unless } from './trials.js';

export const END = 34;
export const left = (t) => 1 / (1 + Math.exp(-t));
export const right = (t) => 1 / (1 + Math.exp(t));
const FAR = 690, STEPS = 1600, H = (2 * END) / STEPS, OFF = 0.37; // where a point stands in its step: with 0.5 a corner at t = 0, that is u = 1/2, would hide itself
/** What is known about an integral: it is right, it may not exist, it does not exist. */
export const FINE = 0;
export const DOUBT = 1;
export const INFINITE = 2;

// Nodes and weights of Gauss and Kronrod, 7 and 15 points.
const X = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851, 0.864864423359769072789712788640926, 0.741531185599394439863864773280788, 0.58608723546769113029414169165, 0.405845151377397166906606412076961, 0.207784955007898467600689403773245, 0];
const K = [0.022935322010529224963732008058970, 0.063092092629978553290700663189204, 0.104790010322250183839876322541518, 0.140653259715525918745189590510238, 0.169004726639267902826583426598550, 0.190350578064785409913256402421014, 0.204432940075298892414161999234649, 0.209482141084727828012999174891714];
const G = [0, 0.129484966168869693270611432679082, 0, 0.279705391489276667901467771423780, 0, 0.381830050505118944950369775488975, 0, 0.417959183673469387755102040816327];

/**
 * read(t): a list of numbers, null where a condition does not hold. Returns { sums: the integrals of the numbers, state: what is known about each }.
 * jump(x, y): do two neighbouring lists stand on different sides of a jump; near(z, x, y): is z on the side of x.
 */
export function wholeLine(read, count, { jumps, near }) {
  const zero = () => Array(count).fill(0), state = zero(), at = Array(STEPS);
  const sums = [zero(), zero()], size = zero(), weight = (t) => left(t) * right(t);
  for (let k = 0; k < STEPS; k++) { const t = (k + OFF) * H - END, x = at[k] = read(t); if (x) { const w = H * weight(t); x.forEach((v, i) => { sums[k % 2][i] += v * w; size[i] += Math.abs(v) * w; }); } }
  // Every other point gives the same: then the function is smooth, and the error is far below their difference.
  let out = sums[0].map((v, i) => v + sums[1][i]);
  if (!out.every((v, i) => Number.isFinite(v) && Math.abs(sums[0][i] - sums[1][i]) <= 1e-9 * size[i])) out = inPieces(read, at, count, state, { jumps, near });
  for (const way of [-1, 1]) tail(way);
  return { sums: out, state };

  /** The ends beyond END, where u is smaller than 1e-15 but the function may be large. */
  function tail(way) {
    const add = zero(), big = out.map((v, i) => Math.max(Math.abs(v), Number.isFinite(size[i]) ? size[i] : 0)), marks = [];
    let calm = 0, t = END + (way > 0 ? OFF : 1 - OFF) * H, last = null;
    for (; t < FAR; t += H) {
      let x; try { x = read(way * t); } catch { x = [NaN]; }
      if (x && !x.every(Number.isFinite)) break;
      const parts = x ? x.map((v) => v * weight(t)) : zero();
      parts.forEach((v, i) => { add[i] += v * H; }); last = parts; marks.push(parts);
      if (parts.every((v, i) => Math.abs(v) <= 1e-17 * (big[i] + Math.abs(add[i])))) { if (++calm > 40) break; } else calm = 0;
    }
    if (calm <= 40 && last) {
      const n = marks.length - 1, first = marks[0], half = marks[n >> 1];
      last.forEach((end, i) => { // the rest is a geometric series if the function falls evenly
        const [a, b, c] = [first[i], half[i], end].map(Math.abs), whole = big[i] + Math.abs(add[i]);
        if (!(c > 1e-13 * whole)) return;
        if (n < 20) { state[i] = Math.max(state[i], DOUBT); return; }
        const rate = Math.log(b / c) / ((n - (n >> 1)) * H), before = Math.log(a / b) / ((n >> 1) * H);
        if (c >= 0.999 * b) state[i] = INFINITE;
        else if (Math.abs(rate - before) < 0.01 * rate) add[i] += end / rate; else if (c / rate > 1e-7 * whole) state[i] = Math.max(state[i], DOUBT);
      });
    }
    out = out.map((v, i) => v + add[i]);
  }
}

/** The part from -END to END of a function with jumps, corners or poles. */
function inPieces(read, at, count, state, { jumps, near }) {
  const f = (t) => { let x; try { x = read(t); } catch { x = null; } const w = left(t) * right(t); return x?.every(Number.isFinite) ? x.map((v) => v * w) : Array(count).fill(0); }; // the pole itself is one point
  const ends = [-END];
  for (let k = 1; k < STEPS; k++) if (jumps(at[k - 1], at[k])) {
    let [l, r, x, y] = [(k - 1 + OFF) * H - END, (k + OFF) * H - END, at[k - 1], at[k]];
    for (let j = 0; j < 46 && r - l > 1e-15; j++) { const m = (l + r) / 2, z = read(m); if (near(z, x, y)) { l = m; x = z; } else { r = m; y = z; } }
    ends.push((l + r) / 2);
  }
  ends.push(END);
  const rule = (a, b) => {
    const c = (a + b) / 2, h = (b - a) / 2, fine = Array(count).fill(0), rough = Array(count).fill(0);
    X.forEach((x, j) => { for (const s of x ? [-1, 1] : [1]) f(c + s * h * x).forEach((v, i) => { fine[i] += K[j] * v; rough[i] += G[j] * v; }); });
    return { a, b, sums: fine.map((v) => v * h), miss: fine.map((v, i) => Math.abs(v - rough[i]) * h) };
  };
  const list = [];
  for (let k = 1; k < ends.length; k++) { const [a, b] = [ends[k - 1], ends[k]], n = Math.max(1, Math.ceil((b - a) / 2)); for (let j = 0; j < n; j++) list.push(rule(a + ((b - a) * j) / n, a + ((b - a) * (j + 1)) / n)); }
  const total = (i) => list.reduce((s, p) => s + p.sums[i], 0), size = Array.from({ length: count }, (_, i) => list.reduce((s, p) => s + Math.abs(p.sums[i]), 0) || 1);
  const wrong = (p) => (p.wrong ??= p.b - p.a > 1e-13 ? Math.max(...p.miss.map((v, i) => (Number.isFinite(v) ? v / size[i] : 1e9))) : 0); // asked for all the parts at every step
  const worst = () => { let best = null, most = 0; for (const p of list) if (wrong(p) > most) { most = p.wrong; best = p; } return [best, most]; };
  const enough = unless(1e-12, 1e-8);
  let [part, most] = worst();
  for (let k = 0; k < 1500 && part && most > enough; k++) { const m = (part.a + part.b) / 2; list.splice(list.indexOf(part), 1, rule(part.a, m), rule(m, part.b)); [part, most] = worst(); }
  // Where the parts have become very short, the function has a jump or a pole. Near a pole 1/d the product with the distance d stays.
  for (const p of list) if (p.b - p.a < 1e-9) for (const [edge, way] of [[p.a, -1], [p.b, 1]]) {
    const by = [1e-3, 1e-6, 1e-8].map((d) => f(edge + way * d).map((v) => Math.abs(v) * d));
    for (let i = 0; i < count; i++) if (by[2][i] > 1e-9 * size[i]) state[i] = Math.max(state[i], by[2][i] > 0.9 * by[1][i] ? INFINITE : by[2][i] > 0.2 * by[1][i] ? DOUBT : FINE);
  }
  for (let i = 0; i < count; i++) if (state[i] === FINE && list.reduce((s, p) => s + p.miss[i], 0) > 1e-6 * size[i]) state[i] = DOUBT;
  return Array.from({ length: count }, (_, i) => total(i));
}
