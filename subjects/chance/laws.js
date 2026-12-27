// Laws of random values. Two kinds:
//   discrete     { values, probs, pick(u) }                    values go up, pick turns a number from 0..1 into a value
//   continuous   { pdf(x), cdf(x), pick(u, v), range }         v = 1 - u is given apart: near the right end 1 - u has lost its digits;
//                                                              range is where almost everything lies
// Both have mean and sd; NaN or Infinity if there is none. The greater u, the greater the value: a slider moves the same throws.
import { T } from '../../engine/i18n.js';

// ---------- special functions ----------

const LANCZOS = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function lnGamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lnGamma(1 - x);
  const t = x + 6.5;
  let a = 0.99999999999980993;
  LANCZOS.forEach((c, k) => { a += c / (x + k); });
  return 0.5 * Math.log(2 * Math.PI) + (x - 0.5) * Math.log(t) - t + Math.log(a);
}
/** Two parts of the gamma function up to x and after it, divided by the whole: [P, Q]. */
export function gammaParts(a, x) {
  if (x <= 0) return [0, 1];
  const front = Math.exp(a * Math.log(x) - x - lnGamma(a));
  if (x < a + 1) { let term = 1 / a, sum = term; for (let n = 1; n < 1000 && term > 1e-17 * sum; n++) { term *= x / (a + n); sum += term; } return [front * sum, 1 - front * sum]; }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 1000; i++) { const an = -i * (i - a); b += 2; d = 1 / (an * d + b || 1e-300); c = b + an / c || 1e-300; h *= d * c; if (Math.abs(d * c - 1) < 1e-16) break; }
  return [1 - front * h, front * h];
}
/** Share of the beta function before x. */
export function betaPart(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - betaPart(b, a, 1 - x);
  let c = 1, d = 1 / (1 - ((a + b) * x) / (a + 1) || 1e-300), h = d;
  for (let m = 1; m < 1000; m++) {
    const even = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)), odd = (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 / (1 + even * d || 1e-300); c = 1 + even / c || 1e-300; h *= d * c;
    d = 1 / (1 + odd * d || 1e-300); c = 1 + odd / c || 1e-300; h *= d * c;
    if (Math.abs(d * c - 1) < 1e-16) break;
  }
  return (Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log1p(-x)) * h) / a;
}
/** Share of the standard normal law to the left of z. */
export const phi = (z) => (z < 0 ? 0.5 * gammaParts(0.5, (z * z) / 2)[1] : 0.5 + 0.5 * gammaParts(0.5, (z * z) / 2)[0]);
const A = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], B = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
const C = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], D = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
const poly = (list, x) => list.reduce((s, c) => s * x + c, 0);
/** The number with the share u to the left and v = 1 - u to the right; Acklam's formula, nine digits. */
export function phiInverse(u, v = 1 - u) {
  if (u < 0.02425) { const q = Math.sqrt(-2 * Math.log(u)); return poly(C, q) / (poly(D, q) * q + 1); }
  if (v < 0.02425) return -phiInverse(v, u);
  const q = u - 0.5, r = q * q;
  return (poly(A, r) * q) / (poly(B, r) * r + 1);
}

// ---------- discrete ----------

export function discrete(values, probs) {
  const sums = [];
  let s = 0, mean = 0, square = 0;
  probs.forEach((p, k) => { sums.push((s += p)); mean += p * values[k]; });
  probs.forEach((p, k) => { square += p * (values[k] - mean) ** 2; });
  const pick = (u) => { let a = 0, b = values.length - 1; while (a < b) { const m = (a + b) >> 1; if (u * s <= sums[m]) b = m; else a = m + 1; } return values[a]; };
  return { values, probs, pick, mean, sd: Math.sqrt(square) };
}
/** Counts from first on with probabilities known up to a factor by the ratio of neighbors; the tail below 1e-13 of the largest is cut off. */
function counts(first, most, mode, ratio) {
  const right = [1], left = [];
  for (let k = mode; k < most && right.at(-1) > 1e-13; k++) right.push(right.at(-1) * ratio(k));
  for (let k = mode, p = 1; k > first && p > 1e-13; k--) { p /= ratio(k - 1); left.unshift(p); }
  const all = [...left, ...right], sum = all.reduce((a, b) => a + b, 0), from = mode - left.length;
  return discrete(all.map((_, k) => from + k), all.map((p) => p / sum));
}
export const evenLaw = (n) => discrete(Array.from({ length: n }, (_, k) => k + 1), Array(n).fill(1 / n));
export const coinLaw = (p) => discrete([0, 1], [1 - p, p]);
export const binomialLaw = (n, p) => (p <= 0 ? discrete([0], [1]) : p >= 1 ? discrete([n], [1]) : counts(0, n, Math.min(n, Math.floor((n + 1) * p)), (k) => ((n - k) / (k + 1)) * (p / (1 - p))));
export const geometricLaw = (p) => counts(1, Infinity, 1, () => 1 - p);
export const poissonLaw = (m) => counts(0, Infinity, Math.floor(m), (k) => m / (k + 1));
/** How many of n shuffled things are in their own places. */
export function matchesLaw(n) {
  const probs = [];
  for (let k = 0, over = 1; k <= n; k++) { let s = 0; for (let j = 0, term = 1; j <= n - k; j++) { s += term; term *= -1 / (j + 1); } probs.push(s / over); over *= k + 1; }
  return discrete(probs.map((_, k) => k), probs.map((p) => Math.max(0, p)));
}

// ---------- continuous ----------

/** A quick inverse of cdf by a table: thousands of draws are needed for one picture. */
function table(cdf, range) {
  const N = 1500, xs = Array.from({ length: N + 1 }, (_, k) => range[0] + ((range[1] - range[0]) * k) / N), us = xs.map(cdf);
  return (u) => {
    let a = 0, b = N;
    if (u <= us[0]) return xs[0];
    if (u >= us[N]) return xs[N];
    while (b - a > 1) { const m = (a + b) >> 1; if (us[m] <= u) a = m; else b = m; }
    return xs[a] + ((xs[b] - xs[a]) * (u - us[a])) / (us[b] - us[a] || 1);
  };
}
/** The inverse of the cdf for exact answers: the quick one is improved by Newton's method. */
export function place(law, u, v) {
  let x = law.pick(u, v);
  if (law.values || !law.rough) return x;
  for (let k = 0; k < 3; k++) { const slope = law.pdf(x), next = x - (law.cdf(x) - u) / slope; if (!(slope > 1e-12) || !Number.isFinite(next) || Math.abs(next - x) > law.sd) break; x = next; }
  return x;
}
/** Exact inverse of a growing cdf on a segment. */
export function invert(cdf, [a, b], u) { for (let k = 0; k < 80; k++) { const m = (a + b) / 2; if (cdf(m) < u) a = m; else b = m; } return (a + b) / 2; }

export const uniformLaw = (a, b) => ({ pdf: (x) => (x >= a && x <= b ? 1 / (b - a) : 0), cdf: (x) => Math.max(0, Math.min(1, (x - a) / (b - a))), pick: (u, v = 1 - u) => (u < 0.5 ? a + (b - a) * u : b - (b - a) * v), range: [a, b], mean: (a + b) / 2, sd: (b - a) / Math.sqrt(12) });
export const normalLaw = (m, s) => ({ family: 'normal', m, s, pdf: (x) => Math.exp(-(((x - m) / s) ** 2) / 2) / (s * Math.sqrt(2 * Math.PI)), cdf: (x) => phi((x - m) / s), pick: (u, v) => m + s * phiInverse(u, v), range: [m - 5 * s, m + 5 * s], mean: m, sd: s });
export const cauchyLaw = (m, s) => ({ family: 'cauchy', m, s, pdf: (x) => 1 / (Math.PI * s * (1 + ((x - m) / s) ** 2)), cdf: (x) => 0.5 + Math.atan((x - m) / s) / Math.PI, pick: (u, v = 1 - u) => (u < 0.5 ? m - s / Math.tan(Math.PI * u) : m + s / Math.tan(Math.PI * v)), range: [m - 30 * s, m + 30 * s], mean: NaN, sd: NaN });
export function gammaLaw(a, r) { // the sum of a waiting times with the rate r
  const range = [0, (a + 8 * Math.sqrt(a) + 12) / r], cdf = (x) => gammaParts(a, r * x)[0], front = a * Math.log(r) - lnGamma(a);
  const pick = a === 1 ? (u, v = 1 - u) => -Math.log(v) / r : table(cdf, range);
  return { family: 'gamma', a, r, rough: a !== 1, pdf: (x) => (x < 0 || (x === 0 && a > 1) ? 0 : x === 0 ? (a === 1 ? r : Infinity) : Math.exp(front + (a - 1) * Math.log(x) - r * x)), cdf, pick, range, mean: a / r, sd: Math.sqrt(a) / r };
}
export function betaLaw(a, b) {
  const front = lnGamma(a + b) - lnGamma(a) - lnGamma(b), cdf = (x) => betaPart(a, b, x);
  return { family: 'beta', a, b, rough: true, pdf: (x) => (x < 0 || x > 1 ? 0 : (x === 0 && a > 1) || (x === 1 && b > 1) ? 0 : Math.exp(front + (a === 1 ? 0 : (a - 1) * Math.log(x)) + (b === 1 ? 0 : (b - 1) * Math.log1p(-x)))), cdf, pick: table(cdf, [0, 1]), range: [0, 1], mean: a / (a + b), sd: Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1))) };
}
export function studentLaw(n) {
  const front = Math.exp(lnGamma((n + 1) / 2) - lnGamma(n / 2)) / Math.sqrt(n * Math.PI), cdf = (x) => { const tail = 0.5 * betaPart(n / 2, 0.5, n / (n + x * x)); return x < 0 ? tail : 1 - tail; };
  const wide = invert(cdf, [0, 1e7], 1 - 1e-5), quick = table((s) => cdf(Math.sinh(s)), [-Math.asinh(wide), Math.asinh(wide)]);
  return { family: 'student', pdf: (x) => front * (1 + (x * x) / n) ** (-(n + 1) / 2), cdf, pick: (u) => Math.sinh(quick(u)), range: [-Math.min(wide, 40), Math.min(wide, 40)], mean: n > 1 ? 0 : NaN, sd: n > 2 ? Math.sqrt(n / (n - 2)) : NaN };
}
/** A law known by the probabilities of equal cells: from the left end x0, cells of the width h. */
export function cellLaw(x0, h, masses) {
  const sums = [0], n = masses.length;
  let mean = 0, square = 0;
  masses.forEach((m, k) => { sums.push(sums[k] + m); mean += m * (x0 + (k + 0.5) * h); });
  masses.forEach((m, k) => { square += m * ((x0 + (k + 0.5) * h - mean) ** 2 + (h * h) / 12); });
  const whole = sums[n], place = (x) => (x - x0) / h;
  const cdf = (x) => { const p = place(x); if (p <= 0) return 0; if (p >= n) return 1; const k = Math.floor(p); return (sums[k] + (p - k) * masses[k]) / whole; };
  const pdf = (x) => { const p = place(x) - 0.5, k = Math.floor(p), at = (j) => (j < 0 || j >= n ? 0 : masses[j]); return p < -1 || p > n ? 0 : (at(k) + (p - k) * (at(k + 1) - at(k))) / (h * whole); };
  const pick = (u) => { let a = 0, b = n; const goal = u * whole; while (b - a > 1) { const m = (a + b) >> 1; if (sums[m] <= goal) a = m; else b = m; } return x0 + h * (a + (masses[a] ? (goal - sums[a]) / masses[a] : 0.5)); };
  return { cells: { x0, h, masses }, pdf, cdf, pick, range: [pick(1e-7), pick(1 - 1e-7)], mean, sd: Math.sqrt(square) };
}
/** The law of k X + c. */
export function scaled(law, k, c = 0) {
  if (law.values) { const order = k < 0 ? -1 : 1, values = law.values.map((x) => k * x + c), probs = [...law.probs]; return order < 0 ? discrete(values.reverse(), probs.reverse()) : discrete(values, probs); }
  if (law.family === 'normal') return normalLaw(k * law.m + c, Math.abs(k) * law.s);
  if (law.family === 'cauchy') return cauchyLaw(k * law.m + c, Math.abs(k) * law.s);
  const back = (x) => (x - c) / k, range = law.range.map((x) => k * x + c).sort((a, b) => a - b);
  return { pdf: (x) => law.pdf(back(x)) / Math.abs(k), cdf: (x) => (k > 0 ? law.cdf(back(x)) : 1 - law.cdf(back(x))), pick: (u, v = 1 - u) => k * (k > 0 ? law.pick(u, v) : law.pick(v, u)) + c, range, mean: k * law.mean + c, sd: Math.abs(k) * law.sd };
}

// ---------- sums of independent copies ----------

/** Product of polynomials given by coefficients: short ones directly, long ones by the fast Fourier transform. */
export function convolve(a, b) {
  if (Math.min(a.length, b.length) < 48) { const out = new Float64Array(a.length + b.length - 1); a.forEach((x, i) => { if (x) b.forEach((y, j) => { out[i + j] += x * y; }); }); return out; }
  let size = 1; while (size < a.length + b.length) size *= 2;
  const re = new Float64Array(size), im = new Float64Array(size);
  re.set(a); im.set(b); // two real rows in one complex: the product is a quarter of the imaginary part of the square
  fourier(re, im, 1);
  for (let k = 0; k < size; k++) { const x = re[k], y = im[k]; re[k] = x * x - y * y; im[k] = 2 * x * y; }
  fourier(re, im, -1);
  return im.slice(0, a.length + b.length - 1).map((x) => Math.max(0, x / (2 * size)));
}
function fourier(re, im, sign) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2, cos = Float64Array.from({ length: half }, (_, k) => Math.cos((2 * Math.PI * k) / size)), sin = Float64Array.from({ length: half }, (_, k) => sign * Math.sin((2 * Math.PI * k) / size));
    for (let i = 0; i < n; i += size) for (let k = 0; k < half; k++) {
      const a = i + k, b = a + half, x = re[b] * cos[k] - im[b] * sin[k], y = re[b] * sin[k] + im[b] * cos[k];
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}
function power(row, n) { let out = null, base = row; for (let k = n; k; k >>= 1) { if (k & 1) out = out ? convolve(out, base) : base; if (k > 1) base = convolve(base, base); } return out; }

/** The law of the sum of n independent copies. */
export function sumLaw(law, n) {
  if (n === 1) return law;
  if (law.family === 'normal') return normalLaw(n * law.m, Math.sqrt(n) * law.s);
  if (law.family === 'cauchy') return cauchyLaw(n * law.m, n * law.s);
  if (law.family === 'gamma') return gammaLaw(n * law.a, law.r);
  if (law.values) {
    const x0 = law.values[0], gaps = law.values.slice(1).map((x, k) => x - law.values[k]), step = gaps.length ? Math.min(...gaps) : 1, places = law.values.map((x) => (x - x0) / step);
    if (places.some((p) => Math.abs(p - Math.round(p)) > 1e-9) || places.at(-1) * n > 4e5) throw new Error(T`Такую сумму точно не посчитать: значения должны идти с равным шагом`);
    const row = new Float64Array(Math.round(places.at(-1)) + 1);
    law.probs.forEach((p, k) => { row[Math.round(places[k])] += p; });
    const all = [...power(row, n)].map((p, k) => [n * x0 + k * step, p]).filter(([, p]) => p > 1e-14), whole = all.reduce((s, [, p]) => s + p, 0);
    return discrete(all.map(([x]) => +x.toPrecision(12)), all.map(([, p]) => p / whole));
  }
  if (!(law.sd < Infinity)) throw new Error(T`У этой величины нет разброса, её сумму точно не посчитать`);
  const N = n > 60 ? 512 : 1024, [a, b] = law.range, h = (b - a) / N, row = new Float64Array(N);
  for (let k = 0; k < N; k++) row[k] = law.cdf(a + (k + 1) * h) - law.cdf(a + k * h);
  const out = power(row, n); // a sum of n cells lies around the middle: n halves of a cell to the right of the sum of left ends
  return cellLaw(n * a + ((n - 1) / 2) * h, h, out);
}
