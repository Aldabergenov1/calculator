// A formula may ask for more work than a page can wait for: the area under a sum of a hundred thousand terms. Nobody can stop such a count from
// outside, so it looks at the clock itself.
import { T } from './i18n.js';

/** ms for a row or for one picture. A scene of a lesson needs a hundred times less, and a weak phone is ten times slower than a computer. */
export const PATIENCE = 3000;
let until = Infinity, ticks = 0;

/** Does the work and returns its result; a count inside it that takes longer than ms breaks off with an error. Inside another such work the outer limit stands. */
export function within(ms, work) {
  if (until !== Infinity) return work();
  until = performance.now() + ms;
  try { return work(); } finally { until = Infinity; }
}
/** To be called at every step of anything long: the clock is asked once in 256 calls. */
export function tick() {
  if (!(++ticks & 255) && performance.now() > until) throw new Error(T`Слишком долгий счёт. Возьми меньше слагаемых, примеров или короче отрезок`);
}
