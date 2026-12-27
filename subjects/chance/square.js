// Events as areas: the table of two dice, where all cells are equal, and the unit square cut by a condition.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { everyOutcome } from './exact.js';
import { sourcesOf } from './terms.js';
import { exact, thrown } from './hist.js';
import { hash, outcomes, seedOf, shownOf, uniform } from './trials.js';

const box = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const [ACROSS, UP] = [hash('across'), hash('up')];
/** A place inside a cell or in the unit square for the experiment number k; it depends on nothing else. */
const spot = (seed, k) => [uniform(seed, ACROSS, k), uniform(seed, UP, k)];

export const cells = { // cells(X + Y) writes the value in every cell, cells(X + Y = 7) fills the event, cells(X + Y, A) does both; cells(X + Y, A | B) keeps only B
  args: [1, 2], given: true, color: exact,
  make(values, _, given) {
    const sources = sourcesOf([...values, ...given]) ?? [], [a, b] = sources;
    if (sources.length !== 2 || sources.some(({ law }) => !law?.values || law.values.length > 12 || law.probs.some((p) => p !== law.probs[0]))) throw new Error(T`Таблица строится для двух бросков кости`);
    const table = [];
    everyOutcome([a, b, values[0], values[1] ?? 0, ...given], (_, [x, y, first, second, ...conditions]) => table.push({ x, y, first, second, live: conditions.every((c) => c === 1) }));
    const event = values.length === 2 || table.every(({ first }) => first === 0 || first === 1);
    for (const c of table) { c.inside = event && Boolean(values.length === 2 ? c.second : c.first); c.text = values.length === 2 || !event ? c.first : null; }
    if (!table.some((c) => c.live)) throw new Error(T`Условие никогда не выполняется`);
    return { a, b, table, event, given, left: table.filter((c) => c.live).length, count: table.filter((c) => c.inside && c.live).length };
  },
  describe: ({ event, given, count, left }) => (!event ? [] : given.length ? T`закрашено клеток: ${count} из ${left} оставшихся` : T`закрашено клеток: ${count} из ${left}`),
  draw(plane, { a, b, table, given }, { options, s }) {
    for (const { x, y, inside, live } of table) if (live) plane.line(box(x - 0.5, x + 0.5, y - 0.5, y + 0.5), { closed: true, color: colors.axis, width: 1, ...(inside && { fill: exact() + '55' }) });
    const n = shownOf({ options, s }), seed = seedOf(options), xs = outcomes(a, seed, n), ys = outcomes(b, seed, n), conditions = given.map((g) => outcomes(g, seed, n));
    const cell = 1 / plane.view.scale, r = Math.max(1, Math.min(2.2, 0.045 * cell)); // on a phone the numbers must stay readable
    plane.fade = n > 2000 || cell < 35 ? 0.4 : 0.7;
    for (let k = 0; k < Math.min(n, 3000); k++) if (conditions.every((c) => c[k])) { const [u, v] = spot(seed, k + 1); plane.dot([xs[k] + 0.86 * (u - 0.5), ys[k] + 0.86 * (v - 0.5)], r, thrown(), null); }
    plane.fade = 1;
    if (cell < 20) return;
    plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle';
    for (const { x, y, text, live } of table) if (live && text !== null) plane.write(show(text, 3), ...plane.px([x, y]), colors.ink, '18px "CMU Serif", "Cambria Math", Cambria, Georgia, serif');
  },
};

export const mosaic = { // mosaic(P(B), P(A if B), P(A if not B)): the width of the left part and the heights that A takes in both
  args: 3, color: exact,
  make(args) {
    args.forEach((p) => { if (number(p) < 0 || p > 1) throw new Error(T`Вероятность лежит от 0 до 1`); });
    const [b, a, other] = args, unit = (x) => Math.max(0, Math.min(1, x));
    return {
      b, a, other, total: b * a + (1 - b) * other,
      handles: [{ arg: 0, at: [b, 1], value: (z) => unit(z[0]) }, { arg: 1, at: [b / 2, a], value: (z) => unit(z[1]) }, { arg: 2, at: [(1 + b) / 2, other], value: (z) => unit(z[1]) }],
    };
  },
  describe: ({ b, a, total }) => [T`закрашено всего ${show(total, 4)}`, ...(total > 0 ? [T`левая часть закрашенного: ${show((b * a) / total, 4)}`] : [])],
  draw(plane, { b, a, other }, { options, s }) {
    for (const part of [box(0, b, 0, a), box(b, 1, 0, other)]) plane.line(part, { closed: true, fill: exact(), width: 0, alpha: 0.35 });
    const n = Math.min(shownOf({ options, s }), 3000), seed = seedOf(options);
    for (let k = 1; k <= n; k++) { const at = spot(seed, k), inside = at[1] < (at[0] < b ? a : other); plane.fade = inside ? 0.9 : 0.3; plane.dot(at, 2.2, thrown(), null); }
    plane.fade = 1;
    plane.line(box(0, 1, 0, 1), { closed: true, width: 2 });
    plane.line([[b, 0], [b, 1]], { width: 2 });
    for (const [x0, x1, h] of [[0, b, a], [b, 1, other]]) plane.line([[x0, h], [x1, h]], { color: exact(), width: 3 });
  },
};

