// Regression with a kernel: the answer at x is a sum over the examples. kridge: ridge regression in the features of the kernel; kmean: a mean with
// the weights of nearness, the same thing that attention does.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isHidden, number, show } from '../../engine/values.js';
import { current, remember, seen, tableOf } from './sample.js';
import { model } from './wide.js';
import { bellOf } from './margin.js';
import { solve } from './solve.js';

const positive = (x) => { if (!(number(x) > 0)) throw new Error(T`Это число должно быть больше нуля`); return x; };
export function nearness(m, s, x) {
  const n = m.length, q = Array(n), two = 2 * s * s; let least = Infinity, sum = 0;
  for (let i = 0; i < n; i++) { const d = m[i][0] - x, far = q[i] = (d * d) / two; if (far < least) least = far; }
  for (let i = 0; i < n; i++) sum += q[i] = Math.exp(least - q[i]);
  for (let i = 0; i < n; i++) q[i] /= sum;
  return q;
}
export const KERNELS = {
  bell: { args: [2, 3], f: (a, b, s = 1) => { const [p, q] = [a, b].map((v) => (Array.isArray(v) ? v : [number(v)])); if (p.length !== q.length) throw new Error(T`Нужны два вектора одной размерности`); return bellOf(positive(s))(p.reduce((d, x, j) => d + (x - q[j]) ** 2, 0)); } },
  kridge: { args: 3, f: remember((D, s, l) => {
    const m = tableOf(D), k = bellOf(positive(s)); if (!(number(l) >= 0)) throw new Error(T`Множитель штрафа не меньше нуля`);
    const a = solve(m.map((p, i) => m.map((q, j) => k((p[0] - q[0]) ** 2) + (i === j ? l + 1e-9 : 0))), m.map((r) => r[1]));
    return model(a, { about: () => T`колоколов ${m.length}`, line: (x) => { let v = 0; for (let i = 0; i < m.length; i++) { const d = m[i][0] - x; v += a[i] * k(d * d); } return v; } });
  }) },
  kmean: { args: 2, f: remember((D, s) => { const m = tableOf(D); positive(s); return model([m.length], { about: () => T`помнит примеров ${m.length}, ширина ${show(s, 3)}`, line: (x) => { const q = nearness(m, s, x); let v = 0; for (let i = 0; i < m.length; i++) v += q[i] * m[i][1]; return v; } }); }) },
};
/** Whom the mean asks at x: circles as large as the shares of the examples. */
export const attend = {
  args: 3, color: seen,
  make([D, s, x]) { if (!isHidden(D)) tableOf(D); positive(s); number(x); return { D, s, x, handles: [{ arg: 2, at: [x, 0], value: (z) => Math.round(z[0] * 20) / 20 }] }; },
  describe({ D, s, x }, item, scene, options) { const now = current(D, options); if (!now) return []; const q = nearness(now.m, s, x); return [T`ответ ${show(q.reduce((v, w, i) => v + w * now.m[i][1], 0), 4)}, самая большая доля ${show(Math.max(...q), 3)}`]; },
  draw(plane, { D, s, x }, { options }) {
    const now = current(D, options); if (!now) return; const q = nearness(now.m, s, x), [, , y0, y1] = plane.bounds, y = q.reduce((v, w, i) => v + w * now.m[i][1], 0);
    plane.line([[x, y0], [x, y1]], { color: colors.label, width: 1.4, dash: [4, 5] });
    now.m.forEach((r, i) => { if (q[i] > 0.004) { plane.line([[x, y], r], { color: seen(), width: 1 + 5 * q[i], alpha: 0.5 }); plane.dot(r, 6 + 22 * Math.sqrt(q[i]), 'transparent', seen(), 2); } }); plane.dot([x, y], 7, seen());
  },
};
