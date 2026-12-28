// Random numbers of a channel: the same place of the message always gets the same number, so a slider of noise only adds errors to those that are there.
import { hash, uniform } from '../chance/trials.js';

const kept = new Map();
/** count numbers from 0 to 1 for this seed and purpose. */
export function randoms(seed, what, count) {
  const key = `${seed}/${what}`; let all = kept.get(key);
  if (!all || all.length < count) {
    if (kept.size > 12) kept.clear();
    const name = hash(what), old = all?.length ?? 0, next = new Float64Array(count);
    if (all) next.set(all); for (let k = old; k < count; k++) next[k] = uniform(seed, name, k + 1);
    kept.set(key, all = next);
  }
  return all;
}
/** count normal numbers with the deviation 1. */
export function normals(seed, what, count) { const u = randoms(seed, what, 2 * count); return Array.from({ length: count }, (_, k) => Math.sqrt(-2 * Math.log(u[2 * k])) * Math.cos(2 * Math.PI * u[2 * k + 1])); }
/** What was computed last for a key: a turn of a slider that changes nothing here costs nothing. */
export function memo(make, most = 20) { const all = new Map(); return (...args) => { const key = args.join('/'); if (!all.has(key)) { if (all.size >= most) all.clear(); all.set(key, make(...args)); } return all.get(key); }; }
