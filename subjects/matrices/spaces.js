// Kernel, image and rank of a matrix of any size by elimination; eigenvalues of a 2x2 matrix; the path of a point under powers of a matrix.
import { T } from '../../engine/i18n.js';
import * as V from '../../engine/values.js';

/** Reduced row echelon form: { rows, pivots: numbers of the pivot columns }. */
export function reduced(a) {
  if (!V.isMatrix(a)) throw new Error(T`Нужна матрица`);
  const rows = a.m.map((r) => [...r]), width = rows[0].length, small = 1e-9 * Math.max(...V.flat(a).map(Math.abs)), pivots = [];
  for (let j = 0; j < width && pivots.length < rows.length; j++) {
    const k = pivots.length;
    let p = k;
    for (let i = k + 1; i < rows.length; i++) if (Math.abs(rows[i][j]) > Math.abs(rows[p][j])) p = i;
    if (!(Math.abs(rows[p][j]) > small)) continue;
    [rows[p], rows[k]] = [rows[k], rows[p]];
    const f = rows[k][j];
    rows[k] = rows[k].map((x) => x / f);
    for (let i = 0; i < rows.length; i++) if (i !== k) { const g = rows[i][j]; rows[i] = rows[i].map((x, l) => x - g * rows[k][l]); }
    pivots.push(j);
  }
  return { rows, pivots };
}
export const rank = (a) => reduced(a).pivots.length;
/** One vector for every free unknown: it is 1 there and 0 in the other free places. */
export function kernelBasis(a) {
  const { rows, pivots } = reduced(a), width = a.m[0].length, free = Array.from({ length: width }, (_, j) => j).filter((j) => !pivots.includes(j));
  return free.map((j) => { const v = Array(width).fill(0); v[j] = 1; pivots.forEach((p, i) => { v[p] = 0 - rows[i][j]; }); return v; });
}
export const imageBasis = (a) => reduced(a).pivots.map((j) => V.columns(a)[j]);

/**
 * Eigenvalues and directions of a 2x2 matrix: { values: [larger, smaller] or [one] for a double one, lines: a direction for each value,
 * all: every direction is an eigenvector, pair: [a, b] for complex a ± bi }.
 */
export function eigen(a) {
  if (!V.isMatrix(a) || V.shapeOf(a) !== '2x2') throw new Error(T`Нужна матрица 2×2`);
  const [[p, q], [r, s]] = a.m, half = (p + s) / 2, d = ((p - s) / 2) ** 2 + q * r, size = Math.max(...V.flat(a).map(Math.abs), 1e-12);
  if (d < -1e-13 * size * size) return { pair: [half, Math.sqrt(-d)], values: [], lines: [] };
  const root = d < 1e-13 * size * size ? 0 : Math.sqrt(d), values = root ? [half + root, half - root] : [half];
  if (!root && Math.max(Math.abs(q), Math.abs(r), Math.abs(p - s)) < 1e-9 * size) return { values, lines: [], all: true };
  const line = (l) => { const rows = [[p - l, q], [r, s - l]], [x, y] = V.length(rows[0]) >= V.length(rows[1]) ? rows[0] : rows[1]; return V.div([-y, x], Math.hypot(x, y)); };
  return { values, lines: values.map(line) };
}
export function eigenvalues(a) {
  const { values, pair } = eigen(a);
  if (pair) throw new Error(T`Вещественных собственных значений нет`);
  return values.length === 1 ? [values[0], values[0]] : values;
}
/** p, A p, A² p, …, A^n p. A part of a step is a part of the way to the next point, so that n can grow smoothly. */
export function orbit(a, p, n) {
  if (!V.isNumber(n) || !V.isVector(p)) throw new Error(T`Нужны матрица, точка и число шагов: orbit(A, p, n)`);
  const out = [p], steps = Math.max(0, Math.min(300, n));
  for (let k = 1; k <= Math.ceil(steps - 1e-9); k++) {
    const next = V.mul(a, out.at(-1));
    if (next.length !== p.length) throw new Error(T`Нужна квадратная матрица`);
    if (V.length(next) > 1e7) break;
    out.push(k > steps ? V.add(out.at(-1), V.mul(steps - (k - 1), V.sub(next, out.at(-1)))) : next);
  }
  return out;
}
