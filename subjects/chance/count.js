// Counting: paths to a peg of the triangle and birthdays in a calendar.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { exact, thrown } from './hist.js';
import { hash, manyOf, seedOf, uniform } from './trials.js';

export const whole = (from, to, ...all) => all.forEach((x) => { if (!Number.isInteger(number(x)) || x < from || x > to) throw new Error(T`Нужно целое число от ${from} до ${to}`); });
export function choose(n, k) { whole(0, 1000, n); if (!Number.isInteger(number(k))) return NaN; if (k < 0 || k > n) return 0; let c = 1; for (let j = 1; j <= Math.min(k, n - k); j++) c = (c * (n - j + 1)) / j; return c < 1e15 ? Math.round(c) : c; }

const FONT = '"CMU Serif", "Cambria Math", Cambria, Georgia, serif', peg = (row, right) => [right - row / 2, -row * 0.86];

/** The path number m from 0: places in the row of the triangle after every step. Paths that go left first come first. */
function pathOf(n, k, m) {
  const out = [0];
  for (let row = 0, right = 0; row < n; row++) {
    const left = choose(n - row - 1, k - right); // paths that go left from here
    if (m >= left) { m -= left; right++; }
    out.push(right);
  }
  return out;
}

export const paths = { // paths(n, k): the triangle of pegs, all ways to the peg number k of the row n
  args: 2, color: thrown,
  make([n, k]) { whole(0, 14, n, k); if (k > n) throw new Error(T`Шагов вправо не больше, чем всех шагов`); return { n, k, count: choose(n, k) }; },
  describe: ({ n, k, count }) => T`путей: ${count}, шагов ${n}, из них вправо ${k}`,
  draw(plane, { n, k, count }, { s }) {
    const rows = Math.max(4, n), on = (row, right) => row <= n && right <= k && n - row >= k - right; // is the peg on the way?
    for (let row = 0; row < rows; row++) for (let right = 0; right <= row; right++) for (const step of [0, 1]) {
      const live = on(row, right) && on(row + 1, right + step);
      plane.line([peg(row, right), peg(row + 1, right + step)], { color: live ? thrown() : colors.grid, width: live ? 2.5 : 1.5, alpha: live ? 0.45 : 1 });
    }
    if (n) plane.line(pathOf(n, k, Math.min(count - 1, Math.floor(s * count))).map((right, row) => peg(row, right)), { color: thrown(), width: 6 });
    const r = Math.min(19, 0.36 / plane.view.scale);
    plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle';
    for (let row = 0; row <= rows; row++) for (let right = 0; right <= row; right++) {
      const chosen = row === n && right === k, z = peg(row, right);
      plane.dot(z, r, chosen ? exact() : colors.paper, on(row, right) ? thrown() : colors.axis, 2);
      if (r < 7) continue;
      const text = String(choose(row, right)), [x, y] = plane.px(z);
      plane.ctx.font = `${Math.min(17, (2.6 * r) / Math.max(2, text.length))}px ${FONT}`; plane.ctx.fillStyle = chosen ? colors.paper : colors.ink; plane.ctx.fillText(text, x, y);
    }
  },
};

const PERSON = hash('birthday');
/** Days of n people in the experiment number trial, from 0. */
const birthdays = (n, year, seed, trial) => Array.from({ length: n }, (_, k) => Math.floor(year * uniform(seed, PERSON, trial * 1000 + k)));
export const sharedDay = (n, year) => { let none = 1; for (let k = 0; k < n; k++) none *= Math.max(0, year - k) / year; return 1 - none; };

export const days = { // days(23, 365): one group of 23 people on the calendar, and how often a day is shared in many groups
  args: 2,
  make([n, year]) { whole(1, 200, n); whole(1, 366, year); return { n, year }; },
  describe({ n, year }, item, scene, options) {
    const many = Math.min(1000, manyOf(options)), seed = seedOf(options);
    let shared = 0;
    for (let t = 1; t <= many; t++) shared += new Set(birthdays(n, year, seed, t)).size < n;
    return [T`хоть одно совпадение: точно ${show(sharedDay(n, year), 4)}`, T`в опытах ${show(shared / many, 3)}: ${shared} из ${many}`];
  },
  draw(plane, { n, year }, { options, s, item }) {
    const across = 25, down = Math.ceil(year / across), came = birthdays(n, year, seedOf(options), 1).slice(0, Math.round(n * s)), count = new Map();
    for (const d of came) count.set(d, (count.get(d) || 0) + 1);
    for (let d = 0; d < year; d++) {
      const x = d % across, y = down - 1 - Math.floor(d / across), people = count.get(d) || 0;
      plane.line([[x + 0.08, y + 0.08], [x + 0.92, y + 0.08], [x + 0.92, y + 0.92], [x + 0.08, y + 0.92]], { closed: true, color: colors.grid, width: 1, ...(people && { fill: people > 1 ? item.color : thrown() }) });
      if (people > 1) { plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle'; plane.ctx.font = `${0.8 / plane.view.scale}px ${FONT}`; plane.ctx.fillStyle = colors.paper; plane.ctx.fillText(String(people), ...plane.px([x + 0.5, y + 0.5])); }
    }
  },
};
