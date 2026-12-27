// Differential equations: the solver against exact answers, also where a method has to give up, and the figures of the mode.
import test from 'node:test';
import assert from 'node:assert/strict';
import { picard, steps, trace, valueAt } from '../subjects/flows/solver.js';
import { contour, solution } from '../subjects/flows/line.js';
import { attracts, zeros } from '../subjects/flows/base.js';
import { eigenvector, expm, roots2 } from '../subjects/flows/linear.js';
import { equilibria } from '../subjects/flows/planar.js';
import { sectionPoints, stable3 } from '../subjects/flows/chaos.js';
import { chain, characteristics, diffuse, onPlate, pipeOf, plain, plateOf, sineSeries, vibrate } from '../subjects/flows/pde.js';
import { harness } from './harness.mjs';

const { close, last, scene, subject } = harness('flows');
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

test('the plane: exact motions, the exponential, equilibria, the area', () => {
  close(last("x'' = -x - 0.2x'", 'flow((1, 0), 3)').value, (() => { const w = Math.sqrt(0.99), e = Math.exp(-0.3); return [e * (Math.cos(3 * w) + (0.1 / w) * Math.sin(3 * w)), (-e / w) * Math.sin(3 * w)]; })(), 'a damped oscillation');
  close(expm([[0, -3], [3, 0]]).flat(), [Math.cos(3), -Math.sin(3), Math.sin(3), Math.cos(3)], 'a rotation'); close(expm([[-1, 1], [0, -1]]).flat(), [Math.exp(-1), Math.exp(-1), 0, Math.exp(-1)], 'a Jordan cell');
  close(roots2([[0, 1], [-5, -2]]).flat(), [-1, 2, -1, -2], 'complex'); close(roots2([[1, 2], [2, 1]]).flat(), [3, 0, -1, 0], 'real');
  const v = eigenvector([[1, 2], [2, 1]], 3); close(Math.abs(v[0] - v[1]), 0, 'its direction', 1e-9);
  assert.equal(equilibria(([x, y]) => [y, x - x ** 3], [-3, 3, -2, 2]).length, 3);
  close(last("x'' = -x - 0.2x'", 'area((1, 0), (0, 1), 3)').shape.size(3), Math.exp(-0.6), 'Liouville');
});

test('a force: the response and the kicks', () => {
  const rows = "x'' = -x - 0.25x' + cos(1.3t)", { shape } = last(rows, 'response(1.3)'), far = Array.from({ length: 12 }, (_, k) => last(rows, `flow((0, 0), ${70 + (k * 2 * Math.PI) / 1.3 / 12})`).value[0]);
  assert.ok(Math.max(...far) <= shape.size(1.3) + 1e-2 && Math.max(...far) > 0.95 * shape.size(1.3), `${Math.max(...far)} ${shape.size(1.3)}`); close(shape.size(1), 4, 'at the own frequency', 1e-3);
  const at = (n) => { const { shape: k } = last("x'' = -x + 1/cos(t)", `kicks(1/cos(t), ${n}, 1)`); return [k.sum(1, 1), k.exact(1)]; }, exact = Math.cos(1) * Math.log(Math.cos(1)) + Math.sin(1);
  close(at(100)[0], exact, 'many kicks', 1e-3); close(at(5)[1], exact, 'the solution', 1e-6);
  close(last("y'' = x y", 'flow((0, 1, 0), 1)').value, 1 + 1 / 6 + 1 / 180 + 1 / 12960 + 1 / 1710720, 'the series of Airy', 1e-7);
});

test('the whole plane: the exponential, straight lines, a drop, two bodies', () => {
  const v = (...rows) => last(...rows).value; close(v('expm([0, 1; 0, 0]) expm([0, 0; -1, 0])'), v('[0, 1; -1, 1]'), 'two shears'); close(v('expm([0, 1; -1, 0])'), { m: [[Math.cos(1), Math.sin(1)], [-Math.sin(1), Math.cos(1)]] }, 'a rotation');
  close(v('partial([1, 2; 2, 1], 30)'), v('expm([1, 2; 2, 1])'), 'the series', 1e-6); close(v("x' = x + 2y", "y' = 2x + y", 'flow((3, 1), 0.7)'), v('expm(0.7[1, 2; 2, 1]) (3, 1)'), 'the flow', 1e-6);
  const e = last("x' = x + 2y", "y' = 2x + y", 'eigen((0, 0))').shape; close(e.lines.map(({ m, v: [x, y] }) => m * 10 + y / x), [31, -11], 'eigenlines', 1e-5); assert.ok(last("x' = -x", "y' = -y", 'eigen((0, 0))').shape.star && last("x' = -x + y", "y' = -y", 'eigen((0, 0))').shape.twice);
  const { shape } = last("x' = -0.3x + y", "y' = -x", 'drop((1, 0), 0.4, 2)'); close(shape.area(2) / shape.area(0), Math.exp(-0.6), 'the area', 1e-6); const swirl = last("x' = y", "y' = -sin(x)", 'drop((1, 0), 0.4, 3)').shape; close(swirl.area(3) / swirl.area(0), 1, 'a nonlinear flow without friction', 2e-3);
  close(v("x'' = -5x + 4y", "y'' = 4x - 5y", 'flow((1, 1), 2)'), [Math.cos(2), Math.cos(2)], 'the slow mode', 1e-6); close(v("x'' = -5x + 4y", "y'' = 4x - 5y", 'flow((1, -1), 2)'), [Math.cos(6), -Math.cos(6)], 'the fast mode', 1e-6);
});

test('nonlinear flows: periods, fences, the glass, functions along the flow', () => {
  const vdp = (m) => ["x' = y", `y' = ${m} (1 - x^2) y - x`]; close(last(...vdp(1), 'period((2, 0))').value, 6.6632868593, 'van der Pol', 1e-5);
  const pendulum = ["x' = y", "y' = -sin(x)"]; close(last(...pendulum, 'period((π/2, 0))').value, 7.4162987092, 'a pendulum from the right angle', 1e-6); assert.ok(scene([...pendulum, 'period((0, 3))']).items.at(-1).error);
  const ring = ["x' = x - y - x (x^2 + y^2)", "y' = x + y - y (x^2 + y^2)"]; assert.equal(last(...ring, 'fence((0, 0), 0.5)').shape.says, 'out'); assert.equal(last(...ring, 'fence((0, 0), 1.5)').shape.says, 'in'); close(last(...ring, 'cycle((0.1, 0))').shape.found.period, 2 * Math.PI, 'a circle', 1e-6);
  close(last("x' = y - x", "y' = x^2 - 1", 'jacobian((1, 1))').value.m.flat(), [-1, 1, 2, 0], 'the matrix'); close(last("x' = y - x", "y' = x^2 - 1", 'lens((0.8, 0.7), 5)').shape.at, [1, 1], 'the nearest equilibrium', 1e-8);
  const along = last("x' = -y - x^3", "y' = x - y^3", 'grows(x^2 + y^2)').shape.rate; close(along(1, 2), -2 * (1 + 16), 'along the flow', 1e-5); assert.equal(last("x' = -x", "y' = -y", 'cycle((1, 0))').shape.found, null);
});

test('chaos: Lorenz, twins, a section, a map', () => {
  const lorenz = ["x' = 10(y - x)", "y' = x (28 - z) - y", "z' = x y - 8z/3"]; close(last(...lorenz, 'div((3, 4, 5))').value, -41 / 3, 'the volume shrinks', 1e-6); const c = Math.sqrt(72); close(last(...lorenz, `flow((${c}, ${c}, 27), 0.5)`).value, [c, c, 27], 'an equilibrium', 1e-5);
  const { shape } = last(...lorenz, 'twins((1, 1, 20), 0.000001, 25)'); assert.ok(shape.far(0) < 1.1e-6 && Math.max(...[20, 21, 22, 23, 24, 25].map(shape.far)) > 1); const J = (r) => [[-10, 10, 0], [1, -1, -Math.sqrt((8 / 3) * (r - 1))], [Math.sqrt((8 / 3) * (r - 1)), Math.sqrt((8 / 3) * (r - 1)), -8 / 3]]; assert.ok(stable3(J(24.7)) && !stable3(J(24.8)));
  const twice = sectionPoints(last("x'' = -x - 0.3x' + cos(2t)", 'section((1, 0), π, 20)').shape); close(twice[0], twice.at(-1), 'one point for a period of the force', 1e-3); assert.ok(scene(["x'' = -x", 'section((1, 0), π, 20)']).items[1].error);
  const two = last('r = 3.2', 'ladder(r x (1 - x), 0.2, 300)').shape.all; close([...two.slice(-2)].sort(), [0.5130445, 0.7994555], 'a cycle of two', 1e-6);
});

test('heat, waves and steep walls against exact answers', () => {
  const heat = (u, p, q) => q, two = (x, t) => Math.exp(-t) * Math.sin(x) + Math.exp(-9 * t) * Math.sin(3 * x), rod = diffuse(heat, (x) => two(x, 0), Math.PI, 1, 'fixed'); for (const t of [0.05, 0.3, 1]) close(rod.value(1, t), two(1, t), `a rod, ${t}`, 3e-4);
  const closed = diffuse(heat, (x) => (x > 1 && x < 2 ? 1 : 0), Math.PI, 1, 'free'); close(closed.total(1), closed.total(0), 'nothing is lost', 1e-9); assert.ok(closed.at(0.01).every((v) => v > -1e-3 && v < 1.001)); close(diffuse(heat, Math.sin, 2 * Math.PI, 1, 'ring').value(1, 1), Math.exp(-1) * Math.sin(1), 'a ring', 1e-4);
  close(diffuse((u, p, q) => q + 2, () => 0, 1, 3, 'fixed').value(0.5, 3), 0.25, 'a channel comes to a parabola', 1e-6); assert.throws(() => diffuse((u, p, q) => -q, Math.sin, 1, 1, 'fixed'), /отрицательный/); assert.ok(diffuse((u) => u * u, () => 1, 1, 3, 'free').burst);
  const nu = 0.05, burgers = diffuse((u, p, q) => nu * q - u * p, Math.sin, 2 * Math.PI, 3, 'ring'), exact = (x, t) => { let a = 0, b = 0; for (let k = -4000; k <= 4000; k++) { const e = k * 0.004, w = Math.exp(-(e * e) / (4 * nu * t) + (Math.cos(x - e) - 1) / (2 * nu)); a += (e / t) * w; b += w; } return a / b; }; for (const x of [1, 2.5, 3]) close(burgers.value(x, 2), exact(x, 2), `Burgers, ${x}`, 3e-3);
  const wall = diffuse((u, p, q) => 0.03 * q - u * p, (x) => 1 - Math.tanh((x - 2) / 0.06), 8, 3, 'fixed'), place = (t) => wall.at(t).findIndex((v) => v < 1) * wall.dx; close((place(3) - place(1)) / 2, 1, 'the speed of a wall from 2 to 0', 0.03); const thin = diffuse((u, p) => -u * p, Math.sin, 2 * Math.PI, 3, 'ring'); assert.ok(thin.extra > 0 && thin.at(3).every((v) => Math.abs(v) < 1.01), 'a wall without viscosity does not break the picture');
  const h = (x) => Math.exp(-20 * (x - 1.5) ** 2), string = vibrate((u, p, q) => q, h, () => 0, Math.PI, 2 * Math.PI, 'fixed'); close(string.value(1, 0.5), (h(1.5) + h(0.5)) / 2, 'd’Alembert', 2e-3); close(string.value(Math.PI - 1.5, Math.PI), -1, 'upside down', 2e-3); close(string.value(1.5, 2 * Math.PI), 1, 'back again', 2e-3); close(vibrate((u, p, q) => 4 * q, () => 0, Math.sin, Math.PI, 3, 'fixed').value(1, 1), Math.sin(1) * Math.sin(2) / 2, 'a blow', 1e-4);
});

test('beads, characteristics, sines, a plate, a pipe', () => {
  const burgers = (u, p, q) => 0.1 * q - u * p + 2, uneven = (u, p, q, x) => (1 + x) * q, cubic = (u, p, q) => q + u - u ** 3; assert.notEqual(plain(burgers), burgers); close(plain(burgers)(2, 3, 4, 1, 1), burgers(2, 3, 4), 'without the tree'); assert.equal(plain(uneven), uneven); assert.equal(plain(cubic), cubic); assert.ok(plain((u, p, q, x, t) => q * Math.cos(t))(0, 0, 1, 0, 2) < 0);
  const heat = (u, p, q) => q, tame = chain(heat, Math.sin, Math.PI, 9, 0.04, 2, true), wild = chain(heat, (x) => Math.max(0, 1 - Math.abs(x - 1.5)), Math.PI, 9, 0.08, 6, true); assert.ok(tame.number < 0.5 && Math.abs(tame.us.at(-1)[5]) < 1); assert.ok(wild.number > 0.5 && Math.max(...wild.us.at(-1).map(Math.abs)) > 1e3); assert.ok(Math.max(...chain(heat, Math.sin, Math.PI, 9, 5, 50, false).us.at(-1)) < 0.01, 'implicit steps are stable');
  close(characteristics((u, p) => -u * p, Math.sin, 0, 2 * Math.PI, 2).fold, 1, 'the wave folds', 1e-3); const far = characteristics((u, p, q, x) => -x * p, (x) => x, 0, 1, 1); close(far.at(1).at(-1), [Math.E, 1], 'a changing speed', 1e-6); assert.equal(far.fold, null); assert.throws(() => characteristics((u, p) => p * p, Math.sin, 0, 1, 1), /carry/);
  close(sineSeries((x) => x, Math.PI, 4), [2, -1, 2 / 3, -1 / 2], 'x in sines', 1e-6); close(last('coef(x (π - x), π, 3)').value, 8 / (27 * Math.PI), 'a parabola', 1e-6); const { shape } = last('u_t = 2u_xx - u', 'sines(sin(x) + 3sin(2x), π, 3, 1)'); close(shape.now(0.5).slice(0, 2), [Math.exp(-1.5), 3 * Math.exp(-4.5)], 'each fades in its own way', 1e-6); close(last('u_tt = 4u_xx', 'sines(sin(3x), π, 3, 1)').shape.now(0.2)[2], Math.cos(1.2), 'and swings', 1e-6);
  const plate = plateOf((x, y) => Math.sin(x) * Math.sin(y), Math.PI, 1, 1, 0); close(onPlate(plate.at(0.5), plate.h, [1, 1]), Math.exp(-1) * Math.sin(1) ** 2, 'a plate', 1e-3); for (const [q, t] of [[[1, 1.3], 0.2], [[0.01, 3.1], 0.7]]) close(plate.probe(q)(t), onPlate(plate.at(t), plate.h, q), 'one point', 1e-9); const calm = last('u_t = u_xx + u_yy', 'plate(x^2 - y^2 + 3sin(π x) sin(π y), 1, 3, (0.5, 0.3))').shape; close(calm.value([0.5, 0.25], 3), 0.1875, 'a harmonic function', 1e-6); close(calm.around(3), calm.value(calm.at, 3), 'the mean', 1e-3);
  const own = pipeOf(4, 0.5, 1, 8); close(own.at(8)[0], 2, 'Poiseuille on the axis', 1e-5); close(own.at(8)[30], 1.5, 'halfway', 1e-5); close(own.flux(8), Math.PI, 'the flow rate', 1e-3);
  assert.equal(last("x' = sin(x) cos(y)", "y' = -cos(x) sin(y)", 'curl((π/2, π/2))').value, 2); const cube = last("x' = x", "y' = -y", 'parcel((1, 2), 1)').shape; close(cube.push(0, [1, 2]), [1, 2], 'a steady flow still accelerates', 1e-5); close(cube.way.at(-1), [Math.E, 2 / Math.E], 'the way', 1e-5);
  assert.match(scene(['u_t = u_xx + x', 'plate(x + y, 1, 1, (0.5, 0.5))']).items[1].error, /u_yy/); assert.match(scene(['u_t = u_xx', "x' = 1"]).items[0].error, /вместе/); assert.match(scene(['u_t = x u_xx', 'sines(x, 1, 3, 1)']).items[1].error, /постоянными/);
});

test('what cannot be computed is said, and quickly', () => {
  const start = performance.now(), error = (...rows) => scene(rows).items.at(-1).error ?? '', say = (...rows) => { const built = scene(rows), it = built.items.at(-1); assert.equal(it.error, undefined, rows.join()); return [subject.language.shapes[it.shape.type].describe(it.shape, it, built)].flat().join(' '); };
  assert.match(error("y' = y", 'errors((0, 1), 7, 0)'), /больше нуля/); assert.match(error("y' = y", 'errors((0, 1), 7, 0.0000001)'), /20000/); for (const name of ['euler', 'heun', 'runge']) assert.match(error("y' = y", `${name}((0, 1), 0, 9)`), /нулём/);
  assert.match(error("y' = -100000y", 'flow((0, 1), 3)'), /слишком много шагов/); assert.match(error("y' = -2y", 'flow((0, 1), 50000)'), /слишком много шагов/); assert.match(error("y' = 3y", 'flow((0, 1), 50)'), /быстро растёт/);
  assert.match(say("y' = 3y^(2/3)", 'orbit((0, -1))'), /не определена/); assert.match(say("y' = 1/0", 'orbit((0, 1))'), /не определена/); assert.match(say("x' = -1/x", 'orbit(1, 3)'), /кончается при t = 0.5/); assert.match(say("y' = -100000y", 'gap((0, 1), (0, 2))'), /Просчитано/);
  const wave = last('u_tt = 4u_xx', 'fixed(sin(x), π, 40)').shape.film; close(wave.end, 40, 'the whole time'); for (const t of [0.9, 7, 21, 39.7]) close(wave.value(1, t), Math.sin(1) * Math.cos(2 * t), `a long wave, ${t}`, 3e-3);
  const heat = last('u_t = u_xx', 'fixed(sin(x), π, 40)').shape.film; for (const t of [0.5, 2, 9, 33]) close(heat.value(1, t), Math.sin(1) * Math.exp(-t), `long heat, ${t}`, 5e-3); assert.match(say('u_tt = 4u_xx', 'fixed(sin(x), π, 400)'), /посчитано только до t = 94/);
  const ring = last('u_t = 0.1u_xx - 10u_x', 'ring(sin(x), 2π, 20)').shape.film; assert.ok(ring.cut && !ring.burst && ring.end > 4); for (const t of [1, 3, 5]) close(ring.value(1, t), Math.exp(-(0.1 + ring.extra) * t) * Math.sin(1 - 10 * t), 'transport with the viscosity it speaks of', 0.03);
  assert.ok(Math.max(...last('u_t = u_xx - 1000u', 'fixed(sin(x), π, 0.5)').shape.film.at(0.4)) < 1e-3, 'a strong pull does not swing'); assert.ok(last('u_t = u_xx + u^2', 'fixed(9sin(x), π, 3)').shape.film.burst); assert.ok(last('u_t = -30x u_x', 'carry(x, 0, 1, 90)').shape.way.cut);
  assert.ok(performance.now() - start < (process.env.CI ? 12000 : 3000), `${performance.now() - start} ms`);
});

test('a contour lies on its level and does not follow a jump', () => {
  const plane = { w: 300, h: 300, at: (i, j) => [(i - 150) / 50, (150 - j) / 50] }, line = contour(plane, (x, y) => x * x + y * y, 4).filter(Boolean);
  assert.ok(line.length > 60 && line.every(([x, y]) => Math.abs(Math.hypot(x, y) - 2) < 0.01)); assert.equal(contour(plane, (x, y) => 1 / (x - 0.013), 0).filter(Boolean).length, 0);
});
