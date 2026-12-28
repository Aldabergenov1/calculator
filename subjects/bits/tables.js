// Two values at once: a table of joint probabilities [..; ..], a row for every x, a column for every y. What one of them tells about the other.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isMatrix, matrix, number, show } from '../../engine/values.js';
import { FONT, box, clamp, extra, needed, put, ruler } from './columns.js';
import { entropy, lawOf, letter, weight, whole } from './law.js';

/** Rows of a table whose entries are probabilities with the sum 1. */
export function tableOf(J) {
  if (!isMatrix(J)) throw new Error(T`Нужна таблица вероятностей: [0.4, 0.1; 0.1, 0.4]`);
  const wide = J.m[0].length, all = lawOf(J.m.flat());
  return J.m.map((_, k) => all.slice(k * wide, (k + 1) * wide));
}
const sum = (list) => list.reduce((a, b) => a + b, 0);
/** Distribution of x and of y alone. */
export const ofX = (J) => tableOf(J).map(sum);
export const ofY = (J) => { const t = tableOf(J); return t[0].map((_, j) => sum(t.map((row) => row[j]))); };
/** What x and y have in common, in bits. */
export const I = (J) => Math.max(0, entropy(ofX(J)) + entropy(ofY(J)) - entropy(tableOf(J).flat()));

/** Rows are probabilities of y for every x. */
function channelOf(W) {
  if (!isMatrix(W)) throw new Error(T`Нужна таблица условных вероятностей: [0.9, 0.1; 0.1, 0.9]`);
  return W.m.map((row) => { try { return lawOf(row); } catch { throw new Error(T`В каждой строке сумма вероятностей должна быть 1`); } });
}
/** The table of x with the law p and y that comes out of the channel W. */
export function joint(p, W) {
  const law = lawOf(p), rows = channelOf(W);
  if (rows.length !== law.length) throw new Error(T`Строк в канале ${rows.length}, а исходов ${law.length}`);
  return matrix(rows.map((row, k) => row.map((x) => x * law[k])));
}
/** A channel that flips a bit with the probability f. */
export function flip(f) { if (!(number(f) >= 0 && f <= 1)) throw new Error(T`Вероятность лежит от 0 до 1`); return matrix([[1 - f, f], [f, 1 - f]]); }

export const given = { // given(J): the segment is divided between the values of y, inside each piece stand the columns of x; s takes them from "y is unknown" to "y is known"
  args: 1, color: needed,
  make([J]) {
    const t = tableOf(J), x = ofX(J), y = ofY(J), HX = entropy(x), both = entropy(t.flat()), HY = entropy(y);
    return { t, x, y, HX, rest: Math.max(0, both - HY), common: I(J) };
  },
  describe: ({ HX, rest, common }) => [`H(X) = ${show(HX, 4)}, H(X|Y) = ${show(rest, 4)}`, `I = ${show(common, 4)}`],
  draw(plane, { t, x, y, HX, rest }, { s }) {
    const unit = 1 / plane.view.scale; let left = 0, area = 0;
    y.forEach((w, j) => {
      if (!w) return;
      let from = left;
      const law = x.map((p, k) => p + (t[k][j] / w - p) * s);
      law.forEach((p, k) => {
        if (p <= 1e-9) return;
        const wide = p * w, high = weight(p), color = colors.series[2 + (k % 6)], text = show(high, 2);
        area += wide * high;
        box(plane, from, from + wide, 0, high, { fill: needed(), alpha: 0.3, width: 0 }); box(plane, from, from + wide, 0, high, { color: needed(), width: 1.5 });
        box(plane, from, from + wide, 0, 5 * plane.scaleY, { fill: color, width: 0 });
        if (wide * unit > 14) put(plane, letter(k), [from + wide / 2, 18 * plane.scaleY], Infinity, colors.ink, 16);
        if (wide * unit > 8 * text.length && high > 40 * plane.scaleY) put(plane, text, [from + wide / 2, high + 11 * plane.scaleY], Infinity, colors.ink, 14);
        from += wide;
      });
      plane.line([[left + w, 0], [left + w, HX + 60 * plane.scaleY]], { color: colors.axis, width: 1.5, dash: [3, 4] });
      if (w * unit > 40) put(plane, `Y = ${j + 1}`, [left + w / 2, -32 * plane.scaleY], Infinity, colors.label, 14);
      left += w;
    });
    plane.line([[0, HX], [1, HX]], { dash: [7, 5], width: 2 });
    if (HX - area > 1e-6) { box(plane, 1.01, 1.04, area, HX, { fill: extra(), width: 0 }); plane.line([[0, area], [1, area]], { color: extra(), width: 2 }); }
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    plane.write(show(HX, 3), plane.px([1.05, 0])[0], plane.px([0, HX])[1], colors.ink, `italic 17px ${FONT}`);
    if (HX - area > 18 * plane.scaleY) plane.write(show(area, 3), plane.px([1.05, 0])[0], plane.px([0, area])[1], extra(), `italic 17px ${FONT}`);
  },
};

export const table = { // table(J): every cell has a square as large as its probability; the orange frame is what it would be if x and y were independent
  args: 1, color: needed,
  make([J]) { return { t: tableOf(J), x: ofX(J), y: ofY(J), common: I(J) }; },
  describe: ({ x, y, common }) => [`X: ${show(x, 3)}, Y: ${show(y, 3)}`, `I = ${show(common, 4)}`],
  draw(plane, { t, x, y }) {
    const rows = x.length, wide = y.length, n = Math.max(rows, wide), size = 1 / n, tall = plane.scaleY / plane.view.scale, most = Math.sqrt(Math.max(...t.flat(), ...x.flatMap((a) => y.map((b) => a * b)))), square = (cx, cy, p, look) => { const r = (0.47 * size * Math.sqrt(p)) / most; box(plane, cx - r, cx + r, cy - r * tall, cy + r * tall, look); };
    t.forEach((row, k) => row.forEach((p, j) => {
      const cx = (j + 0.5) * size, cy = -(k + 0.5) * size * tall, half = 0.5 * size;
      box(plane, cx - half, cx + half, cy - half * tall, cy + half * tall, { color: colors.grid, width: 1.5 });
      if (p > 0) square(cx, cy, p, { fill: needed(), alpha: 0.5, width: 0 });
      square(cx, cy, x[k] * y[j], { color: extra(), width: 2 });
      if (size / plane.view.scale > 44) put(plane, show(p, 3), [cx, cy], Infinity, colors.ink, 16);
    }));
    y.forEach((p, j) => put(plane, show(p, 3), [(j + 0.5) * size, 14 * plane.scaleY], size / plane.view.scale, colors.label, 15));
    x.forEach((p, k) => put(plane, show(p, 3), [wide * size + 26 * plane.view.scale, -(k + 0.5) * size * tall], Infinity, colors.label, 15));
  },
};

export const shares = { // shares(J): the whole entropy as a bar, x takes a part from the left, y from the right, and they overlap by what they have in common
  args: 1, color: needed,
  make([J]) { const both = entropy(tableOf(J).flat()); if (!both) throw new Error(T`Здесь всё известно заранее, делить нечего`); return { both, HX: entropy(ofX(J)), HY: entropy(ofY(J)), common: I(J) }; },
  describe: ({ both, HX, HY, common }) => [`H(X,Y) = ${show(both, 4)}, H(X) = ${show(HX, 4)}, H(Y) = ${show(HY, 4)}`, `H(X|Y) = ${show(both - HY, 4)}, H(Y|X) = ${show(both - HX, 4)}, I = ${show(common, 4)}`],
  draw(plane, { both, HX, HY, common }) {
    const a = HX / both, b = 1 - HY / both, unit = 1 / plane.view.scale, bar = (x0, x1, y, color, name, value, alpha = 0.4) => { if (x1 - x0 < 1e-9) return; box(plane, x0, x1, y - 0.7, y, { fill: color, alpha, width: 0 }); box(plane, x0, x1, y - 0.7, y, { color, width: 2 }); const room = (x1 - x0) * unit, full = `${name} ${show(value, 3)}`; put(plane, room > 7.5 * full.length ? full : name.length < 3 ? show(value, 2) : name, [(x0 + x1) / 2, y - 0.35], room + 24, colors.ink, room > 60 ? 15 : 12); };
    bar(0, 1, 0, colors.label, 'H(X,Y)', both, 0.2);
    bar(0, a, -1, needed(), 'H(X)', HX); bar(b, 1, -2, needed(), 'H(Y)', HY);
    bar(0, b, -3, colors.label, 'H(X|Y)', both - HY, 0.2); bar(b, a, -3, extra(), 'I', common, 0.5); bar(a, 1, -3, colors.label, 'H(Y|X)', both - HX, 0.2);
    for (const x of [a, b]) plane.line([[x, 0], [x, -3.7]], { color: colors.axis, width: 1, dash: [3, 4] });
  },
};

export const cascade = { // cascade(p, W, n): how much is still known about the input after 1, 2, …, n passes through the same channel
  args: 3, color: needed,
  make([p, W, n]) {
    const rows = channelOf(W), law = lawOf(p); whole(1, 40, n);
    joint(law, W); // as many probabilities as inputs
    if (rows.length !== rows[0].length) throw new Error(T`Чтобы идти через канал снова, входов и выходов должно быть поровну`);
    const all = [entropy(law)]; let now = law.map((_, k) => law.map((__, j) => +(k === j)));
    for (let k = 0; k < n; k++) { now = now.map((row) => rows[0].map((_, j) => sum(row.map((x, i) => x * rows[i][j])))); all.push(I(joint(law, matrix(now)))); }
    return { all };
  },
  describe: ({ all }) => T`бит после ${all.length - 1} проходов: ${show(all.at(-1), 4)}`,
  draw(plane, { all }, { s }) {
    const n = all.length, wide = 1 / n, got = Math.ceil((n - 1) * s) + 1, unit = wide / plane.view.scale;
    ruler(plane); plane.line([[0, 0], [1, 0]], { color: colors.axis, width: 1.5 });
    all.slice(0, got).forEach((y, k) => { box(plane, (k + 0.08) * wide, (k + 0.92) * wide, 0, y, { fill: needed(), alpha: k ? 0.35 : 0.6, width: 0 }); if (unit > 32) put(plane, show(y, 3), [(k + 0.5) * wide, y + 11 * plane.scaleY], Infinity, colors.ink, 14); if (unit > 12) put(plane, String(k), [(k + 0.5) * wide, -13 * plane.scaleY], Infinity, colors.label, 14); });
  },
};

// ---------- densities ----------

export const slices = { // slices(p): the segment of values cut into n equal pieces; heights are counted from the piece itself, log2(1/(n p)), and may be negative; the area is the entropy of the density
  args: 1, color: needed,
  make([p]) { const law = lawOf(p), n = law.length; return { law, n, h: entropy(law) - Math.log2(n), ends: law.reduce((all, w) => [...all, all.at(-1) + w], [0]) }; },
  describe: ({ h, n }) => [T`площадь со знаком: ${show(h, 4)}`, T`кусков: ${n}, их энтропия: ${show(h + Math.log2(n), 4)}`],
  draw(plane, { law, n, ends, h }) {
    const unit = 1 / plane.view.scale;
    law.forEach((p, k) => { if (p * unit < 0.02) return; const y = weight(p) - Math.log2(n), color = y < 0 ? extra() : needed(); box(plane, ends[k], ends[k + 1], 0, y, { fill: color, alpha: 0.35, width: 0 }); if (p * unit > 4) box(plane, ends[k], ends[k + 1], 0, y, { color, width: 1 }); });
    plane.line([[0, h], [1, h]], { dash: [7, 5], width: 2 });
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    plane.write(`h = ${show(h, 3)}`, plane.px([1, h])[0] + 8, plane.px([1, h])[1], colors.ink, `italic 17px ${FONT}`);
  },
};

/** Among the distributions on 1, 2, …, n with the given mean the one with the largest entropy: every next probability is the previous one times the same factor. */
export function tilted(n, m) {
  whole(2, 60, n);
  if (!(number(m) > 1 && m < n)) throw new Error(T`Среднее лежит строго между 1 и ${n}`);
  const law = (t) => { const raw = Array.from({ length: n }, (_, k) => Math.exp(t * (t > 0 ? k + 1 - n : k))), all = sum(raw); return raw.map((x) => x / all); };
  let a = -40, b = 40;
  for (let k = 0; k < 100; k++) { const t = (a + b) / 2; if (average(law(t)) < m) a = t; else b = t; }
  return law((a + b) / 2);
}
/** The mean of a distribution on 1, 2, …, n. */
export const average = (p) => sum(lawOf(p).map((x, k) => (k + 1) * x));
export const faces = { // faces(p): probabilities of 1, 2, …, n as bars on a support that stands under the mean
  args: 1, color: needed,
  make([p]) { const law = lawOf(p); return { law, mean: average(p), H: entropy(law) }; },
  describe: ({ mean, H }) => [T`среднее: ${show(mean, 4)}`, T`энтропия: ${show(H, 4)}`],
  draw(plane, { law, mean }, { nth }) {
    const n = law.length, wide = 1 / n, unit = wide / plane.view.scale, color = nth ? extra() : needed(), at = (mean - 0.5) / n, r = 9;
    if (!nth) { ruler(plane); plane.line([[0, 0], [1, 0]], { color: colors.axis, width: 1.5 }); }
    law.forEach((p, k) => {
      if (nth) { plane.line([[(k + 0.06) * wide, p], [(k + 0.94) * wide, p]], { color, width: 4 }); return; }
      box(plane, (k + 0.06) * wide, (k + 0.94) * wide, 0, p, { fill: color, alpha: 0.4, width: 0 });
      if (unit > 30) put(plane, show(p, unit > 44 ? 3 : 2), [(k + 0.5) * wide, p + 11 * plane.scaleY], Infinity, colors.ink, 14);
      if (unit > 12) put(plane, String(k + 1), [(k + 0.5) * wide, -12 * plane.scaleY], Infinity, colors.label, 14);
    });
    const y = -22 * plane.scaleY; plane.line([[at, y], [at - r * plane.view.scale, y - 15 * plane.scaleY], [at + r * plane.view.scale, y - 15 * plane.scaleY]], { closed: true, fill: color, width: 0 });
  },
};
