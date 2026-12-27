// Differential equations: the solver against exact answers, also where a method has to give up, and the figures of the mode.
import test from 'node:test';
import assert from 'node:assert/strict';
import { picard, steps, trace, valueAt } from '../subjects/flows/solver.js';
import { contour, solution } from '../subjects/flows/line.js';
import { attracts, zeros } from '../subjects/flows/base.js';
import { harness } from './harness.mjs';

const { close, last, scene } = harness('flows');
const one = (g) => (x, [y]) => [g(x, y)], end = (g, x, y, to) => trace(one(g), x, [y], to);

test('the solver comes to the exact answer, forward and back', () => {
  for (const [g, from, to, answer] of [[(x, y) => y, [0, 1], 3, Math.exp(3)], [(x, y) => y, [0, 1], -3, Math.exp(-3)], [(x, y) => x - y, [0, 1], 5, 4 + 2 * Math.exp(-5)], [(x, y) => -x / y, [0, 5], 3, 4], [(x, y) => y - y * y, [0, 0.5], Math.log(3), 0.75], [(x) => Math.cos(x), [0, 0], 20, Math.sin(20)]]) {
    const path = end(g, ...from, to); assert.equal(path.end, ''); close(path.ys.at(-1)[0], answer, String(g), 1e-7);
  }
  const wave = trace((t, [x, v]) => [v, -x], 0, [1, 0], 50); close(wave.ys.at(-1), [Math.cos(50), -Math.sin(50)], 'a system', 1e-5);
  close(valueAt(wave, 17.3), [Math.cos(17.3), -Math.sin(17.3)], 'between the steps', 1e-4); assert.equal(valueAt(wave, 51), null);
});

test('it notices where a solution ends and does not take growth for the end', () => {
  const blow = end((x, y) => y * y, 0, 0.5, 9); assert.equal(blow.end, 'infinity'); close(blow.ts.at(-1), 2, 'a vertical asymptote', 1e-6);
  const tan = end((x, y) => 1 + y * y, 0, 0, 9); close(tan.ts.at(-1), Math.PI / 2, 'the tangent', 1e-6);
  const circle = end((x, y) => -x / y, 0, 5, 9); assert.equal(circle.end, 'wall'); close(circle.ts.at(-1), 5, 'the end of a circle', 1e-6);
  assert.equal(end((x, y) => 3 * y, 0, 1, 20).end, 'far'); assert.equal(end((x, y) => Math.log(y), 0, -1, 1).end, 'wall');
  const { life } = solution((x, y) => y * y, [0, 0.5]); assert.equal(life[0], -Infinity); close(life[1], 2, 'life', 1e-6);
});

test('the order of the simple methods and Picard', () => {
  const miss = (name, n) => Math.abs(steps(name, (x, y) => y, [0, 1], 1 / n, n).at(-1)[1] - Math.E);
  for (const [name, order] of [['euler', 1], ['heun', 2], ['runge', 4]]) assert.ok(Math.abs(Math.log2(miss(name, 40) / miss(name, 80)) - order) < 0.1, name);
  const ts = Array.from({ length: 401 }, (_, k) => k / 200 - 1), third = picard((x, y) => y, ts, 200, 1, 3).at(-1);
  close(third[400], 1 + 1 + 1 / 2 + 1 / 6, 'the third approximation of the exponential', 1e-5); close(third[0], 1 - 1 + 1 / 2 - 1 / 6, 'to the left', 1e-5);
});

test('rows: numbers, comparison, areas, errors', () => {
  const eq = "y' = x - y", value = (...rows) => last(...rows).value, error = (...rows) => scene(rows).items.at(-1).error;
  close(value(eq, 'flow((0, 1), ln(2))'), Math.log(2), 'flow'); close(value(eq, 'p = (0, 1)', 'flow(p, 0)'), 1, 'no way to go');
  assert.equal(last(eq, 'compare(x - 1 + 3exp(-x))').shape.wrong, null); assert.ok(last(eq, 'compare(x^2)').shape.wrong);
  close(last(eq, 'compare(x)').shape.wrong.own, 1, 'the slope of the curve'); close(last("y' = x y", 'level(y exp(-x^2/2), (0, 2))').shape.c, 2, 'level');
  assert.match(error("y' = y^2", 'flow((0, 1), 3)'), /1/); assert.match(error('orbit((0, 1))'), /y'/); assert.match(error("y' = x + y", 'f(x) = x', 'areas(f, f, (0, 1), 2)'), /f\(x\)/);
  assert.ok(scene([eq, 'q = (0, 1)', 'orbit(q)', 'y = 2x']).items.every((it) => !it.error));
});

test('a point on a line: equilibria, stability, time, the parameter', () => {
  const f = (x) => x * (x - 1) ** 2 * (x + 2), all = zeros(f, -3, 3); close(all.map((x) => Math.round(1e6 * x) / 1e6), [-2, 0, 1], 'zeros, also a double one'); assert.deepEqual(all.map((x) => attracts(f, x)), [true, false, 'half']);
  assert.deepEqual(zeros((x) => 1 / (x - 0.0137), -1, 1), []); assert.deepEqual(zeros((x) => x * x + 0.01, -1, 1), []);
  close(last("x' = x - x^2", 'flow(0.1, ln(81))').value, 0.9, 'the logistic time'); close(last("x' = x^2", 'orbit(1)').shape.go.end, 1, 'blow-up', 1e-6);
  close(last("θ' = 2 - sin(θ)", 'flow(0, 2π/√3)').value, 2 * Math.PI, 'one turn');
  const { shape } = last('f(x, h) = h + 3x - x^3', 'sweep(f, -4, 4, -2.2)'), jump = (from, to) => { for (let t = from; t < to; t += 0.05) if (Math.abs(shape.at(t + 0.5) - shape.at(t)) > 1) return shape.r(t); };
  assert.ok(jump(0, 59) > 1.9 && jump(0, 59) < 2.5 && jump(61, 119) < -1.9 && jump(61, 119) > -2.5, `${jump(0, 59)} ${jump(61, 119)}`);
  assert.match(scene(["x' = x", 'gap((0, 1), (0, 2))']).items[1].error, /других/); assert.match(scene(["x' = x", "y' = x", "θ' = 1"]).items[0].error, /вместе/);
});

test('a contour lies on its level and does not follow a jump', () => {
  const plane = { w: 300, h: 300, at: (i, j) => [(i - 150) / 50, (150 - j) / 50] }, line = contour(plane, (x, y) => x * x + y * y, 4).filter(Boolean);
  assert.ok(line.length > 60 && line.every(([x, y]) => Math.abs(Math.hypot(x, y) - 2) < 0.01)); assert.equal(contour(plane, (x, y) => 1 / (x - 0.013), 0).filter(Boolean).length, 0);
});
