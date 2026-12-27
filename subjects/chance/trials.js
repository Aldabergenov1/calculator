// Repeated experiments. Every random number is computed from the seed of the scene, the name of its source and the number of the experiment,
// so the order of computing means nothing: a new row does not change the old throws, and a slider moves the same throws instead of making new ones.
import { Hidden, isHidden } from '../../engine/values.js';

const stir = (h) => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return h ^ (h >>> 16); };
export const hash = (text) => { let h = 0x811c9dc5; for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 0x01000193); return stir(h); };
/** A number between 0 and 1, never the ends themselves. */
export const uniform = (seed, name, trial) => ((stir(stir(Math.imul(seed, 0x9e3779b1) ^ name) + Math.imul(trial, 0x9e3779b9)) >>> 0) + 0.5) / 2 ** 32;

/** A value whose law is known: { values, probs, pick(u) } with pick going from 0..1 to the values. label tells sources from each other. */
export function source(law, label) {
  const it = new Hidden((world) => world.draw(it));
  return Object.assign(it, { law, label, name: hash(label) });
}

/** An experiment as the world for hidden values. */
const experiment = (seed, trial) => ({ draw: (s) => s.law.pick(uniform(seed, s.name, trial)) });
/** The usual value of anything in a world. */
export const inWorld = (value, world) => (isHidden(value) ? value.at(world) : value);

const done = new WeakMap(); // value -> { seed, list }
/** Values in the experiments 1, 2, …, n. */
export function outcomes(value, seed, n) {
  if (!isHidden(value)) return Array(n).fill(value);
  let kept = done.get(value);
  if (kept?.seed !== seed) done.set(value, kept = { seed, list: [] });
  for (let k = kept.list.length; k < n; k++) kept.list.push(value.at(experiment(seed, k + 1)));
  return kept.list.length === n ? kept.list : kept.list.slice(0, n);
}

/** How many experiments are shown: s goes from 0 to 1, slowly at first, while each throw still matters. */
export const shownOf = ({ options, s }) => (s > 0 ? Math.max(1, Math.round(manyOf(options) * s ** 3)) : 0);
export const manyOf = ({ many } = {}) => ([100, 1000, 10000].includes(many) ? many : 1000);
export const seedOf = ({ seed } = {}) => (Number.isInteger(seed) ? seed : 1);
