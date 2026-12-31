// The perceptron learning algorithm: weights start from zero, the first example answered wrong is added with its sign, and so on.
import { T } from '../../engine/i18n.js';
import { tick } from '../../engine/patience.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isHidden, number, show } from '../../engine/values.js';
import { beyond, current, degree, examplesOf, featuresOf, remember, scoreAt, seen, weights } from './sample.js';
import { drawSide, ringWrong } from './lines.js';

const MOST = 3000; // corrections; two classes that no line divides never let the algorithm stop

/** Features of all examples times their answers, one after another: an example is answered wrong where the sum with the weights is not above zero. */
const lined = remember((D, q) => { const rows = examplesOf(D).map(([x, y, answer]) => featuresOf(x, y, q).map((v) => answer * v)); return { signed: Float64Array.from(rows.flat()), n: rows.length, d: rows[0].length }; });
const scoreOf = (signed, at, d, w) => { let s = 0; for (let j = 0; j < d; j++) s += w[j] * signed[at + j]; return s; };
function firstWrong(signed, n, d, w) { for (let i = 0; i < n; i++) if (scoreOf(signed, i * d, d, w) <= 0) return i; return -1; }
/** The place of the best weights of a path; the counting of errors stops where there are already more of them than there have been. */
const bestOf = remember((D, most, q) => {
  const { path } = train(D, most, q), { signed, n, d } = lined(D, q); let best = path[0], least = n + 1;
  for (const w of path) { tick(); let errors = 0; for (let i = 0; i < n && errors < least; i++) if (scoreOf(signed, i * d, d, w) <= 0) errors++; if (errors < least) [best, least] = [w, errors]; }
  return best;
});
/** { path: weights after 0, 1, … corrections, used: examples they were made by, done }. */
export const train = remember((D, most = MOST, q = 1) => {
  const { signed, n, d } = lined(D, q), path = [Array(d).fill(0)], used = [];
  while (path.length <= most) {
    tick();
    const w = path[path.length - 1], k = firstWrong(signed, n, d, w);
    if (k < 0) return { path, used, done: true };
    const next = Array(d); for (let j = 0; j < d; j++) next[j] = w[j] + signed[k * d + j];
    path.push(next); used.push(k);
  }
  return { path, used, done: firstWrong(signed, n, d, path.at(-1)) < 0 };
});
const whole = (n) => { if (!Number.isInteger(number(n)) || n < 0 || n > MOST) throw new Error(T`Нужно целое число от ${0} до ${MOST}`); return n; };
/** The numbers of the proof: every correction adds at least ρ to w·f, and |w|² grows by at most R². */
export function proof(D, f) {
  const scores = examplesOf(D).map(([x, y, answer]) => answer * scoreAt(weights(f), x, y)), rho = Math.min(...scores), radius = Math.max(...D.m.map(([x, y]) => Math.hypot(1, x, y))), size = Math.hypot(...f);
  if (!(rho > 0)) throw new Error(T`Прямая f сама ошибается на этой выборке`);
  return { rho, radius, size, most: ((radius * size) / rho) ** 2 };
}

export const PERCEPTRON = {
  perceptron: { args: [2, 3], f: (D, n, q = 1) => train(D, whole(n), degree(q)).path.at(-1) },
  pocket: { // the best weights met on the way
    args: [2, 3],
    f(D, n, q = 1) {
      return bestOf(D, whole(n), degree(q));
    },
  },
  corrections: { args: 1, f(D) { const { path, done } = train(D); if (!done) throw new Error(T`За ${MOST} исправлений не закончил: прямой без ошибок нет или зазор очень узкий`); return path.length - 1; } },
  most: { args: 2, f: (D, f) => proof(D, f).most },
};

const lessonOf = (shape, options) => { const D = current(shape.D, options); return D && { D, ...train(D) }; };
export const PERCEPTRON_SHAPES = {
  learning: {
    args: 1, color: seen,
    make([D]) { if (!isHidden(D)) examplesOf(D); return { D }; },
    describe(shape, item, scene, options) {
      const run = lessonOf(shape, options);
      return run ? [run.done ? T`исправлений ${run.path.length - 1}, веса ${show(run.path.at(-1), 4)}` : T`за ${MOST} исправлений не закончил`] : [];
    },
    under(plane, shape, now) {
      const run = lessonOf(shape, now.options);
      if (!run) return;
      const k = Math.round(now.s * (run.path.length - 1));
      if (k) drawSide(plane, run.path[k - 1], { tint: 0, width: 1.6, dash: [6, 6], alpha: 0.7 }); // the line before this correction
      drawSide(plane, run.path[k]);
    },
    over(plane, shape, now) {
      const run = lessonOf(shape, now.options);
      if (!run) return;
      const k = Math.round(now.s * (run.path.length - 1));
      ringWrong(plane, run.path[k], now);
      if (k) plane.dot(run.D.m[run.used[k - 1]], 17, 'transparent', seen(), 2.6); // the example that has just been added
    },
  },
  race: { // lives in the panel: the straight line from below catches up with the root from above
    args: 2, aside: true, color: beyond,
    make([D, f]) { if (isHidden(f)) throw new Error(T`Мир задают числами: f = (1, −2, 1)`); weights(f); if (!isHidden(D)) proof(D, f); return { aside: true, D, f }; },
    describe({ D, f }, item, scene, options) { const at = current(D, options); try { const { most } = proof(at, f); return [T`исправлений не больше ${show(most, 4)}`]; } catch (e) { return [e.message]; } },
  },
};

export const racePanel = {
  label: 'Почему останавливается', title: 'По горизонтали исправления, по вертикали w·f: прямая снизу, корень сверху', when: (items) => ofType(items, 'race').length > 0,
  draw(plane, { items, options, s }) {
    const [shape] = ofType(items, 'race'), D = shape && current(shape.D, options);
    let bound = null;
    try { bound = D && proof(D, shape.f); } catch { /* said under the row */ }
    if (!bound) return { empty: T`Напиши race(D, f), где f разделяет точки, и здесь появятся две границы.` };
    const { path } = train(D), { rho, radius, size, most } = bound, wide = 1.12 * most, high = 1.12 * rho * wide, scale = (1.16 * wide) / plane.w;
    plane.view = { x: 0.46 * wide, y: 0.45 * high, scale, tall: (plane.h * scale) / (1.14 * high) };
    plane.axes();
    const root = Array.from({ length: 121 }, (_, k) => { const t = (wide * (k / 120) ** 2); return [t, radius * size * Math.sqrt(t)]; });
    plane.line([[0, 0], [wide, rho * wide]], { color: beyond(), width: 2.6 });
    plane.line(root, { color: colors.ink, width: 2.6 });
    plane.line([[most, 0], [most, rho * most]], { color: colors.label, width: 1.4, dash: [4, 5] });
    const k = Math.round(s * (path.length - 1));
    path.slice(0, k + 1).forEach((w, t) => plane.dot([t, w.reduce((sum, x, i) => sum + x * shape.f[i], 0)], t === k ? 5.5 : 3.5, seen()));
    return { runs: T`Учить`, title: T`Синие точки зажаты между прямой и корнем. Они сходятся на ${show(most, 3)}` };
  },
};
