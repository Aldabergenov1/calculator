// Linear algebra of the fits: least squares and symmetric systems. Matrices here are plain arrays of rows.
import { T } from '../../engine/i18n.js';

const many = () => new Error(T`Данных мало для стольких весов: решений много`);
/** The weights with the least sum of squares |rows·w − y|², by Householder reflections; there must be only one answer. */
export function lsq(rows, y) {
  const n = rows.length, d = rows[0].length;
  if (n < d) throw many();
  const a = rows.map((r, i) => [...r, y[i]]), size = Math.max(...rows.map((r) => Math.max(...r.map(Math.abs)))) || 1;
  for (let k = 0; k < d; k++) {
    let norm = 0;
    for (let i = k; i < n; i++) norm += a[i][k] ** 2;
    norm = Math.sqrt(norm);
    if (norm < 1e-10 * size) throw many();
    const alpha = a[k][k] > 0 ? -norm : norm, v = [];
    for (let i = k; i < n; i++) v.push(a[i][k]);
    v[0] -= alpha;
    const vv = v.reduce((s, x) => s + x * x, 0);
    if (vv) for (let j = k; j <= d; j++) { let s = 0; for (let i = k; i < n; i++) s += v[i - k] * a[i][j]; s = (2 * s) / vv; for (let i = k; i < n; i++) a[i][j] -= s * v[i - k]; }
  }
  const w = Array(d).fill(0);
  for (let k = d - 1; k >= 0; k--) { let s = a[k][d]; for (let j = k + 1; j < d; j++) s -= a[k][j] * w[j]; w[k] = s / a[k][k]; }
  return w;
}
/** Cholesky factor of a positive definite matrix, null if it is not one. */
export function cholesky(a) {
  const n = a.length, l = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = a[i][j];
    for (let k = 0; k < j; k++) s -= l[i][k] * l[j][k];
    if (i === j) { if (!(s > 1e-13 * Math.max(1, a[i][i]))) return null; l[i][i] = Math.sqrt(s); } else l[i][j] = s / l[j][j];
  }
  return l;
}
export const forward = (l, b) => { const x = []; for (let i = 0; i < l.length; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= l[i][k] * x[k]; x.push(s / l[i][i]); } return x; };
export const backward = (l, b) => { const n = l.length, x = Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= l[k][i] * x[k]; x[i] = s / l[i][i]; } return x; };
/** Solution of a·x = b with a symmetric positive definite matrix. */
export function solve(a, b) { const l = cholesky(a); if (!l) throw many(); return backward(l, forward(l, b)); }
/** rowsᵀ·diag(weights)·rows, plus a number on the diagonal. */
export function gram(rows, weights, ridge = 0) {
  const d = rows[0].length, g = Array.from({ length: d }, () => Array(d).fill(0));
  rows.forEach((r, n) => { const c = weights ? weights[n] : 1; for (let i = 0; i < d; i++) for (let j = 0; j <= i; j++) g[i][j] += c * r[i] * r[j]; });
  for (let i = 0; i < d; i++) { g[i][i] += ridge; for (let j = 0; j < i; j++) g[j][i] = g[i][j]; }
  return g;
}
export const across = (rows, r) => rows[0].map((_, j) => rows.reduce((s, row, n) => s + row[j] * r[n], 0)); // rowsᵀ·r
export const dot = (a, b) => { let s = 0; for (let k = 0; k < a.length; k++) s += a[k] * b[k]; return s; };
