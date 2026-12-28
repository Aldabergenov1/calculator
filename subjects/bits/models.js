// Two distributions at once: outcomes come with the probabilities p, and bits are paid by a model q that may be wrong.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isNumber, number, round, show } from '../../engine/values.js';
import { FONT, box, clamp, extra, needed, put } from './columns.js';
import { edges, entropy, lawOf, letter, weight, whole } from './law.js';

/** Two distributions over the same outcomes; two numbers are two coins. */
export function pairOf(p, q) {
  if (isNumber(p) && isNumber(q)) { if (!(p >= 0 && p <= 1 && q >= 0 && q <= 1)) throw new Error(T`Вероятность лежит от 0 до 1`); return [[p, 1 - p], [q, 1 - q]]; }
  const both = [p, q].map(lawOf);
  if (both[0].length !== both[1].length) throw new Error(T`У двух распределений должно быть поровну исходов`);
  return both;
}
const cost = (p, q) => p.reduce((sum, a, k) => sum + (a > 0 ? (q[k] > 0 ? -a * Math.log2(q[k]) : Infinity) : 0), 0);
/** The mean over p of f; for typed distributions an infinite answer is told in words, on a graph it is a gap. */
const answer = (f) => (p, q) => {
  if (isNumber(p) && isNumber(q) && !(p >= 0 && p <= 1 && q >= 0 && q <= 1)) return NaN;
  const [a, b] = pairOf(p, q), value = f(a, b);
  if (value === Infinity && !isNumber(p)) throw new Error(T`Бесконечно: q даёт ноль тому, что случается`);
  return value;
};
/** Bits per outcome when outcomes come from p and are weighed by q. */
export const CE = answer(cost);
export const KL = answer((p, q) => Math.max(0, cost(p, q) - entropy(p)));

/** Probabilities of n equal pieces of the segment from 0 to 1 under a bell with the center m and the deviation s. */
export function bell(n, m, s) {
  whole(2, 200, n); number(m);
  if (!(number(s) > 0)) throw new Error(T`Отклонение должно быть больше нуля`);
  const top = Array.from({ length: n }, (_, k) => -(((k + 0.5) / n - m) ** 2) / (2 * s * s)), most = Math.max(...top), raw = top.map((x) => Math.exp(x - most)), sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((x) => x / sum);
}

const HIGH = 40; // bits: a column of an impossible outcome goes out of sight
/** What a picture of prices needs: widths p, heights cost. */
export function priceOf(p, cost) { return { p, cost, ends: edges(p), H: entropy(p), paid: p.reduce((sum, a, k) => sum + (a ? a * cost[k] : 0), 0) }; }
/** Columns p wide: s = 0 with their own weights, s = 1 with the heights that are paid. */
export function drawPrice(plane, { p, cost: paidFor, ends, H }, s) {
  const unit = 1 / plane.view.scale, high = p.map((a, k) => Math.min(HIGH, weight(a) + (Math.min(HIGH, paidFor[k]) - weight(a)) * s)), paid = p.reduce((sum, a, k) => sum + (a ? a * high[k] : 0), 0);
  p.forEach((a, k) => {
    if (!a) return;
    const own = weight(a), [x0, x1] = [ends[k], ends[k + 1]], mine = Math.min(own, high[k]), room = a * unit, text = show(high[k], 3);
    box(plane, x0, x1, 0, mine, { fill: needed(), alpha: 0.3, width: 0 });
    if (high[k] > own + 1e-9) box(plane, x0, x1, own, high[k], { fill: extra(), alpha: 0.45, width: 0 });
    else if (high[k] < own - 1e-9) box(plane, x0, x1, high[k], own, { color: needed(), width: 1.5, dash: [4, 4] });
    box(plane, x0, x1, 0, high[k], { color: high[k] > own + 1e-9 ? extra() : needed(), width: 2 });
    if (room > 15) put(plane, letter(k), [(x0 + x1) / 2, 14 * plane.scaleY], Infinity, colors.ink, 17);
    if (room >= 6 * text.length && high[k] < HIGH) put(plane, text, [(x0 + x1) / 2, Math.max(high[k], own) + 18 * plane.scaleY], Infinity, colors.ink, room < 8 * text.length ? 12 : 16);
  });
  const lines = [[H, colors.ink, `H = ${show(H, 3)}`], [paid, extra(), show(paid, 3)]], close = Math.abs(paid - H) < 17 * plane.scaleY;
  lines.forEach(([y, color, text], k) => {
    plane.line([[0, y], [1, y]], { color, dash: [7, 5], width: 2 });
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    const [x, at] = plane.px([1, y]);
    if (!close || k === 0) plane.write(text, x + 8, at, color, `italic 17px ${FONT}`);
  });
}
export const cross = { // cross(p, q): the width is the true probability, the height is what the model q charges
  args: 2, color: needed,
  make([p, q]) {
    const [a, b] = pairOf(p, q), shape = priceOf(a, b.map((x) => (x > 0 ? -Math.log2(x) : Infinity))), { ends } = shape, handles = [];
    if (!isNumber(p)) for (let k = 0; k + 1 < a.length; k++) {
      const two = p[k] + p[k + 1], rest = q[k] + q[k + 1];
      handles.push({ arg: 0, parts: [k, k + 1], at: [ends[k + 1], 0], value: ([x]) => { const least = Math.min(0.01, two / 2), left = round(clamp(x - ends[k], least, two - least), 2); return [left, two - left]; } });
      handles.push({ arg: 1, parts: [k, k + 1], at: [(ends[k] + ends[k + 1]) / 2, Math.min(HIGH, -Math.log2(b[k]))], value: ([, y]) => { const least = Math.min(0.01, rest / 2), left = round(clamp(2 ** -y, least, rest - least), 2); return [left, rest - left]; } });
    }
    return { ...shape, q: b, handles };
  },
  describe({ H, paid }) {
    if (paid === Infinity) return T`бесконечно: q даёт ноль тому, что случается`;
    return [T`платим, бит в среднем: ${show(paid, 4)}`, T`энтропия: ${show(H, 4)}, лишних: ${show(Math.max(0, paid - H), 4)}`];
  },
  draw: (plane, shape, { s }) => drawPrice(plane, shape, s),
};

export const compare = { // compare(p, q): two distributions over many small pieces, as densities on the segment from 0 to 1
  args: 2, color: needed,
  make([p, q]) { const [a, b] = pairOf(p, q); return { p: a, q: b, there: KL(p, q), back: KL(q, p) }; },
  describe: ({ there, back }) => [['KL(p, q)', there], ['KL(q, p)', back]].map(([name, x]) => `${name} = ${x === Infinity ? '∞' : show(x, 4)}`),
  draw(plane, { p, q }) {
    const n = p.length, steps = (law) => law.flatMap((a, k) => [[k / n, a * n], [(k + 1) / n, a * n]]);
    plane.line([[0, 0], ...steps(p), [1, 0]], { fill: needed(), alpha: 0.35, width: 0, closed: true });
    plane.line(steps(p), { color: needed(), width: 2 });
    plane.line(steps(q), { color: extra(), width: 3 });
  },
};

export const mark = { args: 2, make: ([x, y]) => ({ x: number(x), y: number(y) }), draw(plane, { x, y }, { item }) { plane.line([[x, 0], [x, y]], { color: item.color, dash: [5, 5], width: 1.5 }); plane.dot([x, y], 6, item.color); } }; // mark(x, y): a point
