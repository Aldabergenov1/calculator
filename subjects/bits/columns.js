// The picture of the whole course: an outcome of probability p is a column p wide and log2(1/p) high, so the area of all columns is the entropy.
// The panel has the same x: there a word of n letters takes 2^-n of the segment.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { niceStep } from '../../engine/plane.js';
import { colors } from '../../engine/theme.js';
import { round, show } from '../../engine/values.js';
import { graph } from '../functions/graph.js';
import { edges, entropy, lawOf, leaves, lengths, letter, weight } from './law.js';

/** Blue is bits that are needed, orange is what is paid above that or done in vain. Rows never get these two colors. */
export const needed = () => colors.series[1];
export const extra = () => colors.series[0];
export const FONT = '"CMU Serif", "Cambria Math", Cambria, Georgia, serif';
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const box = (plane, a, b, y0, y1, look) => plane.line([[a, y0], [a, y1], [b, y1], [b, y0]], { closed: true, ...look });
/** Text in the middle of a place, if there is room for it. */
export function put(plane, text, z, room = Infinity, color = colors.ink, size = 16) {
  if (room < 8 * text.length) return;
  const [x, y] = plane.px(z);
  plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle';
  plane.write(text, x, y, color, `${size}px ${FONT}`);
}

/** A scale of heights at the left end of the unit segment, for pictures whose width is not a number. */
export function ruler(plane) {
  const step = niceStep(plane.scaleY, 45), [, , y0, y1] = plane.bounds, digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  plane.line([[0, y0], [0, y1]], { color: colors.axis, width: 1 });
  plane.ctx.textAlign = 'right'; plane.ctx.textBaseline = 'middle';
  for (let k = Math.ceil(y0 / step); k * step <= y1; k++) plane.write((k * step).toFixed(digits).replace('-', '−'), plane.px([0, 0])[0] - 7, plane.px([0, k * step])[1]);
}

/** The graph of a row y = …; where a function refuses the number, as entropy does outside 0 and 1, there is a gap. */
export function curve(plane, it) {
  const f = (x) => { try { return it.fn(x); } catch { return NaN; } };
  plane.fade = it.fade; plane.line(graph(plane, f), { color: it.color ?? colors.ink, width: 3 });
}

/** How flat the columns are at the moment s: they stand at both ends of the motion and lie level in the middle of it. */
export const flatness = (s) => { const t = clamp(Math.min(s, 1 - s) / 0.35, 0, 1); return t * t * (3 - 2 * t); };

export const bits = { // bits(p): columns of a distribution
  args: 1, color: needed,
  make([p]) {
    const law = lawOf(p), H = entropy(law), ends = edges(law);
    const handles = law.slice(1).map((_, k) => ({
      arg: 0, parts: [k, k + 1], at: [ends[k + 1], 0],
      value: ([x]) => { const two = p[k] + p[k + 1], least = Math.min(0.01, two / 2), left = round(clamp(x - ends[k], least, two - least), 2); return [left, Math.max(0, two - left)]; },
    }));
    return { law, H, ends, handles };
  },
  describe: ({ H }) => T`площадь, бит в среднем: ${show(H, 4)}`,
  draw(plane, { law, H, ends }, { s }) {
    const flat = flatness(s), unit = 1 / plane.view.scale;
    law.forEach((p, k) => {
      if (!p) return;
      const high = weight(p) * (1 - flat) + H * flat, room = p * unit;
      box(plane, ends[k], ends[k + 1], 0, high, { fill: needed(), alpha: 0.3, width: 0 });
      box(plane, ends[k], ends[k + 1], 0, high, { color: needed(), width: 2 });
      if (room > 15) put(plane, letter(k), [ends[k] + p / 2, 14 * plane.scaleY], Infinity, colors.ink, 17);
      const text = show(weight(p), 3), small = room < 8 * text.length;
      if (flat < 0.05 && room >= 6 * text.length) put(plane, text, [ends[k] + p / 2, Math.max(high + 12 * plane.scaleY, room > 15 ? 33 * plane.scaleY : 0)], Infinity, colors.ink, small ? 12 : 16); // above the letter when the column is low
    });
    plane.line([[0, H], [1, H]], { dash: [7, 5], width: 2 });
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    plane.write(`H = ${show(H, 4)}`, plane.px([1, H])[0] + 8, plane.px([1, H])[1], colors.ink, 'italic 17px "CMU Serif", Georgia, serif');
  },
};

export const treePanel = {
  label: 'Вопросы', title: 'Самые выгодные вопросы «да или нет»: дерево Хаффмана', when: (items) => ofType(items, 'bits', 'cross').some(({ law, p }) => (law ?? p).length <= 64),
  draw(plane, { items, main }) {
    const [shape] = ofType(items, 'bits', 'cross');
    if (!shape) return { empty: T`Напиши bits(p), и здесь появится дерево вопросов.` };
    if ((shape.law ?? shape.p).length > 64) return { empty: T`Для дерева исходов слишком много.` };
    const law = shape.law ?? shape.p, depth = lengths(shape.q ?? law), all = leaves(depth), deep = Math.max(1, ...depth), top = 40, row = Math.min(54, (plane.h - top - 26) / deep);
    plane.view = { x: main.view.x, y: 0, scale: main.view.scale };
    const at = (x, d) => [x, plane.at(0, top + d * row)[1]], seen = new Set(), unit = 1 / plane.view.scale;
    for (const { from, length } of all) for (let d = 0; d < length; d++) { // edges from a question to both answers
      const wide = 2 ** -d, left = Math.floor(from / wide + 1e-9) * wide, key = `${d}/${left}`;
      if (seen.has(key)) continue;
      seen.add(key);
      for (const side of [0, 1]) {
        const end = [left + (side + 0.5) * wide / 2, d + 1];
        plane.line([at(left + wide / 2, d), at(...end)], { width: 1.5 });
        if (wide * unit > 90) { const [x, y] = [left + wide / 2, d].map((v, i) => (v + end[i]) / 2); put(plane, String(side), at(x + (side ? 1 : -1) * 11 / unit, y - 0.08), Infinity, colors.label, 14); }
      }
      plane.dot(at(left + wide / 2, d), 4);
    }
    for (const { k, from, length } of all) {
      const wide = 2 ** -length, half = Math.min(11, 0.46 * row) * plane.scaleY, [x, y] = at(from + wide / 2, length);
      box(plane, from + 1.5 / unit, from + wide - 1.5 / unit, y - half, y + half, { fill: colors.paper, width: 0 });
      box(plane, from + 1.5 / unit, from + wide - 1.5 / unit, y - half, y + half, { fill: needed(), alpha: 0.3, width: 0 });
      box(plane, from + 1.5 / unit, from + wide - 1.5 / unit, y - half, y + half, { color: needed(), width: 1.5 });
      if (wide * unit > 14) put(plane, letter(k), [x, y]);
    }
    return { title: T`Вопросов в среднем ${show(law.reduce((sum, p, k) => sum + p * depth[k], 0), 4)}, энтропия ${show(shape.H, 4)}` };
  },
};
