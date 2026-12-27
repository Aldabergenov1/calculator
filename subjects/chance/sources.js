// Where random values come from: die(6), normal(0, 1), sum(X, 10). An argument of a source may be random itself: then its law changes from one
// experiment to another, as in K = binomial(10, p) with p = beta(8, 4).
import { T } from '../../engine/i18n.js';
import { isHidden, isMatrix, number } from '../../engine/values.js';
import { lawOf } from './exact.js';
import { whole } from './count.js';
import * as L from './laws.js';
import { hash, known, source } from './trials.js';
import { needRandom } from './hist.js';
import { shuffled } from './steps.js';

const share = (p) => { if (number(p) < 0 || p > 1) throw new Error(T`Вероятность лежит от 0 до 1`); };
const above = (...all) => all.forEach((x) => { if (!(number(x) > 0)) throw new Error(T`Это число должно быть больше нуля`); });
/** check(...args) throws a message, make(...args) gives the law; both get usual numbers. */
const checked = (check, make) => { const law = (...args) => { check(...args); return make(...args); }; return Object.assign(law, { plain: make }); };
const rule = (args, check, make) => ({ args, source: true, f: (list, label) => { if (!list.some(isHidden)) check(...list); return source(list.some(isHidden) ? checked(check, make) : make, list, label); } });

function given(table) { // values([1, 5; 0.9, 0.1]): values above, probabilities below
  if (!isMatrix(table) || table.m.length !== 2) throw new Error(T`Нужны две строки: значения и вероятности, например values([1, 5; 0.9, 0.1])`);
  const [xs, ps] = table.m, order = xs.map((_, k) => k).sort((a, b) => xs[a] - xs[b]);
  if (ps.some((p) => p < 0) || Math.abs(ps.reduce((a, b) => a + b, 0) - 1) > 1e-6) throw new Error(T`Вероятности должны быть не меньше нуля и давать в сумме 1`);
  if (new Set(xs).size < xs.length) throw new Error(T`Значения не должны повторяться`);
  return L.discrete(order.map((k) => xs[k]), order.map((k) => ps[k]));
}
/** How many purchases it takes to collect all n equally likely stickers. */
function collectLaw(n) {
  let row = Array(n + 1).fill(0), before = 0;
  row[0] = 1;
  const values = [], probs = [];
  for (let t = 1; before < 1 - 1e-12 && t < 5000; t++) { row = row.map((p, k) => (p * k) / n + (k ? (row[k - 1] * (n - k + 1)) / n : 0)); if (row[n] > before) { values.push(t); probs.push(row[n] - before); } before = row[n]; }
  return L.discrete(values, probs);
}
/** The law of a value as laws.js has it. */
export function plainLaw(value) {
  const law = lawOf(needRandom(value));
  if (!law) throw new Error(T`Точный закон этой величины не посчитать`);
  return law.points ? L.discrete(law.points.map(({ x }) => x), law.points.map(({ p }) => p)) : law;
}

export const SOURCES = {
  die: rule(1, (n) => whole(1, 1000, n), L.evenLaw),
  coin: rule(1, share, L.coinLaw),
  binomial: rule(2, (n, p) => { whole(0, 100000, n); share(p); }, L.binomialLaw),
  geometric: rule(1, (p) => { share(p); if (p < 0.002) throw new Error(T`Слишком маленькая вероятность`); }, L.geometricLaw),
  poisson: rule(1, (m) => { above(m); if (m > 1e4) throw new Error(T`Слишком большое среднее`); }, L.poissonLaw),
  uniform: rule(2, (a, b) => { if (!(number(a) < number(b))) throw new Error(T`Левый конец должен быть меньше правого`); }, L.uniformLaw),
  normal: rule(2, (m, s) => { number(m); above(s); }, L.normalLaw),
  exponential: rule(1, (r) => above(r), (r) => L.gammaLaw(1, r)),
  beta: rule(2, (a, b) => above(a, b), L.betaLaw),
  student: rule(1, (n) => above(n), L.studentLaw),
  cauchy: rule(2, (m, s) => { number(m); above(s); }, L.cauchyLaw),
  chi2: rule(1, (k) => above(k), (k) => L.gammaLaw(k / 2, 0.5)),
  collect: rule(1, (n) => whole(1, 60, n), collectLaw),
  values: { args: 1, source: true, f: ([table], label) => source(() => given(table), [], label) },
  matches: { args: 1, source: true, f([n], label) { whole(1, 60, n); const shuffle = (u) => shuffled(n, u); return Object.assign(known(L.matchesLaw(n), label, (world) => shuffle((k) => world.u(hash(label), k)).filter((x, k) => x === k).length), { shuffle, guests: n }); } },
  sum: { args: 2, source: true, f([value, n], label) { whole(1, 1000, n); const law = L.sumLaw(plainLaw(value), n); return source(() => law, [], label); } },
};
