// The perceptron learning algorithm: weights start from zero, the first example answered wrong is added with its sign, and so on.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isHidden, number, show } from '../../engine/values.js';
import { beyond, current, degree, examplesOf, featuresOf, remember, scoreAt, seen, weights } from './sample.js';
import { drawSide, isWrong, ringWrong } from './lines.js';

const MOST = 3000; // corrections; two classes that no line divides never let the algorithm stop

/** { path: weights after 0, 1, … corrections, used: examples they were made by, done }. */
export const train = remember((D, most = MOST, q = 1) => {
  const examples = examplesOf(D), features = examples.map(([x, y]) => featuresOf(x, y, q)), path = [features[0].map(() => 0)], used = [];
  while (path.length <= most) {
    const w = path.at(-1), k = examples.findIndex((e) => isWrong(w, e));
    if (k < 0) return { path, used, done: true };
    path.push(w.map((v, j) => v + examples[k][2] * features[k][j])); used.push(k);
  }
  return { path, used, done: !examples.some((e) => isWrong(path.at(-1), e)) };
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
      const examples = examplesOf(D); let best = null, least = Infinity;
      for (const w of train(D, whole(n), degree(q)).path) { const errors = examples.filter((e) => isWrong(w, e)).length; if (errors < least) [best, least] = [w, errors]; }
      return best;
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
