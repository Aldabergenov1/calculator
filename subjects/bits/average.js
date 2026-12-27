// Entropy as an average: of a coin with every possible p, and of a long message letter by letter.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { hash, seedOf, uniform } from '../chance/trials.js';
import { clamp, needed, put } from './columns.js';
import { H, entropy, lawOf, weight, whole } from './law.js';

export const coin = { // coin(p): a point on the curve of the entropy of a coin
  args: 1, color: needed,
  make([p]) { if (!(number(p) >= 0 && p <= 1)) throw new Error(T`Вероятность лежит от 0 до 1`); return { p, handles: [{ arg: 0, at: [p, H(p)], value: ([x]) => clamp(x, 0, 1) }] }; },
  describe: ({ p }) => T`энтропия монеты: ${show(H(p), 4)}`,
  draw(plane, { p }, { nth }) {
    if (!nth) plane.line(Array.from({ length: 301 }, (_, k) => { const x = (1 - Math.cos((Math.PI * k) / 300)) / 2; return [x, H(x)]; }), { color: needed(), width: 3 });
    plane.line([[p, 0], [p, H(p)], [0, H(p)]], { width: 1.5, dash: [5, 5] });
    plane.dot([p, H(p)], 6, needed());
    put(plane, show(H(p), 3), [p, H(p) + 16 * plane.scaleY], Infinity, colors.ink, 17);
  },
};

const LETTERS = hash('letters');
/** Weights of the letters 1…n of a message where letters are independent. */
export function message(law, n, seed) {
  return Array.from({ length: n }, (_, k) => {
    let u = uniform(seed, LETTERS, k + 1), j = 0;
    while (j < law.length - 1 && u >= law[j]) u -= law[j++];
    return weight(law[j]);
  });
}
export const stream = { // stream(p, n): bits of every letter of a message and their mean so far
  args: 2, color: needed,
  make([p, n]) { const law = lawOf(p); return { law, H: entropy(law), n: whole(1, 5000, n) }; },
  describe({ law, H: exact, n }, item, scene, options) {
    const all = message(law, n, seedOf(options)), sum = all.reduce((a, b) => a + b, 0);
    return [T`бит всего: ${show(sum, 4)}, на букву: ${show(sum / n, 4)}`, T`энтропия: ${show(exact, 4)}`];
  },
  draw(plane, { law, H: exact, n }, { options, s }) {
    const all = message(law, n, seedOf(options)), got = Math.round(n * s), top = Math.max(1, ...law.filter((p) => p > 0).map(weight)), wide = clamp(0.5 / n / plane.view.scale, 0.6, 9);
    let sum = 0;
    const ticks = all.slice(0, got).flatMap((w, k) => [[(k + 0.5) / n, 0], [(k + 0.5) / n, w], null]), mean = all.slice(0, got).map((w, k) => [(k + 1) / n, (sum += w) / (k + 1)]);
    plane.line([[0, top], [0, 0], [1, 0]], { color: colors.axis, width: 1 });
    plane.ctx.textAlign = 'right'; plane.ctx.textBaseline = 'middle';
    for (let b = 0; b <= top + 1e-9; b++) plane.write(String(b), plane.px([0, 0])[0] - 7, plane.px([0, b])[1]);
    for (const part of [0.5, 1]) put(plane, String(Math.round(n * part)), [part, -13 * plane.scaleY], Infinity, colors.label, 14);
    plane.line(ticks, { color: needed(), width: wide, alpha: 0.35 });
    plane.line([[0, exact], [1, exact]], { dash: [7, 5], width: 2 });
    plane.line(mean, { color: needed(), width: 3 });
    plane.ctx.textAlign = 'left';
    plane.write(`H = ${show(exact, 3)}`, plane.px([1, 0])[0] + 8, plane.px([0, exact])[1], colors.ink, 'italic 17px "CMU Serif", Georgia, serif');
  },
};
