// All functions that agree with the examples seen so far. worlds(y, k, g): y are the answers of the world on all inputs, the first k of them are
// known; g are the answers of a hypothesis. An input is a row, a possible world is a column.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isVector, number, show } from '../../engine/values.js';
import { beyond, seen } from './sample.js';

const SHOWN = 16; // columns
const bitsOf = (v) => { if (!isVector(v) || ![4, 8].includes(v.length) || v.some((x) => x !== 0 && x !== 1)) throw new Error(T`Нужны 4 или 8 ответов из нулей и единиц`); return v; };
const choose = (n, k) => { let c = 1; for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1); return Math.round(c); };
/** The answer number j of the world number k on the unknown inputs: the first of them changes slowest. */
const guess = (k, j, unknown) => (k >> (unknown - 1 - j)) & 1;

export const worlds = {
  args: 3, color: beyond, fixed: true,
  make([y, k, g]) {
    bitsOf(y); bitsOf(g);
    if (y.length !== g.length) throw new Error(T`Ответов должно быть поровну`);
    if (!Number.isInteger(number(k)) || k < 0 || k > y.length) throw new Error(T`Нужно целое число от ${0} до ${y.length}`);
    const unknown = y.length - k, count = 2 ** unknown;
    return { y, k, g, unknown, count, hits: Array.from({ length: count }, (_, c) => Array.from({ length: unknown }, (__, j) => +(guess(c, j, unknown) === g[k + j])).reduce((a, b) => a + b, 0)) };
  },
  describe: ({ count, unknown, k, y, g }) => [T`подходят функций: ${count}`, ...(unknown ? [T`на неизвестных входах g угадает в среднем ${show(unknown / 2)} из ${unknown}`] : []), ...(k && g.slice(0, k).some((v, j) => v !== y[j]) ? [T`g ошибается на известных примерах`] : [])],
  draw(plane, { y, k, g, unknown, count, hits }) {
    const n = y.length, input = Math.log2(n), columns = Math.min(SHOWN, count), wide = input + 3 + columns * 0.62 + 0.6, { ctx } = plane;
    const low = plane.h < 300, tall = Math.min((plane.h - (low ? 14 : 64)) / (n + 2.4), 40), cell = Math.min((plane.w - (low ? 108 : 16)) / wide, low ? 2 * tall : tall); // on a phone the buttons stand at the right of the table
    const left = low ? 8 : (plane.w - cell * wide) / 2, top = Math.max(low ? 2 : 6, (plane.h - (low ? 0 : 56) - tall * (n + 2.4)) / 2) + tall * 1.4, small = Math.min(cell, tall);
    const spot = (x, row) => plane.at(left + cell * x, top + tall * row), font = (size) => `${Math.max(11, Math.min(18, size))}px "CMU Serif", "Cambria Math", Cambria, Georgia, serif`;
    const write = (text, x, row, color = colors.ink, size = low ? 0.86 * tall : 0.5 * tall) => { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; plane.write(text, left + cell * x, top + tall * row, color, font(size)); };
    const dot = (x, row, on, color, r = 0.24) => plane.dot(spot(x, row), Math.max(3, r * small * (low ? 1.5 : 1)), on ? color : colors.paper, color, low ? 1.4 : 1.8);
    const band = (from, to, color) => { if (to > from) plane.line([spot(0, from - 0.5), spot(wide, from - 0.5), spot(wide, to - 0.5), spot(0, to - 0.5)], { closed: true, fill: color, width: 0, alpha: 0.12 }); };
    band(0, k, seen()); band(k, n, beyond());
    write('x', input / 2, -0.95); write('y', input + 0.9, -0.95); write('g', input + 1.9, -0.95); write('f', input + 2.8 + (columns * 0.62) / 2, -0.95, beyond());
    for (let row = 0; row < n; row++) {
      for (let j = 0; j < input; j++) write(String((row >> (input - 1 - j)) & 1), j + 0.5, row);
      if (row < k) dot(input + 0.9, row, y[row], seen()); else write('?', input + 0.9, row, beyond());
      dot(input + 1.9, row, g[row], colors.ink);
      for (let c = 0; c < columns; c++) dot(input + 3 + 0.62 * c, row, row < k ? y[row] : guess(c, row - k, unknown), row < k ? seen() : beyond(), 0.19);
    }
    if (unknown) { for (let c = 0; c < columns; c++) write(String(hits[c]), input + 3 + 0.62 * c, n + 0.1, colors.ink, (low ? 0.8 : 0.42) * tall); write('=', input + 1.9, n + 0.1); }
    if (count > columns) write('…', wide - 0.35, n / 2, beyond());
  },
};
export const hitsPanel = {
  label: 'Совпадения', title: 'Сколько функций согласны с g на 0, 1, 2, … неизвестных входах', when: (items) => ofType(items, 'worlds').length > 0,
  draw(plane, { items }) {
    const [shape] = ofType(items, 'worlds');
    if (!shape) return { empty: T`Напиши worlds((0, 1, 1, 0), 2, (0, 1, 1, 1)), и здесь появится счёт совпадений.` };
    const { unknown } = shape, counts = Array.from({ length: unknown + 1 }, (_, j) => choose(unknown, j)), high = Math.max(...counts), scale = (1.25 * (unknown + 1)) / plane.w;
    plane.view = { x: unknown / 2, y: 0.46 * high, scale, tall: (plane.h * scale) / (1.4 * high) };
    plane.line([plane.at(0, plane.px([0, 0])[1]), plane.at(plane.w, plane.px([0, 0])[1])], { color: colors.axis, width: 1 });
    plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle';
    counts.forEach((c, j) => {
      plane.line([[j - 0.36, 0], [j - 0.36, c], [j + 0.36, c], [j + 0.36, 0]], { closed: true, fill: beyond(), width: 0, alpha: 0.55 });
      const [x, y] = plane.px([j, c]), [, floor] = plane.px([j, 0]);
      plane.write(String(c), x, y - 12); plane.write(String(j), x, floor + 14, colors.ink);
    });
    return { title: T`Угадано входов: в среднем ${show(unknown / 2)} из ${unknown}` };
  },
};
