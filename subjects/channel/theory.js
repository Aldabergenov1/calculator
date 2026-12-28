// What a channel can do at all: flows from inputs to outputs, the best input, codes made at random.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isMatrix, matrix, number, show } from '../../engine/values.js';
import { FONT, box, extra, needed, put } from '../bits/columns.js';
import { H, lawOf, whole } from '../bits/law.js';
import { I, joint, ofY, tableOf } from '../bits/tables.js';
import { distances, randomCode, randomCodes } from './codes.js';
import { noiseOf } from './picture.js';

export const erase = (d) => { noiseOf(d); return matrix([[1 - d, d, 0], [0, d, 1 - d]]); };
/** 0 always comes through, 1 turns into 0 with the probability f. */
export const zed = (f) => { noiseOf(f); return matrix([[1, 0], [f, 1 - f]]); };
/** The best probabilities of the inputs and what they give in bits: Blahut and Arimoto's steps. */
export function optimum(W) {
  if (!isMatrix(W)) throw new Error(T`Нужна таблица условных вероятностей: [0.9, 0.1; 0.1, 0.9]`);
  const rows = W.m.map((row) => { try { return lawOf(row); } catch { throw new Error(T`В каждой строке сумма вероятностей должна быть 1`); } }); let p = rows.map(() => 1 / rows.length), C = 0;
  if (rows.length === 2) { // one number to choose, and the information is concave in it; the steps below would crawl where the channel lets almost nothing through
    const worth = (x) => { const out = rows[0].map((_, j) => (1 - x) * rows[0][j] + x * rows[1][j]); return rows.reduce((s, row, k) => s + (k ? x : 1 - x) * row.reduce((t, y, j) => t + (y > 0 ? (y * Math.log1p((y - out[j]) / out[j])) / Math.LN2 : 0), 0), 0); };
    let a = 0, b = 1; for (let n = 0; n < 80; n++) { const u = a + (b - a) / 3, v = b - (b - a) / 3; if (worth(u) < worth(v)) a = u; else b = v; }
    const x = worth((a + b) / 2) > 1e-15 ? (a + b) / 2 : 0.5; return { p: [1 - x, x], C: Math.max(0, worth(x)) };
  }
  for (let step = 0; step < 4000; step++) {
    const out = rows[0].map((_, j) => rows.reduce((s, row, k) => s + p[k] * row[j], 0)), gain = rows.map((row) => row.reduce((s, x, j) => s + (x > 0 ? x * Math.log2(x / out[j]) : 0), 0)), most = Math.max(...gain), raw = p.map((x, k) => x * 2 ** gain[k]), sum = raw.reduce((a, b) => a + b, 0);
    C = Math.log2(sum); p = raw.map((x) => x / sum);
    if (most - C < 1e-10) break;
  }
  return { p, C };
}
export const capacity = (W) => optimum(W).C;
export const best = (W) => optimum(W).p;

export const flow = { // flow(p, W): from the inputs on the left to the outputs on the right, a stream is as wide as its probability
  args: 2, color: needed,
  make([p, W]) { const J = joint(p, W); return { t: tableOf(J), x: lawOf(p), y: ofY(J), common: I(J) }; },
  describe: ({ common, y }) => [T`выход: ${show(y, 3)}`, `I = ${show(common, 4)}`],
  draw(plane, { t, x, y }) {
    const gap = 0.12, tall = 1 - gap, place = (law) => { const g = law.length > 1 ? gap / (law.length - 1) : 0; let top = 1; return law.map((p) => { const from = top; top -= p * tall + g; return from; }); }, L = place(x), R = place(y), usedL = [...L], usedR = [...R], steps = 24, same = (k, j) => (x.length === 2 && y.length === 3 ? j === 2 * k : j === k), ease = (u) => u * u * (3 - 2 * u), unit = 1 / plane.scaleY;
    x.forEach((_, k) => y.forEach((__, j) => {
      const w = t[k][j] * tall; if (w < 1e-6) return;
      const a = usedL[k], b = usedR[j], top = [], low = []; usedL[k] -= w; usedR[j] -= w;
      for (let i = 0; i <= steps; i++) { const u = i / steps, h = a + (b - a) * ease(u); top.push([0.06 + 0.88 * u, h]); low.unshift([0.06 + 0.88 * u, h - w]); }
      plane.line([...top, ...low], { closed: true, fill: same(k, j) ? needed() : extra(), color: same(k, j) ? needed() : extra(), alpha: 0.4, width: 1 });
    }));
    x.forEach((p, k) => { box(plane, 0, 0.05, L[k] - p * tall, L[k], { fill: colors.ink, width: 0 }); if (p * tall * unit > 6) put(plane, `${k}`, [-0.05, L[k] - (p * tall) / 2], Infinity, colors.ink, 17); });
    y.forEach((p, j) => { box(plane, 0.95, 1, R[j] - p * tall, R[j], { fill: colors.ink, width: 0 }); if (p * tall * unit > 6) put(plane, y.length === 3 ? ['0', '?', '1'][j] : `${j}`, [1.05, R[j] - (p * tall) / 2], Infinity, colors.ink, 17); });
  },
};

export const clouds = { // clouds(f, R, n): how far what is received lies from the word that was sent (blue) and from the nearest of the other 2^(nR) words (orange)
  args: 3, color: needed,
  make([f, R, n]) { noiseOf(f); if (!(number(R) >= 0 && R <= 1)) throw new Error(T`Скорость лежит от 0 до 1`); whole(4, 2000, n); return { f, R, n, all: distances(n, R, f), miss: randomCode(n, R, f) }; },
  describe: ({ f, R, n, miss }) => [T`пропускная способность: ${show(1 - H(f), 4)}, слов: 2^${show(n * R, 4)}`, T`ошибка не больше ${show(miss, 3)}`],
  draw(plane, { all, n }) {
    const wide = 1 / (n + 1), shape = (key) => { const most = Math.max(...all.map((x) => x[key])); return all.flatMap((x, k) => [[k * wide, x[key] / most], [(k + 1) * wide, x[key] / most]]); }; // each curve is raised to one: a narrow one would hide the other
    plane.line([[0, 0], [1, 0]], { color: colors.axis, width: 1.5 });
    for (const x of [0, 0.25, 0.5, 0.75, 1]) put(plane, String(x), [x, -13 * plane.scaleY], Infinity, colors.label, 14);
    for (const [key, color] of [['other', extra()], ['true', needed()]]) { plane.line([[0, 0], ...shape(key), [1, 0]], { closed: true, fill: color, alpha: 0.4, width: 0 }); plane.line(shape(key), { color, width: 2 }); }
  },
};

export const cliff = { // cliff(f, n): the bound on the error of a random code against its rate; the vertical line is the capacity
  args: 2, color: needed,
  make([f, n]) { noiseOf(f); whole(4, 3000, n); const miss = randomCodes(n, f); return { C: 1 - H(f), line: Array.from({ length: 101 }, (_, k) => [k / 100, miss(k / 100)]) }; },
  describe: ({ C }) => T`пропускная способность: ${show(C, 4)}`,
  draw(plane, { C, line }, { nth }) {
    plane.line(line, { color: needed(), width: nth ? 2 : 3, alpha: nth ? 0.6 : 1 });
    plane.line([[C, 0], [C, 1.05]], { color: extra(), width: 2, dash: [7, 5] });
    if (!nth) { plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle'; plane.write(`C = ${show(C, 3)}`, plane.px([C, 0])[0] + 6, plane.px([0, 1.05])[1], extra(), `italic 17px ${FONT}`); }
  },
};
