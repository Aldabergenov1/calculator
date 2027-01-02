// How much work a row may take. Learning is counted in steps of the agent, so the answer does not depend on how fast the computer is.
import { T } from '../../engine/i18n.js';

const ONE = 1e9; // one training: about a second
const hand = { quick: false }; let left = Infinity;
/** A hand moves a slider of a heavy scene: averages take fewer runs until it stops, see hasten in engine/workbench.js. */
export const hasten = (on) => { hand.quick = on; };
export const hurried = () => hand.quick;
/** Counts units of work, about a nanosecond each. */
export function spend(units) { left -= units; if (left < 0) throw new Error(T`Слишком долгий счёт: уменьши число эпизодов или повторов`); }
/** Runs f with its own limit: [its answer, the units it took]. */
export function limited(f, most = ONE) { const before = left; left = most; try { const answer = f(); return [answer, most - left]; } finally { left = before; } }
/** Repeats run(seed) for seeds 1, 2, … and returns how many there were: `usual` of them, fewer if one is long or a hand is on the slider. */
export function repeat(usual, few, run) {
  const [, units] = limited(() => run(1), 5 * ONE), many = Math.max(3, Math.min(hand.quick ? few : usual, Math.floor(ONE / Math.max(1, units))));
  for (let s = 2; s <= many; s++) limited(() => run(s), 5 * ONE);
  return many;
}
