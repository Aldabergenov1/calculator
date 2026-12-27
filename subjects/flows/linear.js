// Matrices 2x2 (and larger, for the exponential) as lists of rows.

export const apply = (A, v) => A.map((row) => row.reduce((s, a, k) => s + a * v[k], 0));
export const times = (A, B) => A.map((row) => B[0].map((_, j) => row.reduce((s, a, k) => s + a * B[k][j], 0)));
export const unit = (n) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => +(i === j)));
export const scaled = (A, k) => A.map((row) => row.map((a) => a * k));
export const plus = (A, B) => A.map((row, i) => row.map((a, j) => a + B[i][j]));
export const trace2 = (A) => A.reduce((s, row, i) => s + row[i], 0);
export const det2 = ([[a, b], [c, d]]) => a * d - b * c;

/** Derivatives of F: R^n -> R^n at p, by central differences. */
export function jacobian(F, p) {
  const columns = p.map((x, k) => { const h = 1e-5 * Math.max(1, Math.abs(x)), at = (s) => F(p.map((v, i) => (i === k ? v + s * h : v))), [a, b] = [at(1), at(-1)]; return a.map((v, i) => (v - b[i]) / (2 * h)); });
  return p.map((_, i) => columns.map((c) => c[i]));
}
/** Eigenvalues of a matrix 2x2: [[re, im], [re, im]], the larger real part first. Almost equal roots are taken as equal. */
export function roots2(A) {
  const t = trace2(A) / 2, q = t * t - det2(A), size = Math.max(1, t * t, Math.abs(det2(A)));
  if (Math.abs(q) < 1e-9 * size) return [[t, 0], [t, 0]];
  const r = Math.sqrt(Math.abs(q));
  return q > 0 ? [[t + r, 0], [t - r, 0]] : [[t, r], [t, -r]];
}
/** A unit eigenvector for a real eigenvalue. */
export function eigenvector([[a, b], [c, d]], m) {
  const rows = [[b, m - a], [m - d, c]], v = rows.reduce((p, q) => (Math.hypot(...p) >= Math.hypot(...q) ? p : q)), size = Math.hypot(...v);
  return size < 1e-9 ? [1, 0] : v.map((x) => x / size);
}
/** e^A: the series for A / 2^k, squared k times. */
export function expm(A) {
  const size = Math.max(...A.map((row) => row.reduce((s, a) => s + Math.abs(a), 0))), k = Math.max(0, Math.ceil(Math.log2(size || 1)) + 3), B = scaled(A, 2 ** -k);
  let sum = unit(A.length), term = sum;
  for (let n = 1; n < 14; n++) { term = scaled(times(term, B), 1 / n); sum = plus(sum, term); }
  for (let i = 0; i < k; i++) sum = times(sum, sum);
  return sum;
}
