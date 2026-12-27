// Exact answers: all outcomes of the sources are gone through, each with its probability.
import { T } from '../../engine/i18n.js';
import { isHidden, isNumber } from '../../engine/values.js';
import { inWorld, outcomes } from './trials.js';

const MOST = 3e5; // outcomes; more would be felt while a slider moves
const ROUGH = 20000; // experiments when the outcomes are too many

/** All sources on which the values depend, in the order they are met. */
export function sourcesOf(values) {
  const found = new Map(), seen = new Set();
  (function look(list) {
    for (const v of list) {
      if (!isHidden(v) || seen.has(v)) continue;
      seen.add(v);
      if (v.law) found.set(v.label, v); else look(v.of);
    }
  })(values);
  return [...found.values()];
}

/** Calls visit(probability, usual values) for every outcome; false if there are too many of them. */
export function everyOutcome(values, visit) {
  const sources = sourcesOf(values);
  if (sources.reduce((n, s) => n * s.law.values.length, 1) > MOST) return false;
  const now = new Map(), world = { draw: (s) => now.get(s.label) };
  (function go(k, p) {
    if (k === sources.length) { visit(p, values.map((v) => inWorld(v, world))); return; }
    const { label, law } = sources[k];
    law.values.forEach((x, j) => { if (law.probs[j] > 0) { now.set(label, x); go(k + 1, p * law.probs[j]); } });
  })(0, 1);
  return true;
}

const isTrue = (x) => { if (x !== 0 && x !== 1) throw new Error(T`Вероятность бывает у события, например P(X > 2)`); return x === 1; };

const known = new WeakMap(); // list of events -> answer; the row asks once for its value and once more for the line under it
/** Probability that all events happen if all conditions do: { value, exact }. */
export function probability(events, given = []) {
  if (known.has(events)) return known.get(events);
  let both = 0, condition = 0;
  const visit = (p, all) => { const xs = all.map(isTrue); if (xs.slice(events.length).every(Boolean)) { condition += p; if (xs.slice(0, events.length).every(Boolean)) both += p; } };
  const exact = everyOutcome([...events, ...given], visit);
  if (!exact) { const lists = [...events, ...given].map((v) => outcomes(v, 1, ROUGH)); for (let k = 0; k < ROUGH; k++) visit(1, lists.map((l) => l[k])); }
  if (condition <= 0) throw new Error(T`Условие никогда не выполняется`);
  const answer = { value: both / condition, exact };
  known.set(events, answer);
  return answer;
}

/** Values of a number and their probabilities, in increasing order: [{ x, p }]; null if there are too many outcomes. */
export function lawOf(value, given = []) {
  const sum = new Map();
  let condition = 0;
  const all = everyOutcome([value, ...given], (p, [x, ...conditions]) => {
    if (!isNumber(x)) throw new Error(T`Здесь нужно число`);
    if (!conditions.map(isTrue).every(Boolean)) return;
    const key = +x.toPrecision(12); // sums of fractions may differ in the last digit
    condition += p; sum.set(key, (sum.get(key) || 0) + p);
  });
  if (!all) return null;
  if (condition <= 0) throw new Error(T`Условие никогда не выполняется`);
  return [...sum].map(([x, p]) => ({ x, p: p / condition })).sort((a, b) => a.x - b.x);
}
export const meanOf = (law) => law.reduce((s, { x, p }) => s + x * p, 0);

/** "5/36" if the number is a fraction with a denominator that dice give, "0.3" for a short decimal. */
export function fraction(v) {
  if (Math.abs(v - +v.toFixed(3)) < 1e-12) return String(+v.toFixed(3));
  for (let q = 2; q <= 1296; q++) { const p = Math.round(v * q); if (p && Math.abs(v * q - p) < 1e-9) return `${p}/${q}`; }
  return null;
}
