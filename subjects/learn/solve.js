// Linear algebra of the fits: least squares and symmetric systems. Matrices here are plain arrays of rows.
import { T } from '../../engine/i18n.js';

const many = () => new Error(T`Данных мало для стольких весов: решений много`);
/** The weights with the least sum of squares |rows·w − y|², by Householder reflections; there must be only one answer. */
export function lsq(rows, y) {
  const n = rows.length, d = rows[0].length;
  if (n < d) throw many();
  const a = new Float64Array(n * (d + 1)); let size = 0; // by columns, the last one is y
  for (let i = 0; i < n; i++) { const r = rows[i]; for (let j = 0; j < d; j++) { const x = a[j * n + i] = r[j], big = x < 0 ? -x : x; if (big > size || big !== big) size = big; } a[d * n + i] = y[i]; }
  size ||= 1;
  for (let k = 0; k < d; k++) {
    const own = k * n; let norm = 0;
    for (let i = k; i < n; i++) norm += a[own + i] * a[own + i];
    norm = Math.sqrt(norm);
    if (norm < 1e-10 * size) throw many();
    const alpha = a[own + k] > 0 ? -norm : norm; let vv = 0;
    a[own + k] -= alpha; // the column holds the vector of the reflection from here on, its diagonal place is written last
    for (let i = k; i < n; i++) vv += a[own + i] * a[own + i];
    if (vv) for (let j = k + 1; j <= d; j++) { const to = j * n; let s = 0; for (let i = k; i < n; i++) s += a[own + i] * a[to + i]; s = (2 * s) / vv; for (let i = k; i < n; i++) a[to + i] -= s * a[own + i]; }
    a[own + k] = alpha;
  }
  const w = Array(d).fill(0);
  for (let k = d - 1; k >= 0; k--) { let s = a[d * n + k]; for (let j = k + 1; j < d; j++) s -= a[j * n + k] * w[j]; w[k] = s / a[k * n + k]; }
  return w;
}
/** Cholesky factor of a positive definite matrix, null if it is not one. */
export function cholesky(a) {
  const n = a.length, l = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) { const own = l[i], from = a[i]; for (let j = 0; j <= i; j++) {
    const other = l[j]; let s = from[j];
    for (let k = 0; k < j; k++) s -= own[k] * other[k];
    if (i === j) { if (!(s > 1e-13 * Math.max(1, from[i]))) return null; own[i] = Math.sqrt(s); } else own[j] = s / other[j];
  } }
  return l;
}
export function forward(l, b) { const n = l.length, x = Array(n).fill(0); for (let i = 0; i < n; i++) { const r = l[i]; let s = b[i]; for (let k = 0; k < i; k++) s -= r[k] * x[k]; x[i] = s / r[i]; } return x; }
export const backward = (l, b) => { const n = l.length, x = Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= l[k][i] * x[k]; x[i] = s / l[i][i]; } return x; };
/** Solution of a·x = b with a symmetric positive definite matrix. */
export function solve(a, b) { const l = cholesky(a); if (!l) throw many(); return backward(l, forward(l, b)); }
/** rowsᵀ·diag(weights)·rows, plus a number on the diagonal. */
export function gram(rows, weights, ridge = 0) {
  const d = rows[0].length, g = Array.from({ length: d }, () => Array(d).fill(0));
  for (let n = 0; n < rows.length; n++) { const r = rows[n], c = weights ? weights[n] : 1; for (let i = 0; i < d; i++) { const to = g[i], x = c * r[i]; for (let j = 0; j <= i; j++) to[j] += x * r[j]; } }
  for (let i = 0; i < d; i++) { g[i][i] += ridge; for (let j = 0; j < i; j++) g[j][i] = g[i][j]; }
  return g;
}
export function across(rows, r) { const d = rows[0].length, out = Array(d).fill(0); for (let n = 0; n < rows.length; n++) { const row = rows[n], c = r[n]; for (let j = 0; j < d; j++) out[j] += row[j] * c; } return out; } // rowsᵀ·r
export const dot = (a, b) => { let s = 0; for (let k = 0; k < a.length; k++) s += a[k] * b[k]; return s; };
