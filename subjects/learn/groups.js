// Three and more classes: a score for every class, softmax makes shares of the scores. W has a row of weights (w₀, w₁, w₂) for every class.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { ofType } from '../../engine/figures.js';
import { isHidden, isMatrix, matrix, pair, show } from '../../engine/values.js';
import { current, isGroups, mistake, remember } from './sample.js';
import { drawAreas, tintOf } from './regions.js';
import { dot, solve } from './solve.js';

export const groupsOf = (D) => { if (!isGroups(D)) throw new Error(T`Нужны точки с номерами классов: data(kind(1, a), kind(2, b), kind(3, c))`); return D.m; };
/** Scores of all classes at a point: of a matrix of weights or of a model with a rule of its own. */
const judge = (W) => (W?.scores ? W.scores : (x, y) => scoresAt(rowsOf(W), x, y));
const rowsOf = (W) => { if (!isMatrix(W) || W.m[0].length !== 3 || W.m.length < 2) throw new Error(T`Нужна строка из трёх весов для каждого класса`); return W.m; };
export const shares = (scores) => { const top = Math.max(...scores), e = scores.map((s) => Math.exp(s - top)), sum = e.reduce((a, b) => a + b, 0); return e.map((v) => v / sum); };
const scoresAt = (W, x, y) => W.map(([a, b, c]) => a + b * x + c * y);
export const largest = (v) => v.reduce((best, x, k) => (x > v[best] ? k : best), 0) + 1;

/** The lowest point of the mean cross-entropy with a slight penalty, by Newton's method: without the penalty the weights of divided classes would grow for ever. */
function train(points, ridge = 2e-3) {
  const count = Math.max(...points.map((p) => p[2])), size = 3 * count, n = points.length, rows = points.map(([x, y]) => [1, x, y]); let w = Array(size).fill(0);
  const table = (v) => Array.from({ length: count }, (_, k) => v.slice(3 * k, 3 * k + 3));
  const cost = (v) => { const W = table(v); return points.reduce((s, [x, y, c]) => s - Math.log(shares(scoresAt(W, x, y))[c - 1] + 1e-300), 0) / n + (ridge * dot(v, v)) / 2; };
  let now = cost(w);
  for (let t = 0; t < 60; t++) {
    const W = table(w), g = w.map((v) => ridge * v), H = Array.from({ length: size }, (_, a) => Array.from({ length: size }, (__, b) => (a === b ? ridge : 0)));
    points.forEach(([x, y, c], i) => {
      const q = shares(scoresAt(W, x, y)), r = rows[i];
      for (let k = 0; k < count; k++) for (let a = 0; a < 3; a++) {
        g[3 * k + a] += ((q[k] - (k + 1 === c)) * r[a]) / n;
        for (let l = 0; l < count; l++) for (let b = 0; b < 3; b++) H[3 * k + a][3 * l + b] += (q[k] * ((k === l) - q[l]) * r[a] * r[b]) / n;
      }
    });
    if (Math.hypot(...g) < 1e-9) break;
    const step = solve(H, g); let part = 1, next, then;
    do { next = w.map((v, a) => v - part * step[a]); then = cost(next); part /= 2; } while (then > now + 1e-14 && part > 1e-6);
    w = next; now = then;
  }
  return table(w);
}
export const GROUPS = {
  softmax: { args: 1, f: (z) => shares(z) },
  multi: { args: 1, f: remember((D) => matrix(train(groupsOf(D)))) },
  sharesat: { args: 2, f: (W, p) => shares(judge(W)(...pair(p))) },
  misses: { args: 2, f: (W, D) => groupsOf(D).filter(([x, y, c]) => largest(judge(W)(x, y)) !== c).length },
};
export const areas = {
  args: [1, 2], fixed: true,
  make([W, p]) { if (!isHidden(W) && !W?.scores) rowsOf(W); return { W, p: p === undefined ? null : isHidden(p) ? null : pair(p) }; },
  under(plane, { W }, { options }) { const at = current(W, options); if (at) drawAreas(plane, judge(at), at.classes ?? at.m.length); },
  over(plane, { W }, { items, options }) {
    const at = current(W, options);
    if (at) for (const it of items) { const D = current(it.value, options); if (isGroups(D)) for (const e of D.m) if (largest(judge(at)(e[0], e[1])) !== e[2]) plane.dot(e, D.m.length > 40 ? 9 : 13, 'transparent', mistake(), 2.6); }
  },
};
export const sharesPanel = {
  label: 'Доли', title: 'Вероятности классов в точке p', when: (items) => ofType(items, 'areas').some((s) => s.p),
  draw(plane, { items, options }) {
    const shape = ofType(items, 'areas').find((s) => s.p), W = shape && current(shape.W, options);
    if (!W) return { empty: T`Напиши areas(W, p), и здесь появятся вероятности классов в точке p.` };
    const q = shares(judge(W)(...shape.p)), scale = (1.25 * q.length) / plane.w;
    plane.view = { x: (q.length + 1) / 2, y: 0.46, scale, tall: (plane.h * scale) / 1.35 };
    plane.line([[0, 0], [q.length + 1, 0]], { color: colors.axis, width: 1 });
    plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle';
    q.forEach((v, k) => { const x = k + 1; plane.line([[x - 0.36, 0], [x - 0.36, v], [x + 0.36, v], [x + 0.36, 0]], { closed: true, fill: tintOf(k + 1), width: 0, alpha: 0.6 }); const [a, b] = plane.px([x, v]), [, floor] = plane.px([x, 0]); plane.write(show(v, 3), a, b - 12); plane.write(String(x), a, floor + 14, colors.ink); });
    return { title: T`Доли классов: ${show(q, 3)}` };
  },
};
