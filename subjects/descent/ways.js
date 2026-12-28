// Methods of descent as lists of points, no drawing. A point is a list of one or two numbers, f is called as f(...p).
// Every method gets the function, the start and its own numbers and returns { path, …what its picture needs }.
import { matrix, mul } from '../../engine/values.js';
import { gradientAt } from '../surfaces/terrain.js';
import { hessian } from '../surfaces/extrema.js';
import { add, dot, size } from '../surfaces/vector.js';
import { golden } from './search.js';

const FAR = 1e6; // a path that has gone farther than this has flown away

/** The gradient; at a corner of a function of one variable it is halfway between the two slopes, so it is a subgradient of a convex one. */
export function slope(f, p) {
  if (p.length === 2) return gradientAt(f, p);
  const [x] = p, h = 1e-3 * Math.max(1, Math.abs(x)), [a, b, c, d] = [x + h, x - h, x + 2 * h, x - 2 * h].map((t) => f(t));
  return [(8 * (a - b) - (c - d)) / (12 * h)];
}
/** Second derivatives as rows. */
export function bend(f, p) {
  if (p.length === 2) return hessian(f, p).m;
  const [x] = p, h = 4e-3 * Math.max(1, Math.abs(x)), g = (t) => f(x + t);
  return [[(16 * (g(h) + g(-h)) - g(2 * h) - g(-2 * h) - 30 * g(0)) / (12 * h * h)]];
}
const times = (rows, v) => rows.map((r) => dot(r, v));
/** The inverse of a matrix 1 by 1 or 2 by 2, null if there is none. */
export function inverse(m) {
  if (m.length === 1) return Math.abs(m[0][0]) > 1e-12 ? [[1 / m[0][0]]] : null;
  const [[a, b], [c, d]] = m, det = a * d - b * c;
  return Math.abs(det) > 1e-12 * (a * a + d * d + b * b + 1e-12) ? [[d / det, -b / det], [-c / det, a / det]] : null;
}
/** Eigenvalues of a symmetric matrix 2 by 2, the least one first, and a unit vector for each. */
export function eigen([[a, b], [, c]]) {
  const middle = (a + c) / 2, half = Math.hypot((a - c) / 2, b), angle = Math.atan2(2 * b, a - c) / 2, u = [Math.cos(angle), Math.sin(angle)]; // u belongs to the greatest one
  return { values: [middle - half, middle + half], vectors: [[-u[1], u[0]], u] };
}

const fine = (p) => p.every((x) => Math.abs(x) < FAR); // false for NaN too
/** Repeats next(p, k) n times or until the path flies away. */
function walkOn(start, n, next) {
  const path = [start];
  for (let k = 0; k < n; k++) { const p = next(path.at(-1), k); if (!p || !fine(p)) return { path, lost: Boolean(p) }; path.push(p); }
  return { path, lost: false };
}

export const descend = (f, start, h, n) => walkOn(start, n, (p) => add(p, slope(f, p), -h));

/** The least place of f on the ray from p along d: the step is doubled while the height falls, then the golden section. */
export function lineSearch(f, p, d) {
  const at = (t) => { const v = f(...add(p, d, t)); return Number.isFinite(v) ? v : Infinity; };
  let b = 1e-3 / Math.max(1e-3, size(d)), low = at(0);
  if (!(size(d) > 1e-12)) return 0;
  while (at(b) >= low && b > 1e-14) b /= 4;
  while (b < 1e9 && at(2 * b) < at(b)) { b *= 2; low = at(b); }
  return golden(at, 0, 2 * b);
}
export const exact = (f, start, n) => walkOn(start, n, (p) => { const d = slope(f, p).map((x) => -x); return add(p, d, lineSearch(f, p, d)); });

/** The rule of Armijo: the step h is halved until the height falls at least by the share c of what the slope promises. Returns all tried steps, the last one is taken. */
export function armijo(f, p, d, h, c = 0.25) {
  const promised = dot(slope(f, p), d), start = f(...p), tried = [h];
  while (!(f(...add(p, d, tried.at(-1))) <= start + c * tried.at(-1) * promised) && tried.length < 50) tried.push(tried.at(-1) / 2);
  return tried;
}
export const halving = (f, start, h, n) => walkOn(start, n, (p) => { const d = slope(f, p).map((x) => -x); return add(p, d, armijo(f, p, d, h).at(-1)); });

/** The heavy ball: a step against the gradient and the share b of the previous step. */
export function heavy(f, start, h, b, n) {
  let before = start;
  return walkOn(start, n, (p) => { const next = add(add(p, slope(f, p), -h), add(p, before, -1), b); before = p; return next; });
}
/** Nesterov: first the share b of the previous step, and the gradient is taken there. Without b it is (k - 1)/(k + 2). ahead: the places of the gradients. */
export function nesterov(f, start, h, b, n) {
  let before = start;
  const ahead = [];
  return { ...walkOn(start, n, (p, k) => { const y = add(p, add(p, before, -1), b ?? Math.max(0, k - 1) / (k + 2)); ahead.push(y); before = p; return add(y, slope(f, y), -h); }), ahead };
}

/** Newton: the share t of the way to the bottom of the bowl that agrees with f up to the second derivatives. models[k]: the matrix of that bowl. */
export function newton(f, start, t, n) {
  const models = [];
  return { ...walkOn(start, n, (p) => { let m; try { m = bend(f, p); } catch { return null; } const back = inverse(m); if (!back) return null; models.push(m); return add(p, times(back, slope(f, p)), -t); }), models };
}
/** Conjugate gradients with an exact search along every direction, the formula of Polak and Ribiere. */
export function conjugate(f, start, n) {
  let g = slope(f, start), d = g.map((x) => -x);
  return walkOn(start, n, (p) => {
    if (size(g) < 1e-9) return p;
    const next = add(p, d, lineSearch(f, p, d)), fresh = slope(f, next), b = Math.max(0, dot(fresh, add(fresh, g, -1)) / dot(g, g));
    g = fresh; d = add(fresh.map((x) => -x), d, b);
    return next;
  });
}
/** BFGS: a guess of the inverse Hessian is corrected by the change of the gradient. models[k]: the matrix the method believes in at the point k. */
export function bfgs(f, start, n) {
  const one = start.map((_, i) => start.map((__, j) => +(i === j))), models = [];
  let back = one, g = slope(f, start);
  return { ...walkOn(start, n, (p, k) => {
    models.push(inverse(back));
    if (size(g) < 1e-9) return p;
    let d = times(back, g).map((x) => -x);
    if (dot(d, g) >= 0) { back = one; d = g.map((x) => -x); }
    const t = armijo(f, p, d, k ? 1 : Math.min(1, 1 / size(g)), 1e-4).at(-1);
    if (!k) models[0] = one.map((r) => r.map((x) => x / t)); // so far it knows nothing but the length of its step
    const next = add(p, d, t), fresh = slope(f, next), s = add(next, p, -1), y = add(fresh, g, -1), sy = dot(s, y);
    if (sy > 1e-12) {
      if (!k) back = one.map((r) => r.map((x) => (x * sy) / dot(y, y))); // the first guess of the scale
      const left = one.map((r, i) => r.map((x, j) => x - (s[i] * y[j]) / sy)), right = one.map((r, i) => r.map((x, j) => x - (y[i] * s[j]) / sy));
      back = mul(mul(matrix(left), matrix(back)), matrix(right)).m.map((r, i) => r.map((x, j) => x + (s[i] * s[j]) / sy));
    }
    g = fresh;
    return next;
  }), models };
}
