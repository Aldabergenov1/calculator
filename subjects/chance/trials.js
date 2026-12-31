// Repeated experiments. Every random number is computed from the seed of the scene, the name of its source and the number of the experiment,
// so the order of computing means nothing: a new row does not change the old throws, and a slider moves the same throws instead of making new ones.
import { Hidden, isHidden } from '../../engine/values.js';

const stir = (h) => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return h ^ (h >>> 16); };
export const hash = (text) => { let h = 0x811c9dc5; for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 0x01000193); return stir(h); };
/** A number between 0 and 1, never the ends themselves. */
export const uniform = (seed, name, trial) => ((stir(stir(Math.imul(seed, 0x9e3779b1) ^ name) + Math.imul(trial, 0x9e3779b9)) >>> 0) + 0.5) / 2 ** 32;

/**
 * Hidden values are computed in a world: an experiment, where every source is thrown, or an outcome gone through by exact.js. A world has
 *   known    names of sources -> values that are already decided; exact.js fills it
 *   draw(s)  a value of the source s;  u(name, j)  a random number of its own for figures that throw many things at once
 *   copy(name, j)  the same experiment repeated inside itself, for samples; outer: the world it is a copy of
 *   list(value, name, n)  the values of n copies, only in an experiment. It is kept: mean(X), var(X) and another row with X ask for the same sample
 */
export function experiment(seed, trial, salt = 0, outer = null) {
  const lists = new Map(), saltOf = (name, j) => stir((salt ^ name) + Math.imul(j + 1, 0x5bd1e995));
  const world = {
    outer,
    u: (name, j) => uniform(seed, stir((name ^ salt) + Math.imul(j + 1, 0x9e3779b9)), trial),
    draw: (s) => lawIn(s, world).pick(uniform(seed, s.name ^ salt, trial)),
    copy: (name, j) => experiment(seed, trial, saltOf(name, j), world),
    list(value, name, n) {
      const kept = lists.get(name);
      if (kept?.value === value && kept.list.length === n) return kept.list;
      const list = Array.from({ length: n }, value.pure
        ? (_, j) => value.law.pick(uniform(seed, value.name ^ saltOf(name, j), trial)) // the same number as below without a world for every copy
        : (_, j) => inWorld(value, world.copy(name, j)));
      lists.set(name, { value, list }); // one list for a name: a moving slider brings new values under the same names
      return list;
    },
  };
  return world;
}
/** The law of a source in this world: its parameters may be random too. Copies of an experiment share the parameters. */
export const lawIn = (s, world) => s.law ?? s.lawOf(...s.of.length ? s.args.map((a) => inWorld(a, world.outer ?? world)) : s.args);
/** The usual value of anything in a world. */
export const inWorld = (value, world) => (isHidden(value) ? value.at(world) : value);

/** A random value that begins here. make(...args) gives its law, see laws.js; label tells sources from each other. */
export function source(make, args, label) {
  const it = new Hidden((world) => (world.known?.has(label) ? world.known.get(label) : world.draw(it)), args.filter(isHidden));
  const law = args.some(isHidden) ? null : make(...args);
  return Object.assign(it, { label, name: hash(label), args, lawOf: make, law, pure: Boolean(law) }); // pure: a throw of its law and nothing else
}
/** A value computed in an experiment by its own rule, throw_(world), whose law is known all the same. It hides what it is made of. */
export function known(law, label, throw_, of = []) {
  const it = new Hidden((world) => (world.known?.has(label) ? world.known.get(label) : throw_(world)), of);
  return Object.assign(it, { label, name: hash(label), args: [], law, inside: of });
}

const done = new WeakMap(); // value -> { seed, list }
/** Values in the experiments 1, 2, …, n. */
let worlds = { seed: null, list: [] }; // the experiments of the last seed: rows of one scene share their samples
const worldOf = (seed, trial) => { if (worlds.seed !== seed) worlds = { seed, list: [] }; return (worlds.list[trial] ??= experiment(seed, trial)); };
export function outcomes(value, seed, n) {
  if (!isHidden(value)) return Array(n).fill(value);
  let kept = done.get(value);
  if (kept?.seed !== seed) done.set(value, kept = { seed, list: [] });
  for (let k = kept.list.length; k < n; k++) kept.list.push(value.at(worldOf(seed, k + 1)));
  return kept.list.length === n ? kept.list : kept.list.slice(0, n);
}

/** Random numbers that one experiment needs: a sample of 500 takes 500 of them. */
export function sizeOf(...values) {
  const seen = new Set();
  let n = 0;
  (function look(list) { for (const v of list) if (isHidden(v) && !seen.has(v)) { seen.add(v); n += v.base?.n ?? (v.label ? 1 : 0); look([...v.of, ...v.inside ?? []]); } })(values);
  return Math.max(1, n);
}
let quick = false; // a hand is moving something, and an answer in time is worth more than its last digit
export const hasten = (on) => { quick = on; };
/** The exact value usually, the rough one while a hand is moving something. */
export const unless = (exact, rough) => (quick ? rough : exact);
/** Experiments for an answer that has no exact form, and experiments that a figure can afford: all of them together need no more numbers than this. */
export const roughOf = (values) => Math.max(200, Math.min(quick ? 2000 : 20000, 100 * Math.floor(1e4 / sizeOf(...values))));
export const affordable = (options, ...values) => Math.max(100, Math.min(manyOf(options), 100 * Math.floor(1e4 / sizeOf(...values))));

/** How many experiments are shown: s goes from 0 to 1, slowly at first, while each throw still matters. */
export const shownOf = ({ options, s }, ...values) => (s > 0 ? Math.max(1, Math.round(affordable(options, ...values) * s ** 3)) : 0);
export const manyOf = ({ many } = {}) => ([100, 1000, 10000].includes(many) ? many : 1000);
export const seedOf = ({ seed } = {}) => (Number.isInteger(seed) ? seed : 1);
