// Levers with unknown means: ways to choose among them, what is known about each one, the average win and the average loss. And one level that drifts
// while it is measured, with the weights of old wins in its estimate.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { niceStep } from '../../engine/plane.js';
import { colors } from '../../engine/theme.js';
import { isNumber, isVector, number, show } from '../../engine/values.js';
import { blue, brief, centered, orange } from './grid.js';
import { pullButtons } from './pull.js';
import { hurried } from './toil.js';
import { dice, fit } from './trip.js';
import { timesOf, whole } from './world.js';

const RUNS = 200, FEW = 25, LONG = 1000; // runs under a curve, the same while a hand moves, pulls
const bell = (u) => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());

/** Which lever next. Q: averages, N: pulls, t: number of this pull. They answer with an index; a lever that was never pulled goes first in the second one. */
const RULES = {
  play: { pick: (u, Q, N, t, e) => (u() < e ? Math.floor(u() * Q.length) : top(u, Q)), check: (e) => { if (!(number(e) >= 0 && e <= 1)) throw new Error(T`ε стоит между 0 и 1`); return e; } },
  hope: { pick: (u, Q, N, t, c) => top(u, Q.map((q, i) => (N[i] ? q + c * Math.sqrt(Math.log(t) / N[i]) : Infinity))), check: (c) => { if (!(number(c) >= 0)) throw new Error(T`Запас не может быть отрицательным`); return c; } },
  // Thompson: means are drawn from N(S/(N + 1), 1/(N + 1)), the posterior of the prior N(0, 1) and noise 1
  believe: { pick: (u, Q, N) => top(u, Q.map((q, i) => (q * N[i]) / (N[i] + 1) + bell(u) / Math.sqrt(N[i] + 1))), check: () => 0 },
};
function top(u, list) { let best = -Infinity, k = 0, same = 0; list.forEach((x, i) => { if (x > best) { best = x; k = i; same = 1; } else if (x === best && u() * ++same < 1) k = i; }); return k; }

/** One run: every pull as [lever, win]. */
function pulls(means, kind, way, n, seed) {
  const u = dice(seed), Q = means.map(() => 0), N = means.map(() => 0), log = [];
  for (let t = 1; t <= n; t++) { const a = RULES[kind].pick(u, Q, N, t, way), x = means[a] + bell(u); N[a]++; Q[a] += (x - Q[a]) / N[a]; log.push([a, x]); }
  return { Q, N, log };
}
function run(kind, means, way, n, seed = 1) {
  if (!isVector(means) || means.length < 2 || means.length > 10 || !means.every(isNumber)) throw new Error(T`Нужны средние рычагов, от двух до десяти: (1, 0.5, 0)`);
  const rule = RULES[kind].check(way), one = pulls(means, kind, rule, whole(n, 0, LONG), whole(seed, 1, 100000));
  return result(means, kind, rule, one);
}
function result(means, kind, way, one) {
  const best = Math.max(...means), lost = one.N.reduce((s, k, i) => s + k * (best - means[i]), 0), pulled = () => T`нажатий по рычагам: ${one.N.join(', ')}`;
  return Object.assign([...one.Q], { run: { means, kind, way, n: one.log.length, lost, ...one }, about: () => (means.secret ? [pulled()] : [pulled(), T`недобрано ${show(lost, 3)}`]) });
}
/** Means nobody sees: normal numbers around 0. */
function secret(n, seed) { const u = dice(1000 + whole(seed, 1, 100000)); return Object.assign(Array.from({ length: whole(n, 2, 10) }, () => bell(u)), { secret: true, about: () => [T`средние спрятаны, их покажет arms(R, 1)`] }); }
/** Pulls chosen by the reader. The win number j of a lever is the same whenever it comes, so a pull added at the end changes nothing before it. */
function mine(means, list) {
  if (!isVector(means) || means.length < 2 || means.length > 10 || !means.every(isNumber)) throw new Error(T`Нужны средние рычагов, от двух до десяти: (1, 0.5, 0)`);
  const own = means.map((_, i) => dice(77 + i)), Q = means.map(() => 0), N = means.map(() => 0), log = [];
  for (const i of [list].flat()) { const a = whole(i, 1, means.length) - 1, x = means[a] + bell(own[a]); N[a]++; Q[a] += (x - Q[a]) / N[a]; log.push([a, x]); }
  return result(means, 'mine', 0, { Q, N, log });
}
export const runOf = (R) => { if (!R?.run) throw new Error(T`Нужна игра: R = play((1, 0.5, 0), 0.1, 100)`); return R.run; };

const kept = new Map();
/** Mean win of every pull over many runs of the same rule, smoothed by blocks: [the middle of a block, the mean win in it, the pulls in it]. */
function average({ means, kind, way, n }) {
  const key = JSON.stringify([means, kind, way, n, hurried()]), runs = hurried() ? FEW : RUNS;
  if (!kept.has(key)) {
    if (kept.size > 30) kept.clear();
    const sum = new Float64Array(n), block = Math.max(1, Math.round(n / 80)), line = [];
    for (let r = 1; r <= runs; r++) pulls(means, kind, way, n, r).log.forEach(([a], t) => { sum[t] += means[a]; }); // the mean of the lever and not the win: the same average with less noise
    for (let t = 0; t < n; t += block) { const part = sum.slice(t, t + block); line.push([t + part.length / 2, part.reduce((a, b) => a + b) / part.length / runs, part.length]); }
    kept.set(key, line);
  }
  return kept.get(key);
}

/** Wins around a level that walks: each pull moves it by v times a normal number. */
function drift(n, v, seed = 1) {
  if (!(number(v) >= 0)) throw new Error(T`Сдвиг не может быть отрицательным`);
  const u = dice(whole(seed, 1, 100000)), level = []; let m = 0;
  const wins = Array.from({ length: whole(n, 1, LONG) }, () => { m += v * bell(u); level.push(m); return m + bell(u); });
  return Object.assign(wins, { level, about: () => [T`выигрышей ${n}`] });
}
/** Estimates after every win; a = 0: the average of all, otherwise a constant step. */
const estimates = (X, a) => { let q = 0; return X.map((x, k) => (q += (x - q) * (a || 1 / (k + 1)))); };
/** Mean square of the distance from the estimate to the level itself, over all wins but the first tenth. */
const miss = (X, a) => { if (!X.level) throw new Error(T`Нужен плывущий уровень: X = drift(300, 0.1)`); const from = Math.floor(X.length / 10), d = estimates(X, a).slice(from).map((q, k) => (q - X.level[k + from]) ** 2); return d.reduce((s, x) => s + x, 0) / d.length; };
const listOf = (X) => { if (!isVector(X) || !X.every(isNumber)) throw new Error(T`Нужны числа подряд: X = drift(100, 0.1) или (4, 8, 6)`); return X; };
const rate = (a) => { if (!(number(a) >= 0 && a <= 1)) throw new Error(T`Шаг стоит между 0 и 1; ноль значит обычное среднее`); return a; };

export const ARMS = {
  play: { args: [3, 4], f: (q, e, n, k) => run('play', q, e, n, k) },
  hope: { args: [3, 4], f: (q, c, n, k) => run('hope', q, c, n, k) },
  believe: { args: [2, 3], f: (q, n, k) => run('believe', q, 0, n, k) },
  mine: { args: 2, f: mine },
  secret: { args: 2, f: secret },
  lost: { args: 1, f: (R) => runOf(R).lost },
  pulled: { args: 2, f: (R, i) => { const { N } = runOf(R); return N[whole(i, 1, N.length) - 1]; } },
  drift: { args: [2, 3], f: drift },
  miss: { args: 2, f: (X, a) => miss(X, rate(a)) },
  estimate: { args: 2, f: (X, a) => estimates(listOf(X), rate(a)).at(-1) },
};

/** The zero line and a scale at the left edge: across the picture there are levers, not numbers. */
export function leverAxes(plane) {
  const [x0, x1, y0, y1] = plane.bounds, by = niceStep(plane.scaleY, 70);
  plane.line([[x0, 0], [x1, 0]], { color: colors.axis, width: 1 });
  plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
  for (let k = Math.ceil(y0 / by); k * by <= y1; k++) { const [, y] = plane.px([0, k * by]); if (y > 10 && y < plane.h - 10) plane.write(show(k * by, 3), 8, y); }
}
const leverBar = (plane, i, q) => plane.line([[i + 0.67, 0], [i + 1.33, 0], [i + 1.33, q], [i + 0.67, q]], { width: 0, closed: true, fill: blue(), alpha: 0.3 });
/** The estimate q of the lever number i, with the margin above it. */
function leverLines(plane, i, q, spare) {
  const x = i + 1, blueLine = (points, width) => plane.line(points, { color: blue(), width });
  blueLine([[x - 0.33, q], [x + 0.33, q]], 3);
  if (spare) { blueLine([[x, q], [x, q + spare]], 1.8); blueLine([[x - 0.14, q + spare], [x + 0.14, q + spare]], 1.8); }
}

export const ARM_SHAPES = {
  margins: { // averages Q after N pulls each, with the margin c·√(ln t/N) above them; the star is over the lever that is pulled next
    args: 3, fixed: true, color: blue,
    make([Q, N, c]) {
      if (!isVector(Q) || !isVector(N) || Q.length !== N.length || !Q.every(isNumber) || !N.every((n) => Number.isInteger(n) && n > 0)) throw new Error(T`Нужны средние и числа нажатий: margins((0.5, 0.6), (10, 40), 1)`);
      const way = RULES.hope.check(c), t = N.reduce((a, b) => a + b, 0), spare = N.map((n) => way * Math.sqrt(Math.log(t) / n)), score = Q.map((q, i) => q + spare[i]);
      return { Q, N, spare, score };
    },
    describe: ({ score }) => [T`оценки с запасом ${show(score, 4)}`],
    draw(plane, { Q, N, spare, score }) {
      const best = Math.max(...score);
      Q.forEach((q, i) => {
        leverBar(plane, i, q); leverLines(plane, i, q, spare[i]);
        const [a, b] = plane.px([i + 1, score[i]]), [, floor] = plane.px([0, Math.min(0, q)]);
        centered(plane, `${score[i] > best - 1e-9 ? '★ ' : ''}${brief(score[i])}`, a, b - 16, score[i] > best - 1e-9 ? blue() : colors.label, 17);
        centered(plane, String(i + 1), a, floor + 16, colors.ink, 17);
        centered(plane, timesOf(N[i]), a, floor + 35, colors.label, 14);
      });
    },
  },
  arms: { // what is known after the pulls: the average in blue, wins in orange; with the second argument 1 the true means too. A second run is only compared in the panels
    args: [1, 2], fixed: true, color: blue,
    make([R, open = 0]) { return { R: runOf(R), open: number(open) }; },
    describe: ({ R: { Q } }) => [T`оценки ${show(Q, 3)}`],
    draw(plane, { R: { means, kind, way, log }, open }, { s, nth }) {
      if (nth) return;
      const seen = log.slice(0, Math.round(s * log.length)), Q = means.map(() => 0), N = means.map(() => 0), u = dice(5);
      for (const [a, x] of seen) { N[a]++; Q[a] += (x - Q[a]) / N[a]; }
      Q.forEach((q, i) => leverBar(plane, i, q));
      for (const [a, x] of seen) { const [px, py] = plane.px([a + 1 + 0.5 * (u() - 0.5), x]); plane.ctx.globalAlpha = Math.max(0.25, Math.min(1, 5 / Math.sqrt(seen.length))) * plane.fade; plane.ctx.fillStyle = orange(); plane.ctx.beginPath(); plane.ctx.arc(px, py, seen.length > 40 ? 3 : 4.5, 0, 2 * Math.PI); plane.ctx.fill(); plane.ctx.globalAlpha = 1; }
      means.forEach((m, i) => {
        const x = i + 1, spare = kind === 'hope' ? (N[i] ? way * Math.sqrt(Math.log(Math.max(1, seen.length)) / N[i]) : 0) : 0;
        leverLines(plane, i, Q[i], spare);
        if (open) plane.line([[x - 0.42, m], [x + 0.42, m]], { color: colors.ink, width: 2, dash: [5, 4] });
        const [a] = plane.px([x, 0]); centered(plane, String(i + 1), a, 15, colors.ink, 17); centered(plane, timesOf(N[i]), a, 34, colors.label, 14);
      });
      if (seen.length && s < 1) { const [a, x] = seen.at(-1); plane.dot([a + 1, x], 6.5, orange()); }
      if (kind === 'mine') pullButtons(plane, means.length, log);
    },
  },
  follow: { // an estimate that runs after the wins
    args: 2, fixed: true, color: blue,
    make([X, a]) { return { X: listOf(X), a: rate(a), level: X.level, line: estimates(X, a) }; },
    describe: ({ line }) => [T`последняя оценка ${show(line.at(-1), 4)}`],
    draw(plane, { X, level, line }, { nth }) {
      if (level && !nth) plane.line(level.map((y, k) => [k + 1, y]), { color: colors.ink, width: 1.6, dash: [5, 4] });
      if (!nth) X.forEach((y, k) => plane.dot([k + 1, y], X.length > 40 ? 2.6 : 4.5, orange(), null));
      plane.line([[0, 0], ...line.map((y, k) => [k + 1, y])], { color: blue(), width: nth ? 2.2 : 3, dash: nth ? [8, 6] : [] });
    },
  },
};

/** Runs in which a rule chooses: only they can be repeated two hundred times. */
const chosenBy = (items) => ofType(items, 'arms').map((it) => it.R).filter((R) => R.n > 1 && R.kind !== 'mine');

export const winsPanel = {
  label: 'Кривая', title: 'Средний выигрыш за нажатие, среднее по 200 играм', when: (items) => chosenBy(items).length > 0,
  draw(plane, { items }) {
    const runs = chosenBy(items);
    if (!runs.length) return { empty: T`Напиши arms(play((1, 0.5, 0), 0.1, 200)), и здесь появится средний выигрыш.` };
    const n = Math.max(...runs.map((R) => R.n)), low = Math.min(0, ...runs.flatMap((R) => R.means)), high = Math.max(...runs.flatMap((R) => R.means));
    fit(plane, -0.02 * n, 1.02 * n, low, high);
    plane.axes();
    for (const m of new Set(runs.map((R) => Math.max(...R.means)))) plane.line([[0, m], [n, m]], { color: colors.ink, width: 1.4, dash: [5, 4] });
    runs.forEach((R, k) => plane.line(average(R), { color: orange(), width: 2.6, dash: k ? [9, 6] : [] }));
    return { title: runs.length > 1 ? T`Сплошная: первая игра, пунктир: вторая. Среднее по 200 играм` : T`К концу ${brief(average(runs[0]).at(-1)[1])} за нажатие, среднее по 200 играм` };
  },
};
export const lossPanel = {
  label: 'Потери', title: 'Сколько в среднем недобрано против лучшего рычага к каждому нажатию', when: (items) => chosenBy(items).length > 0,
  draw(plane, { items }) {
    const runs = chosenBy(items);
    if (!runs.length) return { empty: T`Напиши arms(play((1, 0.5, 0), 0.1, 200)), и здесь появятся потери.` };
    const lines = runs.map((R) => { const best = Math.max(...R.means); let sum = 0, t = 0; return [[0, 0], ...average(R).map(([, win, many]) => [t += many, sum += many * (best - win)])]; }), n = Math.max(...runs.map((R) => R.n));
    fit(plane, -0.02 * n, 1.02 * n, 0, Math.max(1, ...lines.map((l) => l.at(-1)[1])));
    plane.axes();
    lines.forEach((l, k) => plane.line(l, { color: orange(), width: 2.6, dash: k ? [9, 6] : [] }));
    return { title: T`Потеряно к концу: ${lines.map((l) => brief(l.at(-1)[1])).join(T` и `)}, среднее по 200 играм` };
  },
};

export const weightsPanel = {
  label: 'Веса', title: 'С каким весом каждый прошлый выигрыш входит в последнюю оценку', when: (items) => ofType(items, 'follow').length > 0,
  draw(plane, { items }) {
    const [shape] = ofType(items, 'follow');
    if (!shape) return { empty: T`Напиши follow(drift(100, 0.1), 0.2), и здесь появятся веса.` };
    const { X, a } = shape, n = X.length, weights = X.map((_, k) => (a ? a * (1 - a) ** (n - 1 - k) : 1 / n)), wide = 0.4;
    fit(plane, 0, n + 1, 0, Math.max(...weights));
    plane.axes({ grid: false });
    weights.forEach((w, k) => { if (w > 1e-6) plane.line([[k + 1 - wide, 0], [k + 1 + wide, 0], [k + 1 + wide, w], [k + 1 - wide, w]], { width: 0, closed: true, fill: orange(), alpha: 0.85 }); });
    const last = weights.slice(-10).reduce((s, w) => s + w, 0);
    return { title: T`На последние десять выигрышей приходится ${show(100 * last, 3)}% веса` };
  },
};
