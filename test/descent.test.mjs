// Regions, chords and the search of the lowest point in the mode "Descent": answers that are known exactly, edges, corners, ties and empty regions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lowestOf } from '../subjects/descent/search.js';
import { hullOf, landOf } from '../subjects/descent/convex.js';
import * as W from '../subjects/descent/ways.js';
import { tapeOf } from '../subjects/descent/network.js';
import { harness } from './harness.mjs';

const { close, last, scene } = harness('descent'), value = (...rows) => last(...rows).value, error = (...rows) => scene(rows).items.at(-1).error;

test('the lowest point of a land', () => {
  close(value('f(x, y) = (x - 1)^2 + 3(y + 2)^2', 'argmin(f)'), [1, -2], 'a bowl');
  close(value('f(x, y) = |x - 1| + 2|y + 2.03|', 'argmin(f)'), [1, -2.03], 'edges');
  close(value('f(x, y) = |(x, y)| + |(x, y) - (8, 0)| + |(x, y) - (0, 6)|', 'argmin(f)').map((v) => +(v > 0 && v < 3)), [1, 1], 'three houses');
  const wells = lowestOf((x, y) => (x * x - 1) ** 2 + y * y);
  assert.deepEqual([wells.points.length, wells.edge], [2, false]);
  close(wells.points.map((p) => p[0]).sort(), [-1, 1], 'two equal pits');
  assert.equal(lowestOf((x, y) => Math.exp(-x) + y * y).edge, true);
  const deep = lowestOf((x, y) => (x ** 4 - 4 * x * x + x) / 4 + y * y / 2);
  assert.equal(deep.points.length, 1); assert.ok(deep.points[0][0] < -1.4);
});

test('the lowest point of a region', () => {
  close(value('f(x, y) = (x - 3)^2 + (y - 2)^2', 'argmin(f, x + y - 3)'), [2, 1], 'on a side');
  close(value('f(x, y) = (x - 3)^2 + (y - 2)^2', 'argmin(f, x + y - 9)'), [3, 2], 'inside');
  close(value('f(x, y) = -3x - 2y', 'argmin(f, (x + y - 4, x + 3y - 9, x - 3, -x, -y))'), [3, 1], 'a corner');
  close(value('f(x, y) = x + y', 'argmin(f, x^2 + y^2 - 4)'), [-Math.SQRT2, -Math.SQRT2], 'on a circle');
  close(value('f(x, y) = x', 'argmin(f, (x^2 + y^2 - 4, 4 - x^2 - y^2))'), [-2, 0], 'an equality as two inequalities', 1e-5);
  close(value('f(x, y) = |x| + |y|', 'argmin(f, 4 - x - 2y)'), [0, 2], 'edges and a side');
  assert.ok(error('f(x, y) = x', 'argmin(f, x^2 + y^2 + 1)'));
});

test('the nearest point', () => {
  close(value('nearest(x^2 + y^2 - 4, (3, 4))'), [1.2, 1.6], 'a disk');
  close(value('nearest(x^2 + y^2 - 169, (24, 10))'), [12, 5], 'far away');
  close(value('nearest(x + y, (2, 0))'), [1, -1], 'a half-plane');
  close(value('nearest((-x, -y), (-3, -1))'), [0, 0], 'a corner'); close(value('nearest((-x, -y), (-3, 2))'), [0, 2], 'a side'); close(value('nearest((-x, -y), (1, 2))'), [1, 2], 'inside');
  assert.equal(last('project(4 - x^2 - y^2, (0, 0))').shape.to.length > 1, true);
  assert.equal(last('project((1 - x)(1 + x), (0, 0))').shape.to.length, 2);
});

test('the condition of a region is not a land', () => {
  const items = (...rows) => scene(rows).items;
  assert.equal(landOf(items('region(G)', 'G(x, y) = x^2 + y^2 - 1')), undefined);
  assert.equal(landOf(items('region(G)', 'G(x, y) = x^2 + y^2 - 1', 'f(x, y) = x'))(3, 1), 3);
  assert.equal(landOf(items('G(x, y) = x^2 + y^2 - 1'))(1, 1), 1);
});

test('segments, chords and hulls', () => {
  const ring = '(x^2 + y^2 - 4, 1 - x^2 - y^2)', inside = (...ends) => last(`join(${ring}, ${ends.join(', ')})`).shape.parts.map((p) => +p.inside);
  assert.deepEqual([inside('(1.5, 0)', '(1.5, 1)'), inside('(-1.5, 0)', '(1.5, 0)')], [[1], [1, 0, 1]]);
  close(value('gap(x^2 + y^2, (0, 0), (2, 0), 0.5)'), 1, 'the gap of a square: t(1 - t)|p - q|^2');
  close(last('chord(x^2, (0, 0), (2, 1))').shape.broken, 0, 'convex'); close(last('chord(-x^2, (0, 0), (2, 0))').shape.broken, 1, 'concave');
  assert.equal(hullOf([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1], [1, 0]]).length, 4);
  close([value('max(1, 5, 3)'), value('min(4, 2)')], [5, 2], 'max and min');
});

test('methods of descent on problems with known answers', () => {
  const bowl = (k) => (x, y) => (x * x + k * y * y) / 2, end = (r) => r.path.at(-1);
  close(value('after((x^2 + 10y^2)/2, (2, 1), 0.1, 1)'), [1.8, 0], 'one step');
  { const { path } = W.exact(bowl(10), [10, 1], 5), f = bowl(10); for (let k = 1; k < 6; k++) close(f(...path[k]) / f(...path[k - 1]), (9 / 11) ** 2, 'the worst start of the exact search', 1e-5); }
  close(end(W.newton(bowl(100), [3, -2], 1, 1)), [0, 0], 'Newton on a bowl', 1e-6);
  close(W.newton((x) => Math.sqrt(1 + x * x), [0.5], 1, 1).path[1], [-0.125], 'x -> -x^3', 1e-6);
  close(end(W.conjugate((x, y) => 2 * x * x + x * y + 1.5 * y * y - x - 2 * y, [3, 3], 2)), [1 / 11, 7 / 11], 'conjugate gradients: two steps', 1e-4);
  close(end(W.bfgs((x, y) => (1 - x) ** 2 + 100 * (y - x * x) ** 2, [-1.2, 1], 60)), [1, 1], 'BFGS in the banana', 1e-4);
  const steps = (r, f, share) => r.path.findIndex((p) => Math.sqrt(f(...p)) <= share * Math.sqrt(f(...r.path[0])));
  assert.equal(steps(W.descend(bowl(100), [1, 0.01], 2 / 101, 1000), bowl(100), 1e-6), 691);
  const ball = steps(W.heavy(bowl(100), [1, 0.01], 4 / 121, 81 / 121, 200), bowl(100), 1e-6); assert.ok(ball > 69 && ball < 100, `${ball}`);
  assert.equal(W.descend(bowl(10), [1, 1], 0.3, 100).lost, true);
  assert.deepEqual(W.armijo((x) => x * x, [1], [-2], 4), [4, 2, 1, 0.5]);
  close(value('eigenvalues((5x^2 + 6x y + 5y^2)/2, (0, 0))'), [2, 8], 'eigenvalues'); close(value('kappa((5x^2 + 6x y + 5y^2)/2, (1, 2))'), 4, 'kappa');
  close(value('f(x) = |x - 1| + 2|x - 4|', 'argmin(f)'), 4, 'one variable, a corner'); close(value('f(x) = x^4 - 4x^2 + x', 'argmin(f)'), -1.47299, 'the deeper pit', 1e-5);
  assert.equal(last('u(x) = |x|', 'support(u, 0, 0.5)').shape.below, true); assert.equal(last('u(x) = |x|', 'support(u, 1, 0.5)').shape.below, false);
  close(last('u(x) = x^2', 'weigh(u, (-1, 3), (1, 3))').shape.center, [2, 7], 'center of mass');
});

test('conditions: projection, forces, corners, prices, the barrier', () => {
  close(value('slideafter((x - 3)^2 + (y - 2)^2, x + y - 3, (-1, 0), 0.2, 60)'), [2, 1], 'descent with projection', 1e-6);
  close(value('slideafter(x^2 + y^2, (3 - x - y, 1 - x), (4, 4), 0.2, 60)'), [1.5, 1.5], 'onto a corner region', 1e-6);
  close(value('multipliers((x - 3)^2 + (y - 2)^2, (x - 1, x + y - 2))'), [2, 2], 'two borders', 1e-5); close(value('multipliers(-3x - 2y, (x + y - 4, x + 3y - 9, x - 3, -x, -y))'), [2, 0, 1, 0, 0], 'prices of a linear program', 1e-5);
  close(value('multipliers((x - 3)^2 + (y - 2)^2, x + y - 9)'), 0, 'a border that does not matter');
  const walk = last('simplex(-3x - 2y, (x + y - 4, x + 3y - 9, x - 3, -x, -y), (0, 0))').shape; assert.equal(walk.corners.length, 5); close(walk.path.at(-1), [3, 1], 'the best corner', 1e-6);
  close(value('bestprice(x^2 + y^2, 2 - x - y)'), 2, 'the best price', 1e-3); close([0, 1, 2, 3].map((m) => value(`dualvalue(x^2 + y^2, 2 - x - y, ${m})`)), [0, 1.5, 2, 1.5], 'the dual function', 1e-6);
  const gap = last('f(x, y) = x^4 - 8x^2 + 3x + y^2', 'dual(f, x, 1)').shape.all; assert.ok(gap.primal > -30 && gap.best <= gap.primal + 1e-9);
  close(value('center(x + 0*y + y^2, 1 - x, 20)'), [1.05, 0], 'the barrier: 1 + 1/t', 1e-6);
  const w = last('central(-3x - 2y, (x + y - 4, x + 3y - 9, x - 3, -x, -y), 1000)').shape; assert.ok(-3 * w.way.at(-1).p[0] - 2 * w.way.at(-1).p[1] + 11 <= 5 / 1000 + 1e-9);
});

test('corners: supporting slopes, the proximal step, sparse solutions', () => {
  const fan = last('u(x) = |x - 1| + 2|x - 4|', 'fan(u, 4)').shape; close([fan.left, fan.right], [-1, 3], 'slopes at a corner', 1e-3);
  close([value('u(x) = |x|', 'prox(u, 3, 1)'), value('u(x) = |x|', 'prox(u, 0.6, 1)'), value('u(x) = x^2/2', 'prox(u, 6, 2)')], [2, 0, 2], 'proximal points', 1e-6);
  close(value('soft((3, -0.4, -2), 0.5)'), [2.5, 0, -1.5], 'soft threshold');
  const f = 'f(x, y) = ((x - 3)^2 + (y - 1)^2)/2'; close([0.5, 1, 2.5, 4].map((l) => value(f, `lassopoint(f, ${l})`)).flat(), [2.5, 0.5, 2, 0, 0.5, 0, 0, 0], 'separate weights', 1e-6);
  close(last(f, 'ista(f, 1, (0, 3), 0.5, 80)').shape.path.at(-1), [2, 0], 'the proximal descent', 1e-6);
  const wide = 'f(x, y) = (x^2 + 30y^2)/2 - 3x', end = (row) => { const { f: g, path } = last(wide, row).shape; return g(...path.at(-1)); }; assert.ok(end('fista(f, 1, (-2, 2), 1/30, 60)') < end('ista(f, 1, (-2, 2), 1/30, 60)'));
  const { path } = last('u(x) = |x|', 'descend(u, 1.03, 0.1, 60)').shape; assert.ok(path.slice(-6).every(([x]) => Math.abs(x) < 0.11) && Math.abs(path.at(-1)[0]) > 0.01); assert.ok(Math.abs(last('u(x) = |x|', 'melt(u, 1.03, 0.5, 900)').shape.path.at(-1)[0]) < 0.02);
});

test('noise: the same seed, the spread near the bottom, steps of their own', () => {
  const ends = last('cloud((x^2 + y^2)/2, (3, 0), 0.1, 1, 200, 300)').shape.all.map((w) => w.at(-1)[0]), mid = ends.reduce((a, b) => a + b) / 300, v = ends.reduce((s, x) => s + (x - mid) ** 2, 0) / 300;
  assert.ok(Math.abs(v - 1 / 19) < 0.012 && Math.abs(mid) < 0.05, `${v}, ${mid}`); close(value('spread(0.1, 1, 1)'), 1 / 19, 'the formula');
  const path = (row) => last(row).shape.path; assert.deepEqual(path('sgd(x^2 + y^2, (1, 2), 0.1, 1, 9, 5)'), path('sgd(x^2 + y^2, (1, 2), 0.1, 1, 9, 5)')); assert.notDeepEqual(path('sgd(x^2 + y^2, (1, 2), 0.1, 1, 9, 5)'), path('sgd(x^2 + y^2, (1, 2), 0.1, 1, 9, 6)'));
  close(path('sgd(x^2 + y^2, (1, 2), 0.1, 0, 3, 1)').at(-1), [0.512, 1.024], 'without noise', 1e-6);
  for (const k of [1, 1000]) close(path(`adam(${k}(x^2 + 50y^2), (-3, 1), 0.1, 1)`)[1], [-2.9, 0.9], 'the first step of Adam', 1e-5);
  close(path('adagrad(3x + 4y, (0, 0), 0.5, 2)').at(-1), [-0.5 - 0.5 / Math.SQRT2, -0.5 - 0.5 / Math.SQRT2], 'AdaGrad', 1e-6);
  const D = 'D = [0, 1; 1, 2; 2, 4; 3, 4; 4, 7]'; close(last(D, 'votes(D, (1, 1))').shape.whole, value(D, 'grad(miss(D, (x, y)), (1, 1))').map((x) => -x), 'the mean pull is minus the gradient', 1e-5);
  close(last(D, 'learn(D, (0, 0), 0.02, 5, 1, 1)').shape.path[1], value(D, 'after(miss(D, (x, y)), (0, 0), 0.02, 1)'), 'the full batch is the plain descent', 1e-6);
});

test('a network: the graph of operations and a chain of layers', () => {
  const graph = (...rows) => { const { items, byName } = scene(rows), it = items.at(-1), row = byName.get('f'); return tapeOf(row.ast, row.vars, it.shape.p, byName); };
  { const { list, end, depth } = graph('f(x, y) = (x + y) y', 'tape(f, (2, 1))'); assert.equal(list.length, 4); assert.equal(depth, 2); close([list[end].value, list[0].back, list[1].back], [3, 1, 4], '(x + y) y'); }
  for (const [f, p] of [['(x y - 3)^2 + x^2/2', '(1, 2)'], ['exp(x)/(1 + exp(x)) + ln(y) sqrt(y)', '(0.4, 2)'], ['|x - 2y| sin(x y) - cos(y)^3', '(1, 0.3)'], ['tanh(2x + y) - 3/x', '(0.5, -0.2)'], ['-(x + y)^2 + xy', '(1, 2)']]) {
    const { list } = graph(`f(x, y) = ${f}`, `tape(f, ${p})`), { slopes } = last(`f(x, y) = ${f}`, `tape(f, ${p})`).shape; close([list[0].back, list[1].back], slopes, f, 1e-5);
  }
  { const { list } = graph('s(t) = 1/(1 + exp(-t))', 'c = 2', 'f(w, b) = (s(c w + b) - 1)^2', 'tape(f, (1, -1))'); assert.deepEqual(list.map((n) => n.label), ['w', 'b', '2 ×', '+', 's', '− 1', '( )²']); }
  const slopes = (u, how, n, a) => last(`u(x) = ${u}`, `${how}(u, ${n}, ${a}, 1)`).shape;
  assert.ok(slopes('1/(1 + exp(-x))', 'deep', 10, 1).slopes[0] < 4 ** -9); assert.ok(slopes('tanh(x)', 'deep', 30, 0.5).slopes[0] < 1e-6); assert.ok(slopes('tanh(x)', 'deep', 30, 1).slopes[0] > 0.02); assert.ok(slopes('max(x, 0)', 'deep', 30, 3).slopes[0] > 1e6);
  { const { sizes, slopes: g } = slopes('0.5x', 'deep', 1, 2); assert.equal(sizes.length, 2); assert.equal(g.at(-1), 1); }
  assert.ok(slopes('tanh(x)', 'deepskip', 30, 0.2).slopes[0] > 0.5);
});

test('what the audit has found: flat directions, tiny regions, far bottoms, big prices, a page that must not hang', () => {
  close(value('b = 0', 'f(x, y) = (x - 1)^2 + b y^2', 'argmin(f)'), 1, 'no y in the function'); assert.equal(error('b = 0', 'f(x, y) = (x - 1)^2 + b y^2', 'lowest(f)'), undefined);
  for (const r of [0.2, 0.05, 0.01]) close(value(`argmin(x + y, (x - 0.5)^2 + (y - 0.5)^2 - ${r}^2)`), [0.5 - r / Math.SQRT2, 0.5 - r / Math.SQRT2], `a circle of radius ${r}`, 1e-4);
  close(value('nearest((x - 0.5)^2 + (y - 0.5)^2 - 0.01, (0.5, 3))'), [0.5, 0.6], 'the nearest point of a small circle', 1e-4); close(value('center(x, (x - 0.5)^2 + (y - 0.5)^2 - 0.01, 1e4)')[0], 0.4, 'a barrier in a small circle', 1e-3);
  assert.match(error('argmin(x + y, x^2 + y^2 + 1)'), /допустимой/); assert.match(error('argmin((x - 30)^2 + (y - 3)^2)'), /дна не видно/); assert.match(error('argmin(x^2 + y^2, 40 - x - 3y)'), /дна не видно/);
  close(value('bestprice(100x^2 + 100y^2, 6 - x - y)'), 600, 'a price above five hundred', 1e-2); close(value('lassopoint(x^4 + y^4 - 3x, 1)'), [(2 / 4) ** (1 / 3), 0], 'the lasso of a function that is flat at zero', 1e-3);
  assert.match(error('central(x, (1 - x, x - 3, y^2 - 1), 0)'), /больше нуля/);
  const { fn } = last('m(c, d) = bestprice(x^2 + y^2, c - x - y) + d'), start = performance.now(); for (let k = 0; k < 400; k++) fn(1 + k / 100, 0); assert.ok(performance.now() - start < 5000, 'a graph of prices');
});
