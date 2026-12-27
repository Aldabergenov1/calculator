// Finding one thing among n: how many answers it takes and how many bits each of them brings. All pictures are one unit wide.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { box, clamp, extra, needed, put } from './columns.js';
import { weight, whole } from './law.js';

const DEEP = 8; // height of the picture of questions, however many of them there are
/** Questions "is it at most m?" for the number x of 1…n, m cuts off the share t of what is left: [{ lo, hi, cut, yes }], the last one is what is found. */
export function ask(n, x, t) {
  const steps = [];
  let lo = 0, hi = n; // the number is in (lo, hi]
  while (hi - lo > 1) {
    const cut = lo + clamp(Math.round((hi - lo) * t), 1, hi - lo - 1), yes = x <= cut;
    steps.push({ lo, hi, cut, yes });
    if (yes) hi = cut; else lo = cut;
  }
  return [...steps, { lo, hi }];
}

export const questions = { // questions(n, x, t): the segment 1…n shrinks with every answer; t is the share that a question cuts off, by default a half
  args: [2, 3], color: needed,
  make([n, x, share]) {
    const t = share ?? 0.5;
    whole(2, 1e6, n); whole(1, n, x);
    if (!(number(t) >= 0.02 && t <= 0.98)) throw new Error(T`Доля разреза от 0.02 до 0.98`);
    const steps = ask(n, x, t), row = DEEP / Math.max(DEEP, steps.length);
    const handles = [{ arg: 1, at: [(x - 0.5) / n, 0.35], value: ([u]) => clamp(Math.ceil(u * n), 1, n) }];
    if (share !== undefined && steps.length > 1) handles.push({ arg: 2, at: [steps[0].cut / n, -0.72 * row], value: ([u]) => clamp(Math.round(u * 100) / 100, 0.02, 0.98) });
    return { n, x, t, steps, row, handles };
  },
  describe: ({ n, steps }) => [T`вопросов: ${steps.length - 1}`, T`бит вместе: ${show(Math.log2(n), 4)}`],
  draw(plane, { n, x, steps, row }, { s }) {
    const shown = Math.round((steps.length - 1) * s), unit = 1 / plane.view.scale, place = (x - 0.5) / n, thin = 1.5 / unit;
    put(plane, String(x), [place, 0.35 + 20 * plane.scaleY]);
    steps.slice(0, shown + 1).forEach(({ lo, hi, cut, yes }, k) => {
      const y1 = -k * row, y0 = y1 - 0.72 * row, a = lo / n, b = Math.max(hi / n, a + 2 * thin), middle = (y0 + y1) / 2, asked = k < shown;
      box(plane, 0, 1, y0, y1, { fill: colors.grid, width: 0, alpha: 0.55 });
      box(plane, a, b, y0, y1, { fill: needed(), alpha: asked ? 0.2 : 0.6, width: 0 });
      if (asked) {
        box(plane, yes ? a : cut / n, yes ? cut / n : b, y0, y1, { fill: needed(), alpha: 0.5, width: 0 });
        plane.line([[cut / n, y0], [cut / n, y1]], { color: colors.ink, width: 2 });
      }
      plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
      if ((b - a) * unit > 40) plane.write(String(hi - lo), plane.px([a, 0])[0] + 7, plane.px([0, middle])[1], colors.ink);
      if (asked && row * 0.72 / plane.scaleY > 12) plane.write(`${yes ? T`да` : T`нет`}, ${show(Math.log2((hi - lo) / (yes ? cut - lo : hi - cut)), 3)}`, plane.px([1, 0])[0] + 8, plane.px([0, middle])[1], colors.ink);
    });
  },
};

const WIDE = 8; // boxes in a row
/** Boxes in the order in which they are opened: mixed up, but always in the same way. */
export function order(n) {
  let step = Math.max(1, Math.round(0.618 * n));
  const common = (a, b) => (b ? common(b, a % b) : a);
  while (common(step, n) > 1) step++;
  return Array.from({ length: n }, (_, k) => (k * step + 2) % n);
}
export const search = { // search(n, k): one of n boxes has the key; k boxes were empty, and the next one had it
  args: 2, color: needed,
  make([n, k]) { whole(2, 64, n); whole(0, n - 1, k); return { n, k }; },
  describe: ({ n, k }) => [T`бит в пустых ящиках: ${show(Math.log2(n / (n - k)), 4)}`, T`бит в ящике с ключом: ${show(Math.log2(n - k), 4)}`],
  draw(plane, { n, k }, { s }) {
    const all = Math.log2(n), rows = Math.ceil(n / WIDE), high = Math.max(all, 0.62 * rows), opened = Math.round(k * Math.min(1, s / 0.9)), found = s >= 1, side = order(n), gap = 0.008, gapY = gap * plane.scaleY / plane.view.scale;
    const cell = (place) => { const x = place % WIDE, y = Math.floor(place / WIDE); return [x / WIDE + gap, (x + 1) / WIDE - gap, high * (1 - (y + 1) / rows) + gapY, high * (1 - y / rows) - gapY]; };
    side.forEach((place, turn) => {
      const spot = cell(place), key = turn === k, open = turn < opened;
      box(plane, ...spot, { fill: key && found ? needed() : open ? colors.grid : colors.paper, color: open ? colors.grid : colors.axis, width: 1.5 });
      const middle = [(spot[0] + spot[1]) / 2, (spot[2] + spot[3]) / 2];
      if (open) put(plane, String(turn + 1), middle, Infinity, colors.label, 14);
      if (key && found) put(plane, T`ключ`, middle, Infinity, colors.ink, clamp((spot[1] - spot[0]) / plane.view.scale / 3, 9, 15));
    });
    const left = 1.07, right = 1.2;
    box(plane, left, right, 0, all, { color: colors.axis, width: 1.5 });
    for (let j = 0; j < opened; j++) box(plane, left, right, Math.log2(n / (n - j)), Math.log2(n / (n - j - 1)), { fill: needed(), alpha: 0.3, color: needed(), width: 0.8 });
    if (found) box(plane, left, right, Math.log2(n / (n - k)), all, { fill: needed(), alpha: 0.75, width: 0 });
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    for (let b = 0; b <= all + 1e-9; b++) plane.write(String(b), plane.px([right, 0])[0] + 7, plane.px([0, b])[1]);
  },
};

export const surprise = { // surprise(p): a point on the curve log2(1/p), the bar to the left of the axis has the same height
  args: 1,
  make([p]) { if (!(number(p) > 0 && p <= 1)) throw new Error(T`Вероятность больше 0 и не больше 1`); return { p, handles: [{ arg: 0, at: [p, weight(p)], value: ([x]) => clamp(x, 0.004, 1) }] }; },
  describe: ({ p }) => T`бит: ${show(weight(p), 4)}, вероятность ${show(p, 4)}`,
  draw(plane, { p }, { item, nth }) {
    const [x0, x1] = plane.bounds, high = weight(p), bar = -0.05 - 0.055 * nth;
    if (!nth) plane.line(Array.from({ length: 400 }, (_, k) => { const x = ((k + 1) / 400) ** 2; return x >= x0 && x <= x1 ? [x, weight(x)] : null; }), { color: needed(), width: 3 });
    plane.line([[p, 0], [p, high], [bar, high]], { color: item.color, width: 1.5, dash: [5, 5] });
    plane.line([[bar, 0], [bar, high]], { color: item.color, width: 7 });
    plane.dot([p, high], 6, item.color);
    put(plane, show(high, 3), [p + 24 * plane.view.scale, high + 12 * plane.scaleY], Infinity, item.color, 17);
  },
};
