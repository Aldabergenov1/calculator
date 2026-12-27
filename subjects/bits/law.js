// A distribution is a typed vector of probabilities. Everything here is measured in bits.
import { T } from '../../engine/i18n.js';
import { isNumber, isVector, number, show } from '../../engine/values.js';

const LOOSE = 0.0101; // 0.33 typed three times is a distribution too
/** The vector as probabilities; throws a message if it is not a distribution. */
export function lawOf(p) {
  if (!isVector(p)) throw new Error(T`Нужны вероятности исходов: (0.5, 0.25, 0.25)`);
  if (p.some((x) => x < -1e-12)) throw new Error(T`Вероятность не бывает отрицательной`);
  const sum = p.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > LOOSE) throw new Error(T`Вероятности дают в сумме ${show(sum, 4)}, а должны 1`);
  return p.map((x) => Math.max(0, x) / sum);
}

/** Bits carried by an outcome of probability p; none outside (0, 1]. */
export const weight = (p) => (p > 0 && p <= 1 + 1e-12 ? Math.max(0, -Math.log2(p)) : NaN);
/** p log2(1/p), zero for an impossible outcome. */
const share = (p) => (p > 0 ? -p * Math.log2(p) : 0);
export const entropy = (law) => law.reduce((sum, p) => sum + share(p), 0);
/** Entropy of a vector of probabilities, or of a coin if one number is given. */
export function H(p) {
  if (!isNumber(p)) return entropy(lawOf(p));
  return p < 0 || p > 1 ? NaN : share(p) + share(1 - p);
}

/** Lengths of the words of a Huffman code: the least numbers of yes-or-no questions on average. A single outcome needs none. */
export function lengths(law) {
  const depth = law.map(() => 0);
  let heap = law.map((p, k) => ({ p, all: [k] }));
  while (heap.length > 1) {
    heap.sort((a, b) => a.p - b.p || a.all.length - b.all.length);
    const [a, b, ...rest] = heap, all = [...a.all, ...b.all];
    all.forEach((k) => depth[k]++);
    heap = [...rest, { p: a.p + b.p, all }];
  }
  return depth;
}
/** Leaves of a tree with these lengths, from left to right, short words first: [{ k, from, length }], a leaf takes 2^-length of the unit segment. */
export function leaves(depth) {
  let from = 0;
  return depth.map((length, k) => ({ k, length })).sort((a, b) => a.length - b.length || a.k - b.k).map((leaf) => { const placed = { ...leaf, from }; from += 2 ** -leaf.length; return placed; });
}

export const letter = (k) => String.fromCharCode(65 + (k % 26)) + (k >= 26 ? Math.floor(k / 26) : '');
export const whole = (from, to, x) => { if (!Number.isInteger(number(x)) || x < from || x > to) throw new Error(T`Нужно целое число от ${from} до ${to}`); return x; };
