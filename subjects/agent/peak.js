// Why the largest of noisy estimates is too large: levers whose true means are all zero, and a check of the winner on fresh trials.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { show } from '../../engine/values.js';
import { blue, brief, centered, orange } from './grid.js';
import { dice, fit } from './trip.js';
import { whole } from './world.js';

const TIMES = 1000;
const bell = (u) => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
/** m levers, n trials of each in the first half and as many in the second one; noise 1. A mean of n trials is one normal number of variance 1/n. */
function trial(m, n, seed) {
  const u = dice(seed), first = Array.from({ length: m }, () => bell(u) / Math.sqrt(n)), second = first.map(() => bell(u) / Math.sqrt(n)), at = first.indexOf(Math.max(...first));
  return { first, second, at, top: first[at], check: second[at] };
}
const asked = (m, n, k = 1) => trial(whole(m, 1, 40), whole(n, 1, 1000), whole(k, 1, 100000));
const kept = new Map();
const many = (m, n) => { const key = `${m}/${n}`; if (!kept.has(key)) { if (kept.size > 40) kept.clear(); kept.set(key, Array.from({ length: TIMES }, (_, k) => { const { top, check } = trial(m, n, k + 1); return [top, check]; })); } return kept.get(key); };

export const PEAK = {
  highest: { args: [2, 3], f: (m, n, k) => asked(m, n, k).top },
  honest: { args: [2, 3], f: (m, n, k) => asked(m, n, k).check },
};
export const PEAK_SHAPES = {
  peak: { // estimates of the first half as bars, the winner is marked; its mean on the second half is an orange dot
    args: [2, 3], fixed: true, color: blue,
    make([m, n, k]) { return { m, n, ...asked(m, n, k) }; },
    describe: ({ top, check }) => [T`наибольшая оценка ${show(top, 3)}, на второй половине проб тот же рычаг ${show(check, 3)}`],
    draw(plane, { first, second, at }) {
      first.forEach((q, i) => {
        const x = i + 1, won = i === at;
        plane.line([[x - 0.36, 0], [x + 0.36, 0], [x + 0.36, q], [x - 0.36, q]], { width: 0, closed: true, fill: blue(), alpha: won ? 0.75 : 0.28 });
        plane.line([[x - 0.36, q], [x + 0.36, q]], { color: blue(), width: won ? 3.4 : 2 });
        plane.dot([x, second[i]], won ? 6.5 : 3, orange(), won ? colors.paper : null);
        if (won) { const [a, b] = plane.px([x, q]); centered(plane, brief(q), a, b - 14, blue(), 16); }
      });
    },
  },
};
export const peakPanel = {
  label: 'Максимум', title: 'Тысяча повторений: наибольшая оценка и проверка того же рычага на второй половине проб', when: (items) => ofType(items, 'peak').length > 0,
  draw(plane, { items }) {
    const [shape] = ofType(items, 'peak');
    if (!shape) return { empty: T`Напиши peak(8, 5), и здесь появится тысяча таких опытов.` };
    const all = many(shape.m, shape.n), edge = Math.max(...all.flat().map(Math.abs)), bins = 40, count = (j) => { const c = new Array(bins).fill(0); for (const z of all) c[Math.min(bins - 1, Math.floor(((z[j] + edge) / (2 * edge)) * bins))]++; return c; }, [a, b] = [count(0), count(1)], mean = (j) => all.reduce((s, z) => s + z[j], 0) / TIMES;
    fit(plane, -edge, edge, 0, Math.max(...a, ...b));
    plane.axes({ grid: false });
    const at = (i) => -edge + (2 * edge * i) / bins, box = (c, i) => [[at(i), 0], [at(i + 1), 0], [at(i + 1), c[i]], [at(i), c[i]]];
    b.forEach((_, i) => { if (b[i]) plane.line(box(b, i), { width: 0, closed: true, fill: orange(), alpha: 0.35 }); });
    a.forEach((_, i) => { if (a[i]) plane.line(box(a, i), { width: 0, closed: true, fill: blue(), alpha: 0.55 }); });
    [[mean(0), blue()], [mean(1), orange()]].forEach(([m, color]) => plane.line([[m, 0], [m, 1.05 * Math.max(...a, ...b)]], { color, width: 2.4, dash: [6, 5] }));
    return { title: T`В среднем максимум ${brief(mean(0))}, проверка ${brief(mean(1))}. На самом деле ноль` };
  },
};
