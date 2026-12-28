// Short codes: repetition with voting and Hamming's (7, 4).
const lf = [0];
const logFactorial = (n) => { while (lf.length <= n) lf.push(lf.at(-1) + Math.log2(lf.length)); return lf[n]; };
/** Probability of exactly k successes in n trials, for large n too. */
export const chance = (n, k, p) => (p <= 0 ? +(k === 0) : p >= 1 ? +(k === n) : 2 ** (logFactorial(n) - logFactorial(k) - logFactorial(n - k) + k * Math.log2(p) + (n - k) * Math.log2(1 - p)));
/** Probability that the majority of n copies is wrong; half of the ties too. */
export function votes(f, n) { let sum = 0; for (let k = Math.floor(n / 2) + 1; k <= n; k++) sum += chance(n, k, f); return n % 2 ? sum : sum + chance(n, n / 2, f) / 2; }

/** The groups that must have an even sum, by places 0…6; places 0…3 are the message. */
export const GROUPS = [[0, 1, 2, 4], [1, 2, 3, 5], [0, 2, 3, 6]];
export const encode = (d) => [...d, ...GROUPS.map((g) => g.slice(0, 3).reduce((s, k) => s ^ d[k], 0))];
/** Which groups are odd: [0 or 1, …]. */
export const syndrome = (r) => GROUPS.map((g) => g.reduce((s, k) => s ^ r[k], 0));
/** The place that belongs exactly to the odd groups, −1 if all are even. */
export function guilty(r) { const s = syndrome(r); return s.some(Boolean) ? [0, 1, 2, 3, 4, 5, 6].find((k) => GROUPS.every((g, j) => g.includes(k) === Boolean(s[j]))) : -1; }
export function decode(r) { const k = guilty(r); return k < 0 ? [...r] : r.map((x, j) => (j === k ? 1 - x : x)); }

/** log2 of the part of all words of n bits that lie within the distance k = 0, 1, …, n; plain numbers would vanish for long words. */
function balls(n) { const out = []; let now = -Infinity; for (let k = 0; k <= n; k++) { const x = logFactorial(n) - logFactorial(k) - logFactorial(n - k) - n, top = Math.max(now, x); now = Math.min(0, top + Math.log2(2 ** (now - top) + 2 ** (x - top))); out.push(now); } return out; }
/** The bound on the error of a random code with 2^(nR) words of n bits on a channel that flips bits with the probability f; the nearest word is chosen. */
export const randomCode = (n, R, f) => randomCodes(n, f)(R);
/** The same for many rates: the balls and the numbers of errors do not depend on the rate and are counted once. */
export function randomCodes(n, f) { const all = balls(n), errors = all.map((_, k) => chance(n, k, f)); return (R) => Math.min(1, all.reduce((sum, ball, k) => sum + errors[k] * Math.min(1, 2 ** Math.min(0, n * R + ball)), 0)); }
/** Distances from what is received, as shares of n: to the word that was sent and to the nearest of the others: [{ true, other }] for 0…n. */
export function distances(n, R, f) {
  let left = 1; // probability that none of the words so far is as near
  return balls(n).map((ball, k) => { const now = ball >= -1e-12 ? 0 : ball > -40 ? Math.exp(2 ** Math.min(1000, n * R) * Math.log1p(-(2 ** ball))) : Math.exp(-(2 ** Math.min(1000, n * R + ball))), other = Math.max(0, left - now); left = now; return { true: chance(n, k, f), other }; });
}
