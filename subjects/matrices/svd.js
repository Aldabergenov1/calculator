// Singular value decomposition of any small matrix and what is built from it: pseudoinverse, layers of a picture, main directions of a cloud.
import { T } from '../../engine/i18n.js';
import * as V from '../../engine/values.js';
import { cloud } from './data.js';

const needMatrix = (a) => { if (!V.isMatrix(a)) throw new Error(T`Нужна матрица`); return a; };
const sum = (n, f) => { let s = 0; for (let i = 0; i < n; i++) s += f(i); return s; };

/** One-sided Jacobi rotations: columns are turned in pairs until all are perpendicular. Returns columns { u, s, v } by falling s; u is null for s = 0. */
function jacobi(a) {
  const w = V.columns(a).map((c) => [...c]), n = w.length, v = V.identity(n).m.map((r) => [...r]);
  const turn = (x, y, c, s) => { for (let i = 0; i < x.length; i++) { const p = x[i], q = y[i]; x[i] = c * p - s * q; y[i] = s * p + c * q; } };
  for (let sweep = 0, moved = true; moved && sweep < 40; sweep++) {
    moved = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const x = w[i], y = w[j], xx = sum(x.length, (k) => x[k] * x[k]), yy = sum(x.length, (k) => y[k] * y[k]), xy = sum(x.length, (k) => x[k] * y[k]);
      if (Math.abs(xy) <= 1e-12 * Math.sqrt(xx * yy) || xx * yy === 0) continue;
      moved = true;
      const z = (yy - xx) / (2 * xy), t = (z < 0 ? -1 : 1) / (Math.abs(z) + Math.hypot(1, z)), c = 1 / Math.hypot(1, t);
      turn(x, y, c, c * t); turn(v[i], v[j], c, c * t);
    }
  }
  const all = w.map((x, k) => ({ x, s: Math.hypot(...x), v: v[k] })).sort((p, q) => q.s - p.s), top = all[0].s;
  return all.map(({ x, s, v: along }) => (s > 1e-10 * top ? { u: x.map((t) => t / s), s, v: along } : { u: null, s: 0, v: along }));
}
/** Adds unit vectors until there is a basis of the whole space. */
function complete(list, n) {
  const out = [...list];
  for (const e of V.identity(n).m) {
    if (out.length === n) break;
    const rest = out.reduce((r, q) => { const k = V.dot(r, q); return r.map((x, i) => x - k * q[i]); }, e), size = Math.hypot(...rest);
    if (size > 1e-6) out.push(rest.map((x) => x / size));
  }
  return out;
}

/**
 * A = U S V^T: { u, v } square with orthonormal columns, { s } the singular values, min(m, n) of them.
 * Signs: the first nonzero coordinate of every column of V is positive, except that the last column makes V a rotation when it can.
 */
export function svd(a) {
  const m = needMatrix(a).m.length, n = a.m[0].length, wide = n > m, found = jacobi(wide ? V.transpose(a) : a);
  const parts = wide ? found.map(({ u, s, v }) => ({ u: v, s, v: u })) : found, known = parts.filter((p) => p.s);
  for (const p of known) if (p.v.find((x) => Math.abs(x) > 1e-9) < 0) { p.v = p.v.map((x) => -x); p.u = p.u.map((x) => -x); }
  const v = complete(known.map((p) => p.v), n), u = complete(known.map((p) => p.u), m);
  if (n <= 3 && n > 1 && V.det(V.fromColumns(v)) < 0) { v[n - 1] = v[n - 1].map((x) => -x); if (known.length === n) u[n - 1] = u[n - 1].map((x) => -x); }
  return { u: V.fromColumns(u), s: parts.map((p) => p.s), v: V.fromColumns(v) };
}
export const singular = (a) => svd(a).s;
export const left = (a) => svd(a).u;
export const right = (a) => svd(a).v;
/** The matrix S in the middle, of the size of A. */
export function stretch(a) { const { s } = svd(a); return V.matrix(a.m.map((row, i) => row.map((_, j) => (i === j ? s[i] : 0)))); }
export function pinv(a) {
  const { u, s, v } = svd(a), us = V.columns(u), vs = V.columns(v);
  return V.matrix(a.m[0].map((_, j) => a.m.map((__, i) => sum(s.length, (k) => (s[k] ? (vs[k][j] * us[k][i]) / s[k] : 0)))));
}

/** Points as columns: 2 or 3 rows. */
const points = (p) => (V.isMatrix(p) && p.m.length === 3 ? V.columns(p) : cloud(p));
export const mean = (p) => { const all = points(p); return all[0].map((_, i) => sum(all.length, (k) => all[k][i]) / all.length); };
export function center(p) { const c = mean(p); return V.matrix(p.m.map((row, i) => row.map((x) => x - c[i]))); }
export function covariance(p) { const x = center(p); return V.mul(1 / x.m[0].length, V.mul(x, V.transpose(x))); }
/** Shadows of the points on the line through the mean along d. spread: the mean square of the distance from the mean. */
export function shadows(p, d) {
  const c = mean(p), size = V.dot(d, d);
  if (size < 1e-12) throw new Error(T`Направление не может быть нулевым`);
  const feet = points(p).map((z) => { const k = V.dot(V.sub(z, c), d) / size; return c.map((x, i) => x + k * d[i]); });
  const spread = sum(feet.length, (k) => V.dot(V.sub(feet[k], c), V.sub(feet[k], c))) / feet.length, whole = covariance(p);
  return { points: points(p), feet, mean: c, along: d, spread, share: spread / whole.m.reduce((s, r, i) => s + r[i], 0) };
}

/** A picture is a matrix of 64 x 96 brightnesses, 0 black and 1 white, taken from f(x, y) on [-3, 3] x [-2, 2]. */
export const PICTURE = { width: 96, height: 64, x: 3, y: 2 };
let last = null; // moving the slider changes only the number of layers, so the decomposition is kept
export function layers(f, count = Infinity) {
  const { width: w, height: h, x: a, y: b } = PICTURE;
  const pixels = Array.from({ length: h }, (_, i) => Array.from({ length: w }, (__, j) => {
    return V.number(f(((2 * j + 1) / w - 1) * a, (1 - (2 * i + 1) / h) * b));
  }));
  if (!last || pixels.some((row, i) => row.some((x, j) => x !== last.pixels[i][j]))) last = { pixels, parts: jacobi(V.transpose(V.matrix(pixels))).filter((p) => p.s) };
  const { parts } = last, k = Math.max(0, Math.min(parts.length, count)), energy = (from) => sum(parts.length, (i) => (parts[i].s * (1 - Math.max(0, Math.min(1, from - i)))) ** 2);
  const out = pixels.map((row) => row.map(() => 0));
  for (let q = 0; q < k; q++) { // a part of k is a part of the last layer, so that the picture appears smoothly
    const { u, s, v } = parts[q], share = s * Math.min(1, k - q);
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) out[i][j] += share * v[i] * u[j];
  }
  return { pixels: out, rank: parts.length, error: Math.sqrt(energy(k) / (energy(0) || 1)), numbers: Math.ceil(k) * (w + h + 1), of: w * h };
}

const soft = (x, width = 0.05) => 1 / (1 + Math.exp(-x / width * 2));
/** A night with a moon, hills and a house: a picture made of formulas, to have something to compress. */
export function night(x, y) {
  let c = 0.2 - 0.05 * y;
  for (const [a, b] of [[-2.4, 1.5], [-1.5, 1.1], [-0.6, 1.7], [0.3, 0.9], [2.6, 1.6], [0.5, 1.75], [-2.7, 0.5]]) c += 0.7 * Math.exp(-((x - a) ** 2 + (y - b) ** 2) / 0.003);
  const paint = (inside, tone) => { c += inside * (tone - c); }, moon = Math.hypot(x - 1.6, y - 1.1);
  c += 0.25 * Math.exp(-moon * moon / 0.6);
  paint(soft(0.45 - moon), 0.95); paint(soft(0.1 - Math.hypot(x - 1.45, y - 1.2)), 0.78); paint(soft(0.07 - Math.hypot(x - 1.75, y - 0.95)), 0.8);
  paint(soft(-0.15 + 0.35 * Math.sin(1.3 * x + 1) + 0.12 * Math.sin(3.1 * x) - y), 0.42);
  paint(soft(-0.95 + 0.25 * Math.sin(0.9 * x - 0.5) - y), 0.12);
  const box = (l, r, d, t) => soft(Math.min(x - l, r - x, y - d, t - y), 0.03);
  paint(box(-1.9, -0.7, -1.4, -0.5), 0.62); paint(soft(Math.min(y + 0.5, 0.15 - y - 0.9 * Math.abs(x + 1.3)), 0.03), 0.3);
  paint(box(-1.7, -1.4, -1.05, -0.75), 1); paint(box(-1.15, -0.9, -1.4, -0.8), 0.15);
  return c;
}
