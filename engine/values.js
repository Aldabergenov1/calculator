// Values of formulas: numbers, vectors (arrays of numbers, columns) and matrices { m: rows }.
import { T } from './i18n.js';

export const isNumber = (v) => typeof v === 'number';
export const isVector = Array.isArray;
export const isMatrix = (v) => Boolean(v && v.m);
export const matrix = (rows) => ({ m: rows });
export const columns = (a) => a.m[0].map((_, j) => a.m.map((row) => row[j]));
export const fromColumns = (cols) => matrix(cols[0].map((_, i) => cols.map((c) => c[i])));
export const identity = (n) => matrix(Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => +(i === j))));

/**
 * A value that depends on something the scene does not fix, such as the outcome of an experiment: at(w) is the usual value for w.
 * What w is, only the subject knows. of: the values it is computed from, so that the subject can find where it begins.
 */
export class Hidden { constructor(at, of = []) { this.at = at; this.of = of; } }
export const isHidden = (v) => v instanceof Hidden;
/** f(...args), or if some of them are hidden, the hidden value of f. */
export function lift(f, args) {
  if (!args.some(isHidden)) return f(...args);
  if (args.length === 1) { const [a] = args; return new Hidden((w) => f(a.at(w)), args); }
  const of = args.filter(isHidden);
  if (args.length === 2) { // the inside of long loops: a list for the arguments would cost more than f itself
    const [a, b] = args;
    return new Hidden(!isHidden(a) ? (w) => f(a, b.at(w)) : !isHidden(b) ? (w) => f(a.at(w), b) : (w) => f(a.at(w), b.at(w)), of);
  }
  return new Hidden((w) => f(...args.map((a) => (isHidden(a) ? a.at(w) : a))), of);
}
/** 1 if the comparison is true, otherwise 0: an event is a number too. */
export function compare(op, a, b) {
  if (!isNumber(a) || !isNumber(b)) throw new Error(T`Сравнивать можно только числа`);
  const near = Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)); // 0.1 + 0.2 is 0.3 for the reader
  return +(op === '=' ? near : op === '!=' ? !near : op === '<' ? a < b && !near : op === '>' ? a > b && !near : op === '<=' ? a < b || near : a > b || near);
}

/** All numbers of a value in one list, to compare and to check that they are finite. */
export const flat = (v) => (isHidden(v) ? [] : isNumber(v) ? [v] : isMatrix(v) ? v.m.flat() : v);
export const finite = (v) => flat(v).every(Number.isFinite);
export const shapeOf = (v) => (isHidden(v) ? 'hidden' : isNumber(v) ? 'number' : isMatrix(v) ? `${v.m.length}x${v.m[0].length}` : `vector ${v.length}`);

// Checks of arguments: they return the value or throw a message for the reader.
export const number = (v) => { if (!isNumber(v)) throw new Error(T`Здесь нужно число`); return v; };
export const pair = (v) => { if (!isVector(v) || v.length !== 2) throw new Error(T`Нужна точка плоскости: (1, 2)`); return v; };
export const triple = (v) => { if (!isVector(v) || v.length !== 3) throw new Error(T`Нужна точка пространства: (1, 2, 3)`); return v; };

const each = (a, b, f) => {
  if (isVector(a) && isVector(b) && a.length === b.length) return a.map((x, i) => f(x, b[i]));
  if (shapeOf(a) !== shapeOf(b)) throw new Error(T`Складывать можно только одинаковые по размеру величины`);
  return isNumber(a) ? f(a, b) : matrix(a.m.map((row, i) => row.map((x, j) => f(x, b.m[i][j]))));
};
const scale = (k, v) => (isNumber(v) ? k * v : isVector(v) ? v.map((x) => k * x) : matrix(v.m.map((row) => row.map((x) => k * x))));

export const add = (a, b) => each(a, b, (x, y) => x + y);
export const sub = (a, b) => each(a, b, (x, y) => x - y);
export const neg = (a) => scale(-1, a);
export const dot = (a, b) => {
  if (!isVector(a) || !isVector(b) || a.length !== b.length) throw new Error(T`Нужны два вектора одной размерности`);
  return a.reduce((s, x, i) => s + x * b[i], 0);
};

export function mul(a, b) {
  if (isNumber(a)) return scale(a, b);
  if (isNumber(b)) return scale(b, a);
  if (isVector(a)) throw new Error(isVector(b) ? T`Два вектора перемножает dot(u, v)` : T`Вектор умножается на матрицу слева: A v`);
  const inner = a.m[0].length;
  if (inner !== (isVector(b) ? b.length : b.m.length)) throw new Error(T`Размеры не подходят: столбцов слева ${inner}, строк справа ${isVector(b) ? b.length : b.m.length}`);
  if (isVector(b)) return a.m.map((row) => dot(row, b));
  const cols = columns(b);
  return matrix(a.m.map((row) => cols.map((c) => dot(row, c))));
}

export function div(a, b) {
  if (!isNumber(b)) throw new Error(T`Делить можно только на число`);
  return scale(1 / b, a);
}

const square = (a) => {
  if (!isMatrix(a) || a.m.length !== a.m[0].length) throw new Error(T`Нужна квадратная матрица`);
  return a.m.length;
};

export function det(a) {
  const n = square(a), m = a.m.map((r) => [...r]);
  let d = 1;
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(m[i][k]) > Math.abs(m[p][k])) p = i;
    if (m[p][k] === 0) return 0;
    if (p !== k) { [m[p], m[k]] = [m[k], m[p]]; d = -d; }
    d *= m[k][k];
    for (let i = k + 1; i < n; i++) { const f = m[i][k] / m[k][k]; for (let j = k; j < n; j++) m[i][j] -= f * m[k][j]; }
  }
  return d;
}

export function inverse(a) {
  const n = square(a), size = Math.max(...flat(a).map(Math.abs));
  const m = a.m.map((r, i) => [...r, ...identity(n).m[i]]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(m[i][k]) > Math.abs(m[p][k])) p = i;
    if (!(Math.abs(m[p][k]) > 1e-12 * size)) throw new Error(T`Обратной матрицы нет: определитель равен нулю`);
    [m[p], m[k]] = [m[k], m[p]];
    const f = m[k][k];
    m[k] = m[k].map((x) => x / f);
    for (let i = 0; i < n; i++) if (i !== k) { const g = m[i][k]; m[i] = m[i].map((x, j) => x - g * m[k][j]); }
  }
  return matrix(m.map((r) => r.slice(n)));
}

export const transpose = (a) => { if (!isMatrix(a)) throw new Error(T`Нужна матрица`); return matrix(columns(a)); };

export function pow(a, b) {
  if (!isNumber(b)) throw new Error(T`Показатель степени должен быть числом`);
  if (isNumber(a)) return a ** b;
  if (isVector(a) || !Number.isInteger(b) || Math.abs(b) > 1000) throw new Error(T`В такую степень это не возводится`);
  let base = b < 0 ? inverse(a) : a, result = identity(square(a));
  for (let n = Math.abs(b); n; n >>= 1) { if (n & 1) result = mul(result, base); base = mul(base, base); }
  return result;
}

export const length = (v) => (isNumber(v) ? Math.abs(v) : isVector(v) ? Math.hypot(...v) : Math.abs(det(v)));

/** Equal up to the tolerance relative to the larger entry (or to 1). */
export const same = (a, b, tolerance) => {
  if (shapeOf(a) !== shapeOf(b)) return false;
  const x = flat(a), y = flat(b), size = Math.max(1, ...y.map(Math.abs));
  return x.every((v, i) => Math.abs(v - y[i]) <= tolerance * size);
};

// ---------- numbers as text ----------

export const round = (x, digits) => +x.toFixed(digits) + 0;
const plain = (x, digits, size) => (Math.abs(x) < 1e-10 * Math.max(1, size) ? '0' : String(+x.toPrecision(digits)).replace('-', '−'));

export function show(v, digits = 5) {
  const size = Math.max(...flat(v).map(Math.abs)), n = (x) => plain(x, digits, size);
  if (isNumber(v)) return n(v);
  return isVector(v) ? `(${v.map(n).join(', ')})` : `[${v.m.map((row) => row.map(n).join(', ')).join('; ')}]`;
}

/** "3π/2", "√2/2" if a number is a simple one of this kind, otherwise null. */
export function exact(x) {
  if (!isNumber(x) || !Number.isFinite(x) || Math.abs(x) < 1e-10 || Number.isInteger(+x.toFixed(9))) return null;
  for (const [unit, sign] of [[Math.PI, 'π'], [Math.SQRT2, '√2'], [Math.sqrt(3), '√3'], [Math.sqrt(5), '√5']]) for (const d of [1, 2, 3, 4, 5, 6, 8, 12]) {
    const n = Math.round((x / unit) * d);
    if (n === 0 || Math.abs(n) > 48 || Math.abs((x / unit) * d - n) > 2e-9 * Math.abs(n)) continue;
    return `${n < 0 ? '−' : ''}${Math.abs(n) === 1 ? '' : Math.abs(n)}${sign}${d === 1 ? '' : `/${d}`}`;
  }
  return null;
}
