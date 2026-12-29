// The mode "Layers": the way back against differences, training, the bends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';
import { backward, forward, network, valueOf } from '../subjects/layers/net.js';

const { last, close, scene, subject } = harness('layers'), value = (...rows) => last(...rows).value;

test('a sum of bends and its pieces', () => {
  const tent = 'f = shallow(0, (1, 0, 1), (1, -1, -2), (1, -2, 1))';
  for (const [x, y] of [[-1, 0], [0.5, 0.5], [1, 1], [1.5, 0.5], [3, 0]]) close(value(tent, `value(f, ${x})`), y, `x = ${x}`);
  assert.equal(value(tent, 'parts(f)'), 4);
  assert.equal(value('f = shallow(0, (1, 0, 1), (-1, 0, -1))', 'parts(f)'), 1, 'two halves of one straight line');
  assert.equal(value('f = shallow(0, (1, 0, 0), (0, 1, 1))', 'parts(f)'), 1);
});

test('the way back agrees with differences, for two hidden layers too', () => {
  const W = [[[1, -0.5], [0.3, 0.8], [-0.7, 0.4]], [[0.5, -1, 0.7], [1.1, 0.2, -0.3]], [[1.5, -0.8]]], b = [[0.1, -0.2, 0.9], [0.3, 0.1], [-0.4]], x = [0.6, 0.9], y = 2;
  const cost = (w, c, at) => (forward({ W: w, b: c }, at).a.at(-1)[0] - y) ** 2, run = forward({ W, b }, x), { dz, da } = backward({ W, b }, run, [2 * (run.a.at(-1)[0] - y)]), h = 1e-6;
  x.forEach((_, j) => close(da[0][j], (cost(W, b, x.map((v, i) => v + h * (i === j))) - cost(W, b, x.map((v, i) => v - h * (i === j)))) / (2 * h), `input ${j}`, 1e-5));
  W.forEach((w, k) => w.forEach((row, i) => row.forEach((_, j) => {
    const moved = (d) => W.map((u, p) => u.map((r, q) => r.map((v, s) => (p === k && q === i && s === j ? v + d : v))));
    close(dz[k + 1][i] * run.a[k][j], (cost(moved(h), b, x) - cost(moved(-h), b, x)) / (2 * h), `W${k}[${i}][${j}]`, 1e-5);
  })));
});

test('training lowers the loss and is the same in any order of asking', () => {
  const D = 'D = points((-3, -1), (-2, 1), (-1, 1.5), (0, 0), (1, -1), (2, 0), (3, 2))', at = (n) => value(D, `loss(trained(start(8), D, ${n}), D)`);
  const [late, early] = [at(2000), at(100)];
  assert.ok(late < 0.01 && early > late && at(0) > early, `${at(0)} ${early} ${late}`);
  close(at(100), early, 'again', 1e-12);
  const from = performance.now();
  value(D, 'loss(trained(start(20, 7), D, 2000), D)');
  assert.ok(performance.now() - from < 400);
});

test('any points are passed: slopes change at them', () => {
  const f = 'f = shallow(1, (1, 0, 2), (1, -1, -3), (1, -2, 2))';
  for (const [x, y] of [[0, 1], [1, 3], [2, 2], [4, 4]]) close(value(f, `value(f, ${x})`), y, `x = ${x}`);
});

test('mistakes are told', () => {
  for (const [row, words] of [['graph(3)', /сеть/], ['wires(shallow(0, (1, 0, 1)), (1, 2, 3))', /вход/], ['start(2.5)', /целое/], ['loss(shallow(0, (1, 0, 1)), 3)', /точки/]]) assert.match(scene([row]).items[0].error, words, row);
  assert.ok(Number.isFinite(valueOf(network([[[1]], [[1]]], [[0], [0]]).net, 5)));
});

const FOLD = 't = shallow(0, (1, 0, 2), (1, -0.5, -4))';
test('networks one after another: folds, kinks of deep networks, the parabola', () => {
  for (const n of [1, 3, 6]) { assert.equal(value(FOLD, `parts(times(t, ${n}))`), n === 1 ? 3 : 2 ** n + 2, 'with the tails'); for (const x of [0.1, 0.37, 0.8]) { let y = x; for (let k = 0; k < n; k++) y = y < 0.5 ? 2 * y : 2 - 2 * y; close(value(FOLD, `value(times(t, ${n}), ${x})`), y, `${n} folds at ${x}`); } }
  for (const n of [1, 4, 8]) { close(value(`worst(x^2, parabola(${n}))`), 4 ** -(n + 1), `parabola ${n}`, 1e-12); close(value(`worst(x^2, broken(x^2, ${2 ** n}))`), 4 ** -(n + 1), `broken ${n}`, 1e-12); assert.equal(value(`parabola(${n})`).length, 12 * n - 2); }
  const g = 'g = shallow(0.1, (1, 0.2, 1), (1, -0.6, -4))';
  for (const x of [0.2, 0.55, 0.9]) close(value(FOLD, g, `value(then(t, g), ${x})`), value(FOLD, g, `value(g, value(t, ${x}))`), 'then');
  assert.equal(value('f = deep((1, 6, 6, 1), 4)', 'f').net.sizes.length, 4);
});

test('two inputs: pieces of the plane', () => {
  for (const [f, n] of [['(1, 0, -1, 1), (0, 1, 1, 1), (1, 1, 1, 1), (1, -1, 0.5, 1)', 11], ['(1, 0, -1, 1), (0, 1, 1, 1), (1, 1, 0, 1), (1, -1, 0.5, 1)', 10], ['(1, 0, -1, 1), (1, 0, 0, 1), (1, 0, 1, 1), (0, 1, 0, 1)', 8], ['(1, 0, 0, 1), (-1, 0, 0, 1)', 2]]) assert.equal(value(`parts(sheet(0, ${f}))`), n, f);
  close(value('value(sheet(0, (1, 0, 0, 1), (0, 1, 0, 1), (1, 1, -1, -2)), (0.25, 0.25))'), 0.5, 'a point');
});

test('training any network: kept steps give the same as a run from the beginning', () => {
  const D = 'D = rings(40)', at = (n, k) => value(D, `trained(deep((2, 5, 4, 1), ${k}), D, ${n})`);
  const straight = at(137, 5); at(400, 6); at(63, 6); const again = at(137, 6);
  assert.deepEqual([...at(137, 5)], [...straight]);
  assert.deepEqual([...at(137, 6)], [...again]);
  assert.ok(value(D, 'loss(trained(deep((2, 6, 1), 1), D, 1000), D)') < 0.05);
});

test('what does not fit or takes too long is refused in words', () => {
  for (const [row, words] of [['pool(eye(1), 4)', /помещается/], ['average(eye(1), 4)', /помещается/], ['silent(start(3), 3)', /точки/], ['stretch(stretch(stretch(pic(1), 8), 8), 8)', /долгий/], ['slide(stretch(pic(1), 8), stretch(stretch(pic(1), 8), 2), 1, 20)', /долгий/], ['trained(deep((2, 32, 32, 32, 32, 32, 1), 1), rings(300), 5000)', /долгий/], ['regions(deep((2, 32, 32, 32, 32, 32, 32, 1), 1))', /долгий/], ['audit(deep((1, 32, 32, 32, 1), 1), noisy(60, 1))', /долгий/], ['crew((1, 32, 32, 1), noisy(60, 0.4), 5000, 20)', /долгий/]]) assert.match(scene([row]).items[0].error ?? '', words, row);
});

test('units with a common line', () => { for (const [f, n] of [['(1, 0, 0, 1), (-1, 0, 0, -1)', 1], ['(1, 0, 0, 1), (-1, 0, 0, 1)', 2], ['(1, 0, 0, 1), (2, 0, 0, -0.5), (0, 1, 0, 1)', 2]]) assert.equal(value(`parts(sheet(0, ${f}))`), n, f); });

test('a hurry gives a rough answer and leaves the exact one as it was', () => {
  const rows = ['D = noisy(20, 0.3)', 'loss(trained(deep((1, 12, 12, 1), 3), D, 2000), D)'];
  subject.hasten(true); const rough = value(...rows); subject.hasten(false); const exact = value(...rows);
  assert.notEqual(rough, exact); assert.equal(value(rows[0], rows[1]), exact);
});
