// Models that describe every class by itself: its share, its center and its spread. The answer is the class whose bell is higher at the point.
// lda: one common spread, the boundary is straight; qda: every class has its own; naive: its own along every axis, without a tilt.
// For the classes +1 and −1 the result is ordinary weights: three numbers of a line or six of a curve of the second order.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isHidden, isMatrix, matrix, number, pair } from '../../engine/values.js';
import { bell, current, isClasses, isGroups, known, remember, size, thrown } from './sample.js';
import { model } from './wide.js';
import { tintOf } from './regions.js';

const COMMON = 1, OWN = 2, NAIVE = 3;
/** [{ share, mean, s: [a, b, c] }] with the covariance [a, b; b, c] of every class. */
function describe(D, kind) {
  if (!isClasses(D) && !isGroups(D)) throw new Error(T`Нужны точки с ответами: D = classes(40, (0, 1, 1), 0.1)`);
  const names = isClasses(D) ? [1, -1] : Array.from({ length: Math.max(...D.m.map((r) => r[2])) }, (_, k) => k + 1), all = names.map((c) => {
    const m = D.m.filter((r) => r[2] === c), n = m.length; if (n < 2) throw new Error(T`В каждом классе нужны хотя бы две точки`);
    const mean = [0, 1].map((j) => m.reduce((s, r) => s + r[j], 0) / n), sum = [[0, 0], [0, 1], [1, 1]].map(([i, j]) => m.reduce((s, r) => s + (r[i] - mean[i]) * (r[j] - mean[j]), 0)); return { n, share: n / D.m.length, mean, sum };
  });
  const pooled = [0, 1, 2].map((j) => all.reduce((s, c) => s + c.sum[j], 0) / D.m.length);
  return all.map((c) => { const s = kind === COMMON ? pooled : c.sum.map((v) => v / c.n); return { share: c.share, mean: c.mean, s: kind === NAIVE ? [s[0], 0, s[2]] : s }; });
}
/** ln(share · density) as weights of 1, x, y, x², xy, y². */
function weightsOf({ share, mean: [m, n], s: [a, b, c] }) {
  const det = a * c - b * b; if (!(det > 1e-12 * (a + c) ** 2)) throw new Error(T`Точки класса лежат на одной прямой: разброса поперёк неё нет`);
  const p = c / det, q = -b / det, r = a / det; return [Math.log(share) - 0.5 * Math.log(det) - 0.5 * (p * m * m + 2 * q * m * n + r * n * n), p * m + q * n, q * m + r * n, -0.5 * p, -q, -0.5 * r];
}
const learn = (kind) => remember((D) => {
  const all = describe(D, kind).map(weightsOf);
  if (isClasses(D)) { const w = all[0].map((v, j) => v - all[1][j]); return kind === COMMON ? w.slice(0, 3) : w; }
  return model(all.flat(), { classes: all.length, about: () => T`классов ${all.length}`, scores: (x, y) => all.map((w) => w[0] + w[1] * x + w[2] * y + w[3] * x * x + w[4] * x * y + w[5] * y * y) });
});
const spreadOf = (S) => { const [[a, b], [c, d]] = isMatrix(S) && S.m.length === 2 && S.m[0].length === 2 ? S.m : [[0, 0], [0, 0]]; if (!(a > 0 && b === c && a * d - b * b > 0)) throw new Error(T`Нужна матрица ковариаций: [1, 0.5; 0.5, 1]`); const l = Math.sqrt(a); return [l, b / l, Math.sqrt(d - (b / l) ** 2)]; };
export const PORTRAITS = {
  lda: { args: 1, f: learn(COMMON) }, qda: { args: 1, f: learn(OWN) }, naive: { args: 1, f: learn(NAIVE) },
  blobs: { // two normal clouds: the share q of +1 with the center a and the covariance A, the rest with b and B
    args: 6, source: true,
    f([n, q, a, A, b, B], label) {
      size(known(n), 5000); if (!(number(known(q)) > 0 && q < 1)) throw new Error(T`Доля лежит от 0 до 1`); const parts = [[pair(known(a)), spreadOf(known(A))], [pair(known(b)), spreadOf(known(B))]];
      return thrown(label, n, (u, k) => { const first = Math.floor((k + 1) * q + 1e-9) > Math.floor(k * q + 1e-9), [[x, y], [l, m, r]] = parts[first ? 0 : 1], s = bell(u(0), u(1)), t = bell(u(2), u(3)); return [x + l * s, y + m * s + r * t, first ? 1 : -1]; });
    },
  },
};
/** The ellipses of the classes at one and two deviations, as the model sees them: 1 common, 2 own, 3 without a tilt. */
export const bells = {
  args: 2, fixed: true,
  make([D, kind]) { if (![COMMON, OWN, NAIVE].includes(kind)) throw new Error(T`Вид портрета: 1 общий разброс, 2 свой, 3 без наклона`); if (!isHidden(D)) describe(D, kind); return { D, kind }; },
  draw(plane, { D, kind }, { options }) {
    const now = current(D, options); if (!now) return; let all; try { all = describe(now, kind); } catch { return; }
    all.forEach(({ mean, s: [a, b, c] }, k) => { const l = Math.sqrt(a), m = b / l, r = Math.sqrt(Math.max(0, c - m * m)), color = isClasses(now) ? (k ? colors.label : colors.ink) : tintOf(k + 1); for (const z of [1, 2]) plane.line(Array.from({ length: 73 }, (_, i) => { const t = (Math.PI * i) / 36, [u, v] = [z * Math.cos(t), z * Math.sin(t)]; return [mean[0] + l * u, mean[1] + m * u + r * v]; }), { color, width: z === 1 ? 2.4 : 1.4 }); plane.dot(mean, 4, color); });
  },
};
