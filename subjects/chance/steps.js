// Figures for discrete values: a plank on a support, a board with pegs, shuffled hats.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { lawOf } from './exact.js';
import { exact, needRandom, thrown } from './hist.js';
import { binomialLaw } from './laws.js';
import { experiment, hash, outcomes, seedOf, shownOf, uniform } from './trials.js';

const FONT = '"CMU Serif", "Cambria Math", Cambria, Georgia, serif';

export const balance = { // balance(X, c): the columns stand on a plank with a support at c
  args: 2, color: exact,
  make([value, c]) {
    const law = lawOf(needRandom(value));
    if (!law) throw new Error(T`Точный закон этой величины не посчитать`);
    const cells = law.points ?? Array.from({ length: 60 }, (_, k) => { const [a, b] = law.range, h = (b - a) / 60, x = a + (k + 0.5) * h; return { x, p: law.cdf(x + h / 2) - law.cdf(x - h / 2), y: law.pdf(x), h }; });
    return { c: number(c), law, cells, handles: [{ arg: 1, at: [c, 0], value: (z) => z[0] }] };
  },
  describe: ({ c, law: { mean } }) => { const d = mean - c; return Math.abs(d) < 1e-6 ? T`равновесие` : d > 0 ? T`перевешивает правая сторона, среднее дальше на ${show(d, 4)}` : T`перевешивает левая сторона, среднее ближе на ${show(-d, 4)}`; },
  draw(plane, { c, law, cells }) {
    const d = law.mean - c, tilt = Math.abs(d) < 1e-6 ? 0 : Math.sign(d) * Math.min(0.32, 0.05 + (0.25 * Math.abs(d)) / (law.sd || 1)), [px, py] = plane.px([c, 0]);
    const turn = ([x, y]) => { const [a, b] = plane.px([x, y]), u = a - px, v = b - py; return plane.at(px + u * Math.cos(tilt) - v * Math.sin(tilt), py + u * Math.sin(tilt) + v * Math.cos(tilt)); };
    const gap = cells.reduce((s, { x }, k) => (k ? Math.min(s, x - cells[k - 1].x) : s), 1);
    for (const { x, p, y = p, h = 0.8 * gap } of cells) plane.line([[x - h / 2, 0], [x - h / 2, y], [x + h / 2, y], [x + h / 2, 0]].map(turn), { closed: true, fill: exact(), width: 0, alpha: 0.5 });
    const ends = law.points ? [cells[0].x - gap, cells.at(-1).x + gap] : law.range;
    plane.line(ends.map((x) => turn([x, 0])), { width: 4 });
    plane.line([[px, py + 2], [px - 14, py + 26], [px + 14, py + 26]].map(([a, b]) => plane.at(a, b)), { closed: true, fill: colors.ink, width: 0 });
  },
};

export const board = { // board(K) for K = binomial(n, p): pegs over the columns of hist(K), a ball goes right n times out of K
  args: 1, color: thrown,
  make([value]) { if (needRandom(value).lawOf !== binomialLaw || value.args[0] > 40) throw new Error(T`Доска строится для K = binomial(n, p), где n не больше 40`); return { value, n: value.args[0] }; },
  draw(plane, { value, n }, { options, s }) {
    const seed = seedOf(options), count = shownOf({ options, s }), top = 58, low = 0.52 * plane.h, rise = (low - top) / Math.max(1, n), at = (row, right) => plane.at(plane.px([right + (n - row) / 2, 0])[0], top + row * rise);
    const r = Math.min(4, 0.3 / plane.view.scale);
    for (let row = 0; row < n; row++) for (let right = 0; right <= row; right++) plane.dot(at(row, right), r, colors.axis, null);
    const ends = outcomes(value, seed, count);
    for (let t = Math.max(1, count - 9); t <= count; t++) { // the last balls; which steps go right does not depend on anything but the number of the experiment
      const k = ends[t - 1], order = Array.from({ length: n }, (_, j) => [uniform(seed, hash(`step ${j}`), t), j]).sort((a, b) => a[0] - b[0]).slice(0, k).map(([, j]) => j), rights = new Set(order), road = [at(0, 0)];
      for (let j = 0, right = 0; j < n; j++) { right += rights.has(j); road.push(at(j + 1, right)); }
      plane.line(road, { color: thrown(), width: t === count ? 4 : 1.5, alpha: t === count ? 1 : 0.35 });
      if (t === count) plane.dot(road.at(-1), 6, thrown());
    }
  },
};

/** Whose hat each guest gets: a random order of 0, 1, …, n - 1. */
export function shuffled(n, u) { const out = Array.from({ length: n }, (_, k) => k); for (let k = n - 1; k > 0; k--) { const j = Math.floor(u(k) * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; } return out; }

export const hats = { // hats(M) for M = matches(n): the last experiment, own hats are marked
  args: 1,
  make([value]) { if (!needRandom(value).shuffle || value.guests > 30) throw new Error(T`Шляпы рисуются для M = matches(n), где n не больше 30`); return { value, n: value.guests }; },
  describe: ({ n }) => T`гостей ${n}, своя шляпа отмечена цветом строки`,
  draw(plane, { value, n }, { options, s, item }) {
    const seed = seedOf(options), trial = Math.max(1, shownOf({ options, s })), world = experiment(seed, trial), order = value.shuffle((k) => world.u(value.name, k)), step = (plane.w - 40) / n, x = (k) => 20 + (k + 0.5) * step, [up, down] = [0.14 * plane.h, 0.4 * plane.h], r = Math.min(13, 0.36 * step);
    order.forEach((hat, k) => plane.line([plane.at(x(k), up + r), plane.at(x(hat), down - r)], { color: hat === k ? item.color : colors.axis, width: hat === k ? 4 : 1.5 }));
    for (let k = 0; k < n; k++) for (const [y, own] of [[up, order[k] === k], [down, order[k] === k]]) {
      plane.dot(plane.at(x(k), y), r, own ? item.color : colors.paper, own ? item.color : colors.label, 1.5);
      if (r > 7) { plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle'; plane.ctx.font = `${1.15 * r}px ${FONT}`; plane.ctx.fillStyle = own ? colors.paper : colors.ink; plane.ctx.fillText(String(k + 1), x(k), y); }
    }
  },
};
