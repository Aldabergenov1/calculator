// Codes that read a message letter by letter: a segment that shrinks, a model that learns, a dictionary of phrases.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isVector, number, show } from '../../engine/values.js';
import { hash, uniform } from '../chance/trials.js';
import { FONT, box, clamp, extra, needed, put, ruler } from './columns.js';
import { H, lawOf, letter, whole } from './law.js';

// ---------- arithmetic coding ----------

/** The number x of the unit segment is read as n letters: [{ k: letter, from, wide: its piece of the current segment, at: x inside this segment }]. */
export function reading(law, x, n) {
  const out = [];
  for (let step = 0, at = x; step < n; step++) {
    let k = 0, from = 0;
    while (k < law.length - 1 && at >= from + law[k]) from += law[k++];
    out.push({ k, from, wide: law[k], at });
    at = clamp((at - from) / law[k], 0, 1 - 1e-12);
  }
  return out;
}
/** The shortest binary word whose whole segment lies in [a, b). */
export function binaryInside(a, b) {
  for (let n = 0; n <= 50; n++) { const m = Math.ceil(a * 2 ** n - 1e-9); if ((m + 1) / 2 ** n <= b + 1e-12) return n ? m.toString(2).padStart(n, '0') : ''; }
  return '';
}
const point = (x) => { if (!(number(x) >= 0 && x < 1)) throw new Error(T`Число от 0 до 1, единица не годится`); return x; };
/** Number of the letter that stands at the place k when x is read. */
export const readAt = (p, x, k) => reading(lawOf(p), point(x), whole(1, 40, k)).at(-1).k + 1;
export const arithmetic = { // arithmetic(p, x, n): the segment of n letters that contains x; every row is the chosen piece of the previous one, stretched
  args: 3, color: needed,
  make([p, x, n]) {
    const law = lawOf(p); if (law.some((a) => a <= 0)) throw new Error(T`Нулевые вероятности здесь не нужны`);
    const steps = reading(law, point(x), whole(1, 12, n)); let a = 0, wide = 1;
    for (const s of steps) { a += wide * s.from; wide *= s.wide; }
    return { law, x, steps, a, wide, word: binaryInside(a, a + wide), handles: [{ arg: 1, at: [x, 0.4], value: ([z]) => clamp(z, 0, 0.9999) }] };
  },
  describe: ({ steps, a, wide, word }) => [T`буквы: ${steps.map((s) => letter(s.k)).join('')}`, T`отрезок от ${show(a, 5)} шириной ${show(wide, 4)}, бит: ${show(-Math.log2(wide), 4)}`, T`код: ${word}, бит: ${word.length}`],
  draw(plane, { law, steps }, { s }) {
    const unit = 1 / plane.view.scale, got = Math.ceil(steps.length * s), row = 8 / Math.max(6, steps.length + 0.5), high = 0.6 * row;
    steps.slice(0, Math.max(1, got)).forEach(({ k, from, wide, at }, n) => {
      const y = -n * row; let left = 0;
      law.forEach((p, j) => {
        const mine = j === k && got > 0;
        box(plane, left, left + p, y - high, y, { fill: mine ? needed() : colors.grid, alpha: mine ? 0.5 : 0.6, width: 0 });
        box(plane, left, left + p, y - high, y, { color: colors.axis, width: 1 });
        if (p * unit > 14) put(plane, letter(j), [left + p / 2, y - high / 2], Infinity, colors.ink, 16);
        left += p;
      });
      if (n + 1 < Math.max(1, got)) for (const [x0, x1] of [[from, 0], [from + wide, 1]]) plane.line([[x0, y - high], [x1, y - row]], { color: needed(), width: 1.5 });
      plane.line([[at, y - high - 0.06 * row], [at, y + 0.06 * row]], { color: extra(), width: 2.5 });
    });
  },
};

// ---------- a model that learns ----------

const LETTERS = hash('sample');
/** A record of n tosses, 1 with the probability p; k chooses one of the records. */
export function sample(p, n, k) { if (!(number(p) >= 0 && p <= 1)) throw new Error(T`Вероятность лежит от 0 до 1`); whole(1, 2000, n); return Array.from({ length: n }, (_, j) => +(uniform(Math.round(number(k)), LETTERS, j + 1) < p)); }
const digits = (m) => { if (!isVector(m) || m.some((x) => x !== 0 && x !== 1)) throw new Error(T`Нужна запись из нулей и единиц: (0, 1, 1)`); return m; };
/** Bits paid for every toss by Laplace's rule: the probability of what has already come k times out of n is (k + 1)/(n + 2). */
export function learned(m) { const seen = [0, 0]; return digits(m).map((x) => { const p = (seen[x] + 1) / (seen[0] + seen[1] + 2); seen[x]++; return -Math.log2(p); }); }
/** All bits that a learning model pays for the record. */
export const price = (m) => learned(m).reduce((a, b) => a + b, 0);
export const learn = { // learn(m): the price of every toss for a model that learns on the way
  args: 1, color: needed,
  make([m]) { const all = learned(m), ones = m.reduce((a, b) => a + b, 0); return { m, all, total: price(m), H: H(ones / m.length) }; },
  describe: ({ all, total, H: own }) => [T`бит всего: ${show(total, 4)}, на бросок: ${show(total / all.length, 4)}`, T`знай мы частоты заранее: ${show(all.length * own, 4)}, учёба стоила ${show(total - all.length * own, 3)}`],
  draw(plane, { m, all, H: own }, { s }) {
    const n = all.length, got = Math.round(n * s), unit = 1 / plane.view.scale; let sum = 0;
    ruler(plane); plane.line([[0, 0], [1, 0]], { color: colors.axis, width: 1.5 });
    all.slice(0, got).forEach((b, k) => { box(plane, k / n, (k + 1) / n, 0, b, { fill: m[k] ? extra() : needed(), alpha: 0.5, width: 0 }); if (unit / n > 11) put(plane, String(m[k]), [(k + 0.5) / n, -12 * plane.scaleY], Infinity, colors.label, 14); });
    plane.line(all.slice(0, got).map((b, k) => [(k + 1) / n, (sum += b) / (k + 1)]), { color: colors.ink, width: 2.5 });
    plane.line([[0, own], [1, own]], { dash: [7, 5], width: 2 });
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    plane.write(show(own, 3), plane.px([1, 0])[0] + 8, plane.px([0, own])[1], colors.ink, `italic 17px ${FONT}`);
  },
};

// ---------- Lempel and Ziv ----------

/** The record cut into phrases, each is an old phrase and one more letter: [{ from, to, old: number of the old phrase, 0 is the empty one }]. */
export function cut(m) {
  const known = new Map([['', 0]]), out = [];
  for (let from = 0; from < m.length;) {
    let to = from, now = '';
    while (to < m.length && known.has(now + m[to])) now += m[to++];
    out.push({ from, to: Math.min(m.length, to + 1), old: known.get(now) });
    if (to < m.length) known.set(now + m[to], out.length);
    from = to + 1;
  }
  return out;
}
/** Bits for the phrases: the number of an old one among those that are known, and a letter. */
export const zipped = (m) => cut(digits(m)).reduce((sum, _, k) => sum + Math.ceil(Math.log2(k + 1)) + 1, 0);
/** The same piece n times. */
export const again = (m, n) => { digits(m); whole(1, 1000, n); if (m.length * n > 2000) throw new Error(T`Запись длиннее 2000 букв`); return Array.from({ length: n }, () => m).flat(); };
export const phrases = { // phrases(m): the record cut into phrases; a line shows which old phrase a new one repeats
  args: 1, color: needed,
  make([m]) { const all = cut(digits(m)), wide = m.length <= 48 ? 16 : 32; return { m, all, wide, lines: Math.ceil(m.length / wide), bits: zipped(m) }; },
  describe: ({ m, all, bits }) => [T`букв: ${m.length}, фраз: ${all.length}, бит: ${bits}`],
  draw(plane, { m, all, wide, lines }, { s }) {
    const row = 8 / Math.max(6, lines), high = 0.62 * row, got = Math.ceil(all.length * s), unit = 1 / plane.view.scale;
    m.forEach((x, k) => { const c = k % wide, y = -Math.floor(k / wide) * row; if (unit / wide > 9) put(plane, String(x), [(c + 0.5) / wide, y - high / 2], Infinity, colors.ink, Math.min(17, 0.8 * unit / wide)); });
    all.slice(0, got).forEach(({ from, to }, n) => {
      for (let a = from; a < to;) {
        const line = Math.floor(a / wide), b = Math.min(to, (line + 1) * wide), y = -line * row, x0 = (a % wide) / wide + 0.0025, x1 = x0 + (b - a) / wide - 0.005, last = n === got - 1 && s < 1;
        box(plane, x0, x1, y - high, y, { fill: needed(), alpha: last ? 0.5 : n % 2 ? 0.28 : 0.12, width: 0 });
        box(plane, x0, x1, y - high, y, { color: needed(), width: last ? 2.5 : 1.2 });
        a = b;
      }
    });
  },
};
