// Codes made of zeros and ones: words as leaves of a tree, Huffman's merging, long blocks of letters.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isVector, number, show } from '../../engine/values.js';
import { FONT, box, clamp, extra, needed, put } from './columns.js';
import { drawPrice, priceOf } from './models.js';
import { entropy, H as entropyOf, lawOf, leaves, lengths, letter, merges, weight, whole } from './law.js';

// ---------- functions ----------

const lengthsOf = (l) => { if (!isVector(l)) throw new Error(T`Нужны длины слов: (1, 2, 3, 3)`); return l.map((x) => whole(0, 30, x)); };
/** The part of the unit segment taken by words of these lengths. */
export const kraft = (l) => lengthsOf(l).reduce((sum, x) => sum + 2 ** -x, 0);
export const huffman = (p) => lengths(lawOf(p));
/** Lengths rounded up from the ideal weights. */
export const shannon = (p) => lawOf(p).map((x) => { if (!x) throw new Error(T`Невозможному исходу слово не нужно`); return Math.ceil(weight(x) - 1e-9); });
const MOST = 1024;
/** All blocks of n letters with their probabilities, the most likely ones first. */
export function power(p, n) {
  const law = lawOf(p).filter((x) => x > 0); whole(1, 12, n);
  if (law.length ** n > MOST) throw new Error(T`Блоков больше ${MOST}: возьми n меньше`);
  let all = [1];
  for (let k = 0; k < n; k++) all = all.flatMap((a) => law.map((x) => a * x));
  return all.sort((a, b) => b - a);
}

// ---------- words as leaves ----------

/** The word of a leaf that begins at from: the binary digits of its place. */
export const wordOf = ({ from, length }) => { let s = '', x = from; for (let k = 0; k < length; k++) { x *= 2; const bit = Math.floor(x + 1e-12); s += bit; x -= bit; } return s; };
export const tree = { // tree(l): words of the lengths l as leaves, a word of n letters takes 2^-n of the segment; what does not fit is orange
  args: 1, color: needed,
  make([l]) {
    const depth = lengthsOf(l), all = leaves(depth), used = kraft(l);
    if (depth.length > 40) throw new Error(T`Слов не больше сорока`);
    return { all, used, deep: Math.max(1, ...depth), handles: all.map(({ k, from, length }) => ({ arg: 0, part: k, at: [Math.min(1.2, from + 2 ** -length / 2), -length], value: ([, y]) => clamp(Math.round(-y), 1, 12) })) };
  },
  describe({ all, used }) {
    const words = [...all].sort((a, b) => a.k - b.k).map((leaf) => `${letter(leaf.k)} ${leaf.from + 2 ** -leaf.length > 1 + 1e-12 ? '✕' : wordOf(leaf)}`);
    return [T`занято отрезка: ${show(used, 4)}`, ...(words.length <= 12 ? [words.join(', ')] : [])];
  },
  draw(plane, { all, deep }) {
    const unit = 1 / plane.view.scale, seen = new Set(), half = Math.min(0.24, 13 * plane.scaleY);
    plane.line([[0, 0.45], [1, 0.45]], { color: colors.axis, width: 1.5 });
    for (const x of [0, 1]) plane.line([[x, 0.45], [x, -deep - 0.5]], { color: colors.axis, width: 1, dash: [3, 5] });
    for (const { from, length } of all) for (let d = 0; d < length && from < 1; d++) {
      const wide = 2 ** -d, left = Math.floor(from / wide + 1e-9) * wide;
      for (const side of [0, 1]) {
        const x = left + ((side + 0.5) * wide) / 2, key = `${d}/${x}`;
        if (seen.has(key) || !all.some((o) => o.length > d && o.from < x + wide / 4 && o.from + 2 ** -o.length > x - wide / 4)) continue;
        seen.add(key);
        plane.line([[left + wide / 2, -d], [x, -d - 1]], { width: 1.5 });
        if (wide * unit > 90) put(plane, String(side), [left + wide / 2 + (x - left - wide / 2) / 2 + (side ? 11 : -11) / unit, -d - 0.42], Infinity, colors.label, 14);
      }
    }
    for (const { k, from, length } of all) {
      const wide = 2 ** -length, fits = from + wide <= 1 + 1e-12, color = fits ? needed() : extra(), a = from + 1.5 / unit, b = from + wide - 1.5 / unit;
      box(plane, a, b, -length - half, -length + half, { fill: colors.paper, width: 0 });
      box(plane, a, b, -length - half, -length + half, { fill: color, alpha: 0.35, width: 0 });
      box(plane, a, b, -length - half, -length + half, { color, width: 1.5 });
      const text = `${letter(k)}  ${wordOf({ from, length })}`;
      if (fits && wide * unit > 9 * text.length) put(plane, text, [from + wide / 2, -length - 2 * half], Infinity, colors.ink, 15); else if (wide * unit > 13) put(plane, letter(k), [from + wide / 2, -length - 2 * half], Infinity, colors.ink, 15);
    }
  },
};

export const merge = { // merge(p): Huffman's code is built, the two lightest pieces join at every step; a box is as wide as its probability and one bit high
  args: 1, color: needed,
  make([p]) { const law = lawOf(p); if (law.length > 26) throw new Error(T`Букв не больше двадцати шести`); return { law, ...merges(law), H: entropy(law) }; },
  describe: ({ joined, H }) => T`бит на букву: ${show(joined.reduce((sum, n) => sum + n.p, 0), 4)}, энтропия: ${show(H, 4)}`,
  draw(plane, { joined, tips }, { s }) {
    const unit = 1 / plane.view.scale, done = Math.round(joined.length * s), name = (n, y, strong) => { const text = show(n.p, 3); if (n.p * unit > 9 * text.length) put(plane, text, [n.from + n.p / 2, y], Infinity, strong ? colors.ink : colors.label, 15); };
    joined.forEach((n, order) => {
      const y = -n.depth, ready = order < done, last = order === done - 1;
      if (!ready) return;
      box(plane, n.from, n.from + n.p, y - 1, y, { fill: needed(), alpha: last && s < 1 ? 0.6 : 0.28, width: 0 });
      box(plane, n.from, n.from + n.p, y - 1, y, { color: needed(), width: 1.5 });
      name(n, y - 0.5, true);
      const cut = n.left.from + n.left.p;
      plane.line([[cut, y - 1], [cut, y - 1.12]], { width: 2 });
    });
    for (const t of tips) {
      const y = -t.depth;
      box(plane, t.from, t.from + t.p, y - 0.8, y, { fill: colors.grid, width: 0 });
      box(plane, t.from, t.from + t.p, y - 0.8, y, { color: colors.ink, width: 1.5 });
      if (t.p * unit > 14) put(plane, letter(t.k), [t.from + t.p / 2, y - 0.4], Infinity, colors.ink, 17);
    }
  },
};

export const code = { // code(p, l): the same columns with the heights l, the lengths of the words
  args: 2, color: needed,
  make([p, l]) { const law = lawOf(p), all = lengthsOf(l); if (all.length !== law.length) throw new Error(T`Букв ${law.length}, а длин ${all.length}`); if (kraft(l) > 1 + 1e-12) throw new Error(T`Такого кода нет: слова заняли бы ${show(kraft(l), 4)} отрезка`); return priceOf(law, all); },
  describe: ({ H, paid }) => [T`бит на букву: ${show(paid, 4)}`, T`энтропия: ${show(H, 4)}, лишних: ${show(Math.max(0, paid - H), 4)}`],
  draw: (plane, shape) => drawPrice(plane, shape, 1),
};

// ---------- long words of a coin ----------

const logFactorial = [0];
const lf = (n) => { while (logFactorial.length <= n) logFactorial.push(logFactorial.at(-1) + Math.log2(logFactorial.length)); return logFactorial[n]; };
/** Words of n tosses of a coin in groups by the number of heads, the most likely words first: [{ count: log2 of how many, p: together, bits: weight per toss }]. */
export function groups(p, n) {
  if (!(number(p) > 0 && p < 1)) throw new Error(T`Вероятность строго между 0 и 1`);
  whole(1, 20000, n);
  const [a, b] = [weight(p), weight(1 - p)], out = [];
  for (let k = 0; k <= n; k++) { const count = lf(n) - lf(k) - lf(n - k), bits = (k * a + (n - k) * b) / n; out.push({ k, count, bits, p: 2 ** (count - n * bits) }); }
  return a > b ? out : out.reverse();
}
const near = (all, H, e) => all.filter((g) => Math.abs(g.bits - H) <= e + 1e-12);
/** Probability that the weight per toss of a word of n tosses is within e of the entropy. */
export const inside = (p, n, e) => near(groups(p, n), entropyOf(p), number(e)).reduce((sum, g) => sum + g.p, 0);
/** log2 of the number of such words, divided by n. */
export function spread(p, n, e) { const all = near(groups(p, n), entropyOf(p), number(e)), top = Math.max(...all.map((g) => g.count)); return all.length ? (top + Math.log2(all.reduce((sum, g) => sum + 2 ** (g.count - top), 0))) / n : -Infinity; }
export const typical = { // typical(p, n, e): words of n tosses as columns, the height is bits per toss; the band is e around the entropy
  args: [2, 3], color: needed,
  make([p, n, e = 0.1]) { return { all: groups(p, n), n, e: number(e), H: entropyOf(p), share: inside(p, n, e), size: spread(p, n, e) }; },
  describe: ({ share, size, n }) => [T`в полосе вероятность ${show(share, 4)}`, size > -Infinity ? T`слов в полосе 2^${show(n * size, 4)} из 2^${n}` : T`слов в полосе нет`],
  draw(plane, { all, H, e }) {
    let from = 0; const line = [];
    box(plane, 0, 1, Math.max(0, H - e), H + e, { fill: needed(), alpha: 0.18, width: 0 });
    for (const g of all) { const to = from + g.p, inBand = Math.abs(g.bits - H) <= e + 1e-12; if (g.p > 1e-7) { box(plane, from, to, 0, g.bits, { fill: inBand ? needed() : extra(), alpha: inBand ? 0.35 : 0.5, width: 0 }); if (g.p / plane.view.scale > 5) box(plane, from, to, 0, g.bits, { color: inBand ? needed() : extra(), width: 1 }); line.push([from, g.bits], [to, g.bits]); } from = to; }
    plane.line(line, { color: needed(), width: 2.5 });
    plane.line([[0, H], [1, H]], { dash: [7, 5], width: 2 });
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    plane.write(`H = ${show(H, 3)}`, plane.px([1, H])[0] + 8, plane.px([1, H])[1], colors.ink, `italic 17px ${FONT}`);
  },
};
