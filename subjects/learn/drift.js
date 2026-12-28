// A world that is not the one the sample came from: inputs of another place, examples with weights; and choosing features by looking at all the data.
import { T } from '../../engine/i18n.js';
import { Hidden, number } from '../../engine/values.js';
import { bell, known, size, spread, tableOf, thrown } from './sample.js';
import { order, powers, unscaled } from './curves.js';
import { lsq } from './solve.js';
import { hash } from '../chance/trials.js';

const LEARN = 'D', PARTS = 5;
/** The error of a rule that chooses m features of p by their link with the answer; there is no link in the world, so the truth is a half. */
function screened(world, name, N, p, m, honest) {
  const u = (i, j) => world.u(name, i * (p + 1) + j), y = Array.from({ length: N }, (_, i) => (i % 2 ? 1 : -1)), x = y.map((_, i) => Array.from({ length: p }, (__, j) => bell(u(i, j), world.u(name + 1, i * (p + 1) + j))));
  const means = (rows, j) => { let a = 0, b = 0, n = 0; for (const i of rows) if (y[i] > 0) { a += x[i][j]; n++; } else b += x[i][j]; return [a / n, b / (rows.length - n)]; };
  const best = (rows) => Array.from({ length: p }, (_, j) => { const [a, b] = means(rows, j); return [Math.abs(a - b), j]; }).sort((a, b) => b[0] - a[0]).slice(0, m).map((r) => r[1]);
  const all = y.map((_, i) => i), once = honest ? null : best(all); let miss = 0;
  for (let v = 0; v < PARTS; v++) {
    const inPart = (i) => Math.floor(i / 2) % PARTS === v, rest = all.filter((i) => !inPart(i)), chosen = (once ?? best(rest)).map((j) => [j, ...means(rest, j)]);
    for (const i of all.filter(inPart)) if (y[i] * chosen.reduce((s, [j, a, b]) => s + (a - b) * (x[i][j] - (a + b) / 2), 0) <= 0) miss++;
  }
  return miss / N;
}
const count = (n, a, b) => { if (!Number.isInteger(number(n)) || n < a || n > b) throw new Error(T`Нужно целое число от ${a} до ${b}`); return n; };
const screen = (honest) => ({ args: 3, source: true, f([N, p, m], label) { count(known(N), 10, 100); count(known(p), 1, 500); count(known(m), 1, p); return new Hidden((world) => screened(world, hash(LEARN), N, p, m, honest)); } }); // the same data for both ways
export const DRIFT = {
  near: { // y = f(x) with noise, but the inputs crowd around the place m with the deviation d
    args: 5, bind: 'x', source: true,
    f([f, n, s, m, d], label) { size(known(n), 1000); spread(known(s)); number(known(m)); spread(known(d)); return thrown(label, n, (u) => { const x = m + d * bell(u(0), u(1)); return [x, f(x) + s * bell(u(2), u(3))]; }); },
  },
  weigh: { // least squares where the example at x counts w(x) times
    args: 3, bind: 'x',
    f(w, D, k) { order(k); const root = tableOf(D).map(([x]) => { const v = w(x); if (!(v >= 0)) throw new Error(T`Вес примера не бывает отрицательным`); return Math.sqrt(v); }), c = unscaled(lsq(D.m.map(([x], i) => powers(x, k).map((v) => v * root[i])), D.m.map((r, i) => r[1] * root[i]))); return c.length > 1 ? c : c[0]; },
  },
  peek: screen(false), honest: screen(true),
};
