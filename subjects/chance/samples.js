// Samples: D = sample(X, 20) is a list of twenty independent copies of X inside one experiment, so mean(D) is a random value again. Data typed by
// hand, D = (3, 5, 4), go into the same functions and give plain numbers.
import { T } from '../../engine/i18n.js';
import { Hidden, isHidden, isNumber, isVector, number } from '../../engine/values.js';
import { lawOf } from './exact.js';
import * as L from './laws.js';
import { hash, inWorld, known } from './trials.js';

const whole = (from, to, x) => { if (!Number.isInteger(number(x)) || x < from || x > to) throw new Error(T`Нужно целое число от ${from} до ${to}`); return x; };
export const average = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
export const variance = (xs) => { const m = average(xs); return xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1); };
const middle = (xs) => { const s = [...xs].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const listOf = (x, least = 1) => { const list = isNumber(x) ? [x] : x; if (!isVector(list) || list.length < least) throw new Error(T`Нужна выборка: sample(X, 20) или числа (3, 5, 4)`); return list; };
export const dataOf = (x) => { if (isHidden(x)) throw new Error(T`Здесь нужны сами числа, например (3, 5, 4)`); return listOf(x); };

/** A list as a hidden value. many: exact.js leaves it to experiments; base: what it is made of. */
const many = (at, of, base) => Object.assign(new Hidden(at, of), { many: true, base });
const SAMPLE = {
  args: 2, source: true,
  f([value, n], label) {
    whole(1, 2000, n);
    if (!isHidden(value)) throw new Error(T`Нужна случайная величина, например X = die(6)`);
    const name = hash(label);
    return many((world) => world.list?.(value, name, n) ?? Array.from({ length: n }, (_, j) => inWorld(value, world.copy(name, j))), [value], { value, n, label });
  },
};
const RESAMPLE = { // as many numbers as in the data, each taken at random from all of them
  args: 1, source: true,
  f([data], label) { const xs = dataOf(data), name = hash(label); return many((world) => xs.map((_, j) => xs[Math.floor(xs.length * world.u(name, j))]), [], { data: xs, n: xs.length, label }); },
};

/** mean(D) and the like: f of the list; law(base) is the exact law of it, if it is known. */
const summary = (f, least, law = () => null) => ({
  args: 1, whole: true,
  f([list]) {
    if (!isHidden(list)) return f(listOf(list, least));
    const read = (world) => f(listOf(inWorld(list, world), least));
    let exact = null;
    if (list.many) try { exact = law(list.base); } catch { /* the law of the sum is not known, the experiments remain */ }
    return exact ? known(exact, `${list.base.label}/${f.name}`, read, [list]) : new Hidden(read, [list]);
  },
});
const lawFor = (value) => { const law = lawOf(value); return law?.points ? L.discrete(law.points.map(({ x }) => x), law.points.map(({ p }) => p)) : law; };
const meanLaw = ({ value, data, n }) => { const law = value ? lawFor(value) : L.discrete([...new Set(data)].sort((a, b) => a - b), [...new Set(data)].sort((a, b) => a - b).map((x) => data.filter((y) => y === x).length / n)); return law && L.scaled(L.sumLaw(law, n), 1 / n); };
const varianceLaw = ({ value, n }) => { const law = value && lawFor(value); return law?.family === 'normal' && n > 1 ? L.gammaLaw((n - 1) / 2, (n - 1) / (2 * law.s ** 2)) : null; };

// ---------- tests ----------

/** How far the counts of a sample are from the law of X: the sum of (count - expected)² / expected. */
const MISFIT = {
  args: 2, whole: true,
  f([list, x]) {
    const law = isHidden(x) ? lawFor(x) : null;
    if (!law?.values) throw new Error(T`Сравнивать надо с величиной, у которой отдельные значения, например die(6)`);
    const f = (xs) => law.values.reduce((s, v, k) => { const wait = xs.length * law.probs[k]; return s + (xs.filter((y) => y === v).length - wait) ** 2 / wait; }, 0);
    return isHidden(list) ? new Hidden((world) => f(listOf(inWorld(list, world))), [list]) : f(listOf(list));
  },
};
/** Counts of all sums of k numbers out of the list. */
function sums(xs, k) {
  const rows = Array.from({ length: k + 1 }, () => new Map());
  rows[0].set(0, 1);
  for (const x of xs) for (let j = k; j > 0; j--) for (const [s, c] of rows[j - 1]) { const key = +(s + x).toPrecision(12); rows[j].set(key, (rows[j].get(key) || 0) + c); }
  return [...rows[k]].sort((a, b) => a[0] - b[0]);
}
/** Labels of two groups are dealt anew: the difference of the means after that. */
const RELABEL = {
  args: 2, source: true,
  f([a, b], label) {
    const xs = dataOf(a), ys = dataOf(b), all = [...xs, ...ys], total = all.reduce((s, x) => s + x, 0), name = hash(label);
    if (all.length > 60) throw new Error(T`Нужно не больше 60 чисел в двух группах`);
    const table = sums(all, xs.length), count = table.reduce((s, [, c]) => s + c, 0), diff = (s) => +(s / xs.length - (total - s) / ys.length).toPrecision(10);
    const it = known(L.discrete(table.map(([s]) => diff(s)), table.map(([, c]) => c / count)), label, (world) => diff(chosen(all.length, xs.length, (j) => world.u(name, j)).reduce((s, k) => s + all[k], 0)));
    return Object.assign(it, { groups: { xs, ys } });
  },
};
/** Numbers of the k things chosen at random out of n; u(j) are random numbers. */
export function chosen(n, k, u) { const order = Array.from({ length: n }, (_, j) => j); for (let j = 0; j < k; j++) { const i = j + Math.floor(u(j) * (n - j)); [order[j], order[i]] = [order[i], order[j]]; } return order.slice(0, k); }

export const SAMPLES = {
  sample: SAMPLE, resample: RESAMPLE, relabel: RELABEL, misfit: MISFIT,
  mean: summary(average, 1, meanLaw), var: summary(variance, 2, varianceLaw), median: summary(middle, 1),
};
