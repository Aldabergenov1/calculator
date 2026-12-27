// Numbers of a law: E, Var, sd, Cov, corr, each with its exact value and its value in the experiments.
import { T } from '../../engine/i18n.js';
import { isHidden, show } from '../../engine/values.js';
import { fraction, joint, mean, probability, variance } from './exact.js';
import { affordable, outcomes, roughOf, seedOf } from './trials.js';

const average = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const spread = (xs, ys = xs) => { const [p, q] = [average(xs), average(ys)]; return average(xs.map((x, k) => (x - p) * (ys[k] - q))); };

const covariance = ({ value, exact }) => ({ value: value[4], exact });

/** name -> { count of arguments, exact(args, given) -> { value, exact }, tried(...lists of outcomes) }. */
const RULES = {
  E: { args: 1, exact: ([x], given) => mean(x, given), tried: average },
  Var: { args: 1, exact: ([x], given) => (isHidden(x) ? variance(x, given) : { value: 0, exact: true }), tried: (xs) => spread(xs) },
  sd: { args: 1, exact: ([x], given) => { const v = RULES.Var.exact([x], given); return { value: Math.sqrt(v.value), exact: v.exact }; }, tried: (xs) => Math.sqrt(spread(xs)) },
  Cov: { args: 2, exact: ([x, y], given) => (isHidden(x) && isHidden(y) ? covariance(joint(x, y, given)) : { value: 0, exact: true }), tried: spread },
  corr: { args: 2, exact([x, y], given) { if (x === y && isHidden(x)) return { value: 1, exact: true }; if (!isHidden(x) || !isHidden(y)) throw new Error(T`У постоянного числа нет корреляции`); const { value: [, , a, b, c], exact } = joint(x, y, given); return { value: c / Math.sqrt(a * b), exact }; }, tried: (xs, ys) => spread(xs, ys) / Math.sqrt(spread(xs) * spread(ys)) },
};
const asked = new WeakMap(); // list of arguments -> answer, for the line under the row
const ask = (name, args, given) => { if (!asked.has(args)) asked.set(args, RULES[name].exact(args, given)); return asked.get(args); };

export const NUMBERS = Object.fromEntries(Object.entries(RULES).map(([name, { args }]) => [name, { args, whole: true, given: true, f: (list, given) => { const { value } = ask(name, list, given); return Math.abs(value) < 1e-12 ? 0 : value; } }]));
export const P = { args: [1, 9], whole: true, given: true, f: (events, given) => probability(events, given).value };

const say = (value, exact, tidy, n) => (!exact ? T`точно посчитать не умею, ${n} опытов дают ${show(value, 3)}` : tidy?.includes('/') ? T`точно ${tidy} ≈ ${show(value)}` : T`точно ${tidy ?? show(value)}`);

/** Two lines under a row that is a call of P, E and so on: the exact answer and the experiments. null for other rows. */
export function told({ name, args, given }, options) {
  if (name !== 'P' && !RULES[name]) return null;
  const n = affordable(options, ...args, ...given), rough = roughOf([...args, ...given]), seed = seedOf(options), all = (list) => list.map((v) => outcomes(v, seed, n)), counts = all(given), kept = [];
  for (let k = 0; k < n; k++) if (counts.every((c) => c[k] === 1)) kept.push(k);
  if (name === 'P') {
    const { value, exact } = probability(args, given), happened = all(args), yes = kept.filter((k) => happened.every((h) => h[k] === 1)).length;
    return [say(value, exact, fraction(value), rough), kept.length ? T`в опытах ${show(yes / kept.length, 3)}: ${yes} из ${kept.length}` : T`в опытах условие ни разу не выполнилось`];
  }
  const { value, exact } = ask(name, args, given), rounded = Math.abs(value) < 1e-9 ? 0 : value;
  return [say(rounded, exact, Number.isInteger(+rounded.toFixed(9)) ? String(Math.round(rounded)).replace('-', '−') : null, rough), kept.length ? T`в опытах ${show(RULES[name].tried(...all(args).map((xs) => kept.map((k) => xs[k]))), 4)}` : T`в опытах условие ни разу не выполнилось`];
}
