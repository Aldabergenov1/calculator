// The distribution of a value: columns grow with the experiments, short lines show where they must come. The panel under it shows the same
// experiments one after another, with the same x.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isHidden, isNumber, show } from '../../engine/values.js';
import { lawOf, meanOf } from './exact.js';
import { outcomes, seedOf, manyOf, shownOf } from './trials.js';

/** Blue is what has come out in the experiments, orange is the exact answer. Rows never get these two colors. */
export const thrown = () => colors.series[1];
export const exact = () => colors.series[0];

/** The first n experiments of a figure that satisfy its conditions: [{ x, trial, marked }]. */
function trialsOf({ value, given, event }, options, n) {
  const seed = seedOf(options), xs = outcomes(value, seed, n), conditions = given.map((g) => outcomes(g, seed, n)), marks = event && outcomes(event, seed, n);
  return xs.map((x, k) => ({ x, trial: k + 1, marked: Boolean(marks?.[k]) })).filter((_, k) => conditions.every((c) => c[k]));
}
const widthOf = (xs) => { let gap = 1; for (let k = 1; k < xs.length; k++) gap = Math.min(gap, xs[k] - xs[k - 1]); return 0.8 * gap; };

export const hist = { // hist(X), hist(X, A) with an event marked, hist(X | A) under a condition
  args: [1, 2], given: true, color: thrown,
  make([value, event], _, given) {
    if (!isHidden(value)) throw new Error(T`Нужна случайная величина, например X = die(6)`);
    return { value, event, given, law: lawOf(value, given) };
  },
  draw(plane, shape, { options, s }) {
    const trials = trialsOf(shape, options, shownOf({ options, s })), columns = new Map();
    for (const { x, marked } of trials) { const key = +x.toPrecision(12), c = columns.get(key) || { all: 0, marked: 0 }; c.all++; c.marked += marked; columns.set(key, c); }
    const xs = shape.law?.map((v) => v.x) ?? [...columns.keys()].sort((a, b) => a - b), half = widthOf(xs) / 2;
    const box = (x, from, to, alpha) => plane.line([[x - half, from], [x - half, to], [x + half, to], [x + half, from]], { closed: true, fill: thrown(), width: 0, alpha });
    for (const [x, { all, marked }] of columns) { const n = trials.length; box(x, 0, marked / n, 0.85); box(x, marked / n, all / n, shape.event ? 0.3 : 0.55); }
    if (options.exact) for (const { x, p } of shape.law || []) plane.line([[x - half, p], [x + half, p]], { color: exact(), width: 4 });
  },
};

export const orderPanel = {
  label: 'По порядку', title: 'Опыты сверху вниз и среднее после каждого из них',
  when: (items) => ofType(items, 'hist').length > 0,
  draw(plane, { items, options, main, s }) {
    const [shape] = ofType(items, 'hist');
    if (!shape) return { empty: T`Напиши hist(X), и здесь появятся опыты по порядку.` };
    const many = manyOf(options), trials = trialsOf(shape, options, shownOf({ options, s })), pad = 16;
    plane.view = { x: main.view.x, y: 0, scale: main.view.scale };
    const height = (trial) => plane.at(0, pad + (plane.h - 2 * pad - 12) * Math.log(trial) / Math.log(many))[1]; // each next ten times takes the same room
    const left = plane.at(0, 0)[0], right = plane.at(plane.w, 0)[0];
    for (let t = 1; t <= many; t *= 10) { const y = height(t); plane.line([[left, y], [right, y]], { color: colors.grid, width: 1 }); }
    if (options.exact && shape.law) { const m = meanOf(shape.law); plane.line([[m, height(1)], [m, height(many)]], { color: exact(), width: 3 }); }
    const few = trials.length > 1500 ? trials.filter((_, k) => k < 600 || k % 8 === 0) : trials;
    plane.fade = 0.45;
    for (const { x, trial } of few) plane.dot([x, height(trial)], 2.4, thrown(), null);
    plane.fade = 1;
    let sum = 0;
    const road = trials.map(({ x, trial }, k) => [(sum += x) / (k + 1), height(trial)]);
    plane.line(road, { color: thrown(), width: 3 });
    if (road.length) plane.dot(road.at(-1), 5, thrown());
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    for (let t = 1; t <= many; t *= 10) plane.write(String(t), 6, plane.px([0, height(t)])[1] - (t === many ? 9 : -9));
    return { title: trials.length ? T`Среднее после ${trials.length} опытов: ${show(sum / trials.length, 4)}` : T`Опытов ещё не было` };
  },
};

/** A line for a row with a random value: what the first experiments have given. */
export function firstThrows(value, options) {
  const said = outcomes(value, seedOf(options), 9).map((x) => (isNumber(x) ? show(x, 3) : show(x, 2)));
  return T`опыты: ${said.join(', ')}, …`;
}
