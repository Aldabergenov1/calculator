// Learning: numbers known by hand, the perceptron on the four points of the lesson, thrown samples that depend on the seed alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';
import { isHidden } from '../engine/values.js';
import { across, current } from '../subjects/learn/sample.js';
import { subject as learn } from '../subjects/learn/subject.js';
import { proof, train } from '../subjects/learn/perceptron.js';

const { last, scene, close } = harness('learn'), value = (...rows) => last(...rows).value, refuses = (rows, why) => assert.match(scene(rows).items.at(-1).error ?? '', why, rows.at(-1));
const FOUR = 'D = data(yes((2, 1), (0, 3)), no((3, 0), (1, -1)))';

test('a sample is typed as points or as a table', () => {
  assert.deepEqual(value('a = (2, 1)', 'data(yes(a, (0, 3)), no((3, 0)))').m, [[2, 1, 1], [0, 3, 1], [3, 0, -1]]);
  assert.deepEqual(value('[2, 1, 1; 3, 0, -1]').m, value('data(yes((2, 1)), no((3, 0)))').m);
  refuses(['D = [1, 2, 3; 4, 5, 6]', 'Ein((0, 1, 1), D)'], /двумя классами/);
});

test('a line, its score and its errors', () => {
  const w = value('through((0, 0), (1, 1))'); // the left side of the way is up
  assert.deepEqual(w, [0, -1, 1]);
  close(value('g = through((0, -1), (2, 3))', '(score(g, (0, -1)), score(g, (2, 3)))'), [0, 0], 'points of the line');
  assert.ok(value('score(through((0, 0), (1, 0)), (0, 1))') > 0);
  assert.equal(value(FOUR, 'wrong((0, 0, 1), D)'), 1); // y = 0 is not an answer
  assert.equal(value(FOUR, 'Ein((0, 0, 0), D)'), 1);
  assert.equal(value(FOUR, 'Ein((1, -1, 2), D)'), 0);
  refuses(['through((1, 1), (1, 1))'], /разные/); refuses(['side((1, 2))'], /три веса/);
});

test('the error in the world is an area', () => {
  close(value('Eout((0, 1, 0), (0, 0, 1))'), 0.5, 'perpendicular lines');
  close(value('Eout((0, 1, 0), (0, -1, 0))'), 1, 'opposite answers'); close(value('Eout((1, 2, 3), (2, 4, 6))'), 0, 'the same line');
  close(value('Eout((0, 1, 0), (-1, 1, 0))'), 1 / 8, 'a strip of the width 1'); close(value('Eout((0, 1, 0), (0, 1, -1))'), 1 / 8 + 1 / 8, 'two triangles');
  close(value('Eout((0, 1, 0), (-1, 1, 0), 0.1)'), 0.9 / 8 + 0.1 * 7 / 8, 'with noise');
  close(value('Eout((0, 1, 0), (-1, 1, 0), 0.5)'), 0.5, 'a coin'); close(value('Eout((0, 0, 0), (0, 1, 0))'), 1, 'no weights');
});

test('the perceptron on four points', () => {
  const D = value(FOUR), { path, done } = train(D);
  assert.deepEqual([path.length - 1, path.at(-1), done], [7, [1, -1, 4], true]);
  assert.equal(value(FOUR, 'corrections(D)'), 7); assert.deepEqual(value(FOUR, 'perceptron(D, 1)'), [1, 2, 1]); assert.deepEqual(value(FOUR, 'perceptron(D, 50)'), [1, -1, 4]);
  const bound = proof(D, [1, -1, 2]);
  close(bound.rho, 1, 'ρ'); close(bound.most, 60, 'R² = 10, |f|² = 6');
  path.forEach((w, t) => { const along = w[0] - w[1] + 2 * w[2]; assert.ok(along >= t * bound.rho - 1e-9 && along <= bound.radius * bound.size * Math.sqrt(t) + 1e-9); });
  const cross = 'D = data(yes((1, 1), (-1, -1)), no((1, -1), (-1, 1)))';
  refuses([cross, 'corrections(D)'], /не закончил/); refuses([FOUR, 'race(D, (0, 0, 1))'], /сама ошибается/);
});

test('thrown samples: the seed decides, a longer sample continues a shorter one', () => {
  const at = (rows, seed) => current(value(...rows), { seed }), f = 'f = (0.5, 1, -1)';
  assert.ok(isHidden(value(f, 'D = classes(20, f)')));
  const [a, b] = [at([f, 'D = classes(20, f)'], 3), at([f, 'D = classes(50, f)'], 3)];
  assert.deepEqual(a.m, b.m.slice(0, 20)); assert.notDeepEqual(a.m, at([f, 'D = classes(20, f)'], 4).m);
  assert.ok(b.m.every(([x, y, answer]) => Math.abs(x) <= 4 && Math.abs(y) <= 4 && answer === (0.5 + x - y > 0 ? 1 : -1)));
  const rows = [f, 'D = classes(20, f)', 'g = perceptron(D, 3000)'], errors = across(value(...rows, 'Ein(g, D)'), {}, 50);
  assert.ok(errors.every((e) => e === 0));
  const mean = (row) => across(value(f, row), {}, 400).reduce((s, x) => s + x, 0) / 400;
  assert.ok(Math.abs(mean('Ein(f, classes(50, f, 0.1))') - 0.1) < 0.01, 'noise is the error of the best rule');
  assert.ok(Math.abs(mean('Ein((0, 1, 0), classes(50, f))') - value(f, 'Eout((0, 1, 0), f)')) < 0.01, 'the error on a sample is around the error in the world');
  refuses([f, 'classes(0, f)'], /целое/); refuses(['classes(20, classes(5, (0, 1, 1)))'], /числами/);
});

const mean = (n, ...rows) => across(value(...rows), {}, n).reduce((s, x) => s + x, 0) / n;

test('regression: a fit by hand, two errors and the number of weights', () => {
  const five = 'D = [-2, 4; -1, 3; 0, 0; 1, 0; 2, 8]';
  close(value(five, 'poly(D, 2)'), [0, 0.5, 1.5], 'parabola', 1e-9); close(value(five, 'value(poly(D, 4), 3)'), 29, 'through all five', 1e-9); close(value(five, 'Ein(poly(D, 4), D)'), 0, 'no misses', 1e-9);
  refuses([five, 'poly(D, 5)'], /Данных мало/);
  close(value('Eworld(x^2, (1, 0), 0.5)'), 0.25 + 256 / 5 - 2 * 16 / 3 + 1, 'an integral by hand', 1e-8);
  const rows = ['D = around(1 + x/2, 20, 1)', 'c = poly(D, 4)'];
  assert.ok(Math.abs(mean(600, ...rows, 'Ein(c, D)') - 0.75) < 0.03); assert.ok(Math.abs(mean(600, ...rows, 'Eagain(1 + x/2, c, D, 1)') - 1.25) < 0.03);
});

test('logistic regression: slope, minimum, separable points', () => {
  close(value('slope((0, 0), [-1, 0; 1, 1; 2, 1])'), [-1 / 6, -2 / 3], 'by hand'); refuses(['logistic([-1, 0; 1, 1; 2, 1])'], /разделимы/);
  const Q = 'Q = [-2, 0; -1, 0; 0, 1; 1, 0; 2, 1]';
  close(value(Q, 'slope(logistic(Q), Q)'), [0, 0], 'the slope at the minimum', 1e-8); close(value(Q, 'downhill(Q, 5000, 1)'), value(Q, 'logistic(Q)'), 'descent comes there too', 1e-6);
  close(value('prob((0, 1, 1), (1, 1))'), 1 / (1 + Math.exp(-2)), 'probability');
  const ring = 'D = data(yes((2, 0), (0, 2), (-2, 0), (0, -2), (1, 1)), no((0, 0), (0.5, 0), (0, 0.5), (1.2, 1)))'; assert.equal(value(ring, 'squares(D, 2)').length, 6);
});

test('losses are above the error 0/1', () => {
  const { shape } = last('losses(-1)'); assert.equal(shape.m, -1);
  const said = harness('learn').subject.describe(last('losses(-1)'), null, {}).join(' '); for (const part of ['2', '4', '1.895']) assert.ok(said.includes(part), said);
});

test('boundaries of the second degree', () => {
  assert.ok(Math.abs(value('Eout((-4, 0, 0, 1, 0, 1), (1, 0, 0))') - Math.PI / 16) < 1e-3); assert.equal(value('score((-4, 0, 0, 1, 0, 1), (1, 1))'), -2);
  const xor = 'D = data(yes((1, 0), (0, 1)), no((0, 0), (1, 1)))'; assert.equal(value(xor, 'wrong(perceptron(D, 3000, 2), D)'), 0);
  assert.equal(value('D = data(yes((2, 1), (0, 3), (2, -1)), no((3, 0), (1, -1)))', 'wrong(pocket(D, 50), D)'), 1);
});

test('many classes and generalized linear models', () => {
  close(value('softmax((2, 1, 0))'), [0.6652409558, 0.2447284711, 0.0900305732], 'shares', 1e-8);
  const three = 'T = data(kind(1, (2, 1), (3, 1)), kind(2, (-2, 1), (-3, 2)), kind(3, (0, -2), (0, -3)))'; assert.equal(value(three, 'misses(multi(T), T)'), 0);
  assert.deepEqual(value('pull(3, (0, 0), [0, 0; 1, 2; 2, 7])'), [6, 13]);
  const P = 'P = [0, 0; 1, 2; 2, 7]'; close(value(P, 'glm(1, P)'), value(P, 'poly(P, 1)'), 'the normal law is least squares', 1e-9); close(value(P, 'pull(3, glm(3, P), P)'), [0, 0], 'no pull at the best weights', 1e-7);
  const Q = 'Q = [-2, 0; -1, 0; 0, 1; 1, 0; 2, 1]'; close(value(Q, 'glm(2, Q)'), value(Q, 'logistic(Q)'), 'a coin is logistic regression', 1e-7);
  const m = mean(300, 'Ein(1, counts(1, 50))'); assert.ok(Math.abs(m - 1) < 0.05, `the variance of a counter with the mean 1: ${m}`);
});

test('colorings: counts of points by hand and growth functions', () => {
  assert.equal(value('colorings(3, (0, 0), (1, 0), (0, 1))'), 8); assert.equal(value('colorings(3, (0, 0), (1, 0), (2, 0))'), 6); // three points on a line
  for (const four of ['(0, 0), (1, 0), (0, 1), (1, 1.1)', '(0, 0), (4, 0), (0, 4), (1, 1.2)']) assert.equal(value(`colorings(3, ${four})`), 14);
  assert.equal(value('colorings(3, (0, 3), (3, 1), (2, -2), (-2, -2), (-3, 1))'), 22); assert.equal(value('growth(3, 5)'), 22);
  assert.equal(value('colorings(1, (0, 0), (1, 0), (2, 0), (3, 0))'), 5); assert.equal(value('colorings(2, (0, 0), (1, 0), (2, 0), (3, 0))'), 11); assert.equal(value('growth(2, 10)'), 56);
  assert.equal(value('colorings(4, (0, 2), (2, 0), (0, -2), (-2, 0))'), 16); assert.equal(value('colorings(4, (0, 2), (2, 0), (0, -2), (-2, 0), (0, 0))'), 16 + 5); // all with the middle point in, and with it out only the empty one and the single points
  assert.equal(value('colorings(5, (0, 3), (3, 1), (2, -2), (-2, -2), (-3, 1))'), 32); refuses(['growth(4, 3)'], /прямоугольник/); refuses(['colorings(3, (0, 0), (0, 0))'], /разными/);
  assert.equal(value('sauer(10, 2)'), 56); assert.equal(last('longest(4, 3)').shape.list.length, 11);
});

test('the bound of Vapnik and Chervonenkis', () => {
  close(value('vcbar(100, 1, 0.1)'), Math.sqrt(0.08 * Math.log(8040)), 'a hundred examples', 1e-9); assert.ok(Math.abs(value('vcneed(3, 0.1, 0.1)') - 29300) < 30);
});

test('bias and variance: two points of a parabola', () => {
  const by = (k) => harness('learn').subject.describe(last('f(x) = x^2/16', 'D = around(f, 2, 0)', `swarm(f, poly(D, ${k}))`), null, {}).join(' ').replaceAll('−', '-').match(/\d+\.?\d*/g).map(Number);
  const [b0, v0] = by(0), [b1, v1] = by(1); // by hand: 4/45 and 2/45 for a constant, 1/5 and 1/3 for a line
  for (const [x, y] of [[b0, 4 / 45], [v0, 2 / 45], [b1, 1 / 5], [v1, 1 / 3]]) assert.ok(Math.abs(x - y) < 0.025, `${x} ${y}`);
});

test('learning curves: exact means', () => {
  const at = (n) => last(`school(1 + x/2, 4, 1, ${n})`).shape.here; close(at(20).inside, 0.75, 'on the sample', 1e-9); assert.ok(at(20).outside > 1.25 && at(20).outside < 1.45); assert.ok(at(1000).outside < 1.01);
  const bent = last('school(x^2/16, 1, 0, 1000)').shape.here; assert.ok(Math.abs(bent.outside - 4 / 45) < 1e-3, 'a line never learns a parabola');
});

test('functions that agree with the examples', () => {
  const { shape } = last('worlds((0, 1, 1, 0, 1, 0, 0, 1), 5, (0, 1, 1, 0, 1, 1, 1, 1))');
  assert.deepEqual([shape.count, [...shape.hits].sort()], [8, [0, 1, 1, 1, 2, 2, 2, 3]]);
  refuses(['worlds((0, 1, 2, 0), 2, (0, 1, 1, 0))'], /нулей/); refuses(['worlds((0, 1, 1, 0), 9, (0, 1, 1, 0))'], /целое/);
});

test('a threshold and the price of errors', () => {
  close(value('risk(0.5, 1)'), 0.5, 'a coin'); close(value('risk((x + 4)/8, 0)'), 0.25, 'two triangles', 1e-5);
  const best = (a, b) => { let least = Infinity, t = 0; for (let k = -40; k <= 40; k++) { const r = value(`risk((x + 4)/8, ${k / 10}, ${a}, ${b})`); if (r < least) [least, t] = [r, k / 10]; } return t; };
  assert.equal(best(1, 1), 0); assert.equal(best(1, 3), -2); assert.equal(best(3, 1), 2); // p = a/(a + b)
  refuses(['choice(x, 0)'], /от 0 до 1/); refuses(['choice(0.5, 0, -1, 1)'], /отрицательной/);
});

test('penalties: one weight by hand, two weights, what is left of them', () => {
  const P = 'P = [-4, -3; 0, 0; 4, 3]'; // the feature x/4 is −1, 0, 1: the weight is 6/(2 + λ) with squares and (6 − λ/2)/2 with absolute values
  close(value(P, 'dot(ridge(P, 1, 1), (0, 4))'), 2); close(value(P, 'dot(lasso(P, 1, 4), (0, 4))'), 2, 'absolute values', 1e-7); close(value(P, 'dot(lasso(P, 1, 12), (0, 4))'), 0, 'gone', 1e-7);
  close(value(P, 'freedom(P, 1, 1)'), 1 + 2 / 3); close(value(P, 'freedom(P, 1, 0)'), 2); close(value(P, 'dot(early(P, 1, 500), (0, 4))'), 3, 'long enough', 1e-6);
  close(value('shrunk((2, 1), (1, 2), 1, 1)'), [1.5, 0.75]); close(value('shrunk((2, 1), (1, 2), 1, 2)'), [1, 2 / 3]); close(value('shrunk((0.4, -3), (1, 1), 1, 1)'), [0, -2.5]);
  const R = 'R = [-3, 1; -1, 2; 0, -1; 2, 0.5; 3, 3]', at = (w, l, q) => { const rows = [[-3, 1], [-1, 2], [0, -1], [2, 0.5], [3, 3]]; return rows.reduce((s, [x, y]) => s + (w[0] + w[1] * x + w[2] * x * x - y) ** 2, 0) + l * (Math.abs(4 * w[1]) ** q + Math.abs(16 * w[2]) ** q); };
  for (const [name, q] of [['ridge', 2], ['lasso', 1]]) { const w = value(R, `${name}(R, 2, 0.7)`), low = at(w, 0.7, q); for (const j of [0, 1, 2]) for (const d of [-0.01, 0.01]) assert.ok(at(w.map((x, i) => x + (i === j ? d : 0)), 0.7, q) >= low - 1e-9, `${name}: the bottom`); }
  refuses(['P = [1, 2; 2, 3]', 'ridge(P, 1, -1)'], /не меньше нуля/); refuses(['valley((1, 1), (1, 1), 1, 3)'], /Степень/);
});

test('parts and cross-validation: five points by hand', () => {
  const P = 'P = [1, 2; 2, 4; 3, 5; 4, 4; 5, 6]'; assert.equal(value(P, 'part(P, 2, 5)').m.length, 1); assert.equal(value(P, 'without(P, 1, 2)').m.length, 2); close(value(P, 'take(P, 2, 3)'), { m: [[2, 4], [3, 5]] });
  const h = [0.6, 0.3, 0.2, 0.3, 0.6]; // the shortcut e/(1 − h)
  const xs = [1, 2, 3, 4, 5], ys = [2, 4, 5, 4, 6], b = xs.reduce((s, x, i) => s + (x - 3) * ys[i], 0) / 10, a = 4.2 - 3 * b; close(value(P, 'Ecv(P, 1, 5)'), xs.reduce((s, x, i) => s + ((ys[i] - a - b * x) / (1 - h[i])) ** 2, 0) / 5);
  close(value(P, 'Ecv(P, 0, 5)'), ys.reduce((s, y) => s + ((y - 4.2) / 0.8) ** 2, 0) / 5); assert.equal(value(P, 'place(Ecv(P, t, 5), 0, 2)'), 1); close(value(P, 'least(Ecv(P, t, 5), 0, 1)'), value(P, 'Ecv(P, 1, 5)'));
  refuses([P, 'Ecv(P, 1, 6)'], /Частей/);
});

test('errors against t, more weights than examples, another world', () => {
  const text = (...rows) => [].concat(harness('learn').subject.describe(last(...rows), null, {})).join(' ');
  assert.match(text('S = around(sin(x), 30, 0.3)', 'outside(Eworld(sin(x), poly(S, t), 0.3), 0, 7)'), /t = [35]/); assert.match(text('inside((t - 2)^2 + 1, 0, 5)'), /t = 2: 1/);
  close(value('P = [-4, 1; 0, 2; 4, 0]', 'Ein(wide(P, 40), P)'), 0, 'no errors', 1e-9); assert.match(text('P = [-4, 1; 0, 2; 4, 0]', 'wide(P, 40)'), /весов 40/);
  const far = value('P = [-4, 1; 0, 2; 4, 0]', 'wide(P, 6)'), near = value('P = [-4, 1; 0, 2; 4, 0]', 'wide(P, 7)'); assert.ok(Math.hypot(...near) <= Math.hypot(...far) + 1e-12, 'with more weights the shortest answer is not longer');
  close(value('P = [0, 0; 1, 1; 2, 0]', 'weigh(1, P, 1)'), value('P = [0, 0; 1, 1; 2, 0]', 'poly(P, 1)')); close(value('P = [0, 0; 1, 1; 2, 0]', 'weigh((x - 2)^2, P, 1)'), [0, 1], 'the last example is not counted', 1e-9);
  assert.ok(+text('peek(40, 200, 5)').match(/выборкам ([\d.]+)/)[1] < 0.25); assert.ok(+text('honest(40, 200, 5)').match(/выборкам ([\d.]+)/)[1] > 0.46);
});

test('the glued page: every name that a module takes from another one is there', async () => {
  const { readdirSync, readFileSync } = await import('node:fs'), root = new URL('../subjects/learn/', import.meta.url), text = (file) => readFileSync(new URL(file, root), 'utf8');
  for (const file of readdirSync(root)) for (const [, list, from] of text(file).matchAll(/^import \{([^}]+)\} from '(.+?)';$/gm)) { // bundle.mjs sees only the first name after "export const"
    const code = text(from); for (const name of list.split(',').map((x) => x.trim().split(' as ')[0])) assert.match(code, new RegExp(`^export (const|function|class) ${name}\\b`, 'm'), `${file}: ${name} from ${from}`);
  }
});

test('a classifier: four parts, order of the scores, calibration, one number in many samples', () => {
  close(value('precision(0.01, 0.9, 0.05)'), 9 / 58.5); close(value('fmeasure(0.5, 1)'), 2 / 3); refuses(['precision(0.1, 0, 0)'], /Никто/);
  const Q = 'Q = [5, 1; 4, 0; 3, 1; 2, 1; 1, 0]'; close(value(Q, 'avgprec(Q)'), (1 + 2 / 3 + 3 / 4) / 3); close(value(Q, 'auc(Q)'), 4 / 6); close(value('Q = [1, 1; 1, 0]', 'auc(Q)'), 0.5, 'equal scores');
  const text = (...rows) => [].concat(harness('learn').subject.describe(last(...rows), null, {})).join(' '); assert.match(text(Q, 'prcurve(Q, 2.5)'), /полнота 0.667, точность 0.667/); assert.match(text(Q, 'prcurve(Q, 9)'), /никто не отмечен/);
  close(value('B = [0, 1; 0, 0; 1, 1; 1, 1]', 'ece(0.5 + x/4, B, 10)'), 0.125); close(value('B = [0, 1; 0, 0; 1, 1; 1, 1]', 'brier(0.5 + x/4, B)'), (0.25 + 0.25 + 2 * 0.0625) / 4);
  close(value('tvalue((0.02, 0.01, 0.03, 0, 0.04))'), 0.02 / (Math.sqrt(0.001 / 4) / Math.sqrt(5)));
  const spread = +text('C = classes(100, (0, 1, 1), 0.1)', 'samples(Ein((0, 1, 1), C))').match(/разброс ([\d.]+)/)[1]; assert.ok(Math.abs(spread - 0.03) < 0.004, `${spread}`); refuses(['samples(0.5)'], /зависит от выборки/);
});

test('neighbours: votes by hand, a line, three classes, many features', () => {
  const D = 'D = data(yes((1, 0), (0, 2), (-1, -1)), no((2, 2), (3, 1)))'; assert.equal(value(D, 'score(knn(D, 3), (2, 1))'), -1); assert.equal(value(D, 'Ein(knn(D, 1), D)'), 0); assert.equal(value(D, 'score(knn(D, 5), (9, 9))'), 1); assert.ok(value(D, 'score(knn(D, 2), (2, 0))') !== 0, 'an even vote');
  close(value('D = [0, 1; 1, 3; 2, 2; 4, 6; 5, 7]', 'value(knn(D, 2), 3)'), 4); assert.equal(value('D = data(kind(1, (0, 0), (1, 0)), kind(2, (5, 5), (5, 4)), kind(3, (-5, 5), (-5, 4)))', 'misses(knn(D, 2), D)'), 0); refuses([D, 'knn(D, 6)'], /Соседей/);
  // the quick choice of the nearest against plain sorting
  const pts = Array.from({ length: 60 }, (_, i) => [Math.sin(i * 7.1) * 4, Math.cos(i * 3.3) * 4, i % 3 ? 1 : -1]), S = `D = [${pts.map((p) => p.map((x) => x.toFixed(6)).join(', ')).join('; ')}]`;
  for (const k of [1, 5, 17, 41]) for (const q of [[0, 0], [2.5, -1], [-3, 3]]) assert.equal(Math.sign(value(S, `score(knn(D, ${k}), (${q}))`)), Math.sign([...pts].sort((a, b) => Math.hypot(a[0] - q[0], a[1] - q[1]) - Math.hypot(b[0] - q[0], b[1] - q[1])).slice(0, k).reduce((s, p) => s + p[2], 0)));
  const mean = (row) => +[].concat(harness('learn').subject.describe(last(row), null, {})).join(' ').match(/выборкам ([\d.]+)/)[1]; assert.ok(mean('nearfar(100, 2)') < 0.1 && mean('nearfar(100, 100)') > 0.7); assert.ok(mean('drowned(100, 2, 5)') < 0.1 && mean('drowned(100, 40, 5)') > 0.25);
});

test('portraits of classes: centers, spreads and shares by hand', () => {
  const square = (x, y) => `(${x + 1}, ${y}), (${x - 1}, ${y}), (${x}, ${y + 1}), (${x}, ${y - 1})`, D = `D = data(yes(${square(2, 0)}), no(${square(-2, 0)}))`; // the spread is 1/2 along both axes
  close(value(D, 'lda(D)'), [0, 8, 0]); close(value(D, 'qda(D)'), [0, 8, 0, 0, 0, 0]); close(value(D, 'naive(D)'), [0, 8, 0, 0, 0, 0]);
  const more = value(`D = data(yes(${square(2, 0)}), no(${square(-2, 0)}, ${square(-2, 0)}))`, 'lda(D)'); close(more, [-Math.log(2), 8, 0]);
  close(value(D.replace('data(', 'data(kind(3, (0, 5), (1, 6), (0, 7)), ').replace('yes(', 'kind(1, ').replace('no(', 'kind(2, '), 'misses(qda(D), D)'), 0);
  refuses(['D = data(yes((0, 0), (1, 1)), no((5, 5), (6, 6)))', 'qda(D)'], /на одной прямой/); refuses(['blobs(9, 0.5, (0, 0), [1, 2; 2, 1], (1, 1), [1, 0; 0, 1])'], /ковариаций/);
  const B = harness('learn').subject.describe(last('E = blobs(4000, 0.25, (1, 2), [1, 0.6; 0.6, 2], (0, 0), [1, 0; 0, 1])'), null, {}); assert.match([B].flat().join(), /\+1: 1000/);
});

test('a tree: the best cut by trying all of them, pruning, numbers', () => {
  close(value('gini((4, 1))'), 0.32); close(value('1 - (bits((4, 1)) + bits((1, 4)))/2'), 1 - (0.2 * Math.log2(5) + 0.8 * Math.log2(1.25)));
  const pts = Array.from({ length: 24 }, (_, i) => [+(Math.sin(i * 5.3) * 4).toFixed(3), +(Math.cos(i * 2.9) * 4).toFixed(3), Math.sin(i * 1.7) > 0.2 ? 1 : -1]), S = `D = [${pts.map((p) => p.join(', ')).join('; ')}]`;
  const cost = (list) => { const n = list.length, a = list.filter((p) => p[2] > 0).length; return n ? n - (a * a + (n - a) ** 2) / n : 0; }, { tree } = value(S, 'tree(D, 1)'); let best = Infinity; for (const j of [0, 1]) for (const p of pts) best = Math.min(best, cost(pts.filter((q) => q[j] < p[j])) + cost(pts.filter((q) => q[j] >= p[j]))); close(tree.low.cost + tree.high.cost, best, 'the cut', 1e-9);
  assert.equal(value(S, 'Ein(tree(D, 12), D)'), 0); const whole = value(S, 'leaves(tree(D, 12))'); assert.equal(value(S, 'leaves(pruned(D, 12, 0))') <= whole, true); assert.equal(value(S, 'leaves(pruned(D, 12, 100))'), 1);
  const paid = (a) => value(S, 'wrong(pruned(D, 12, ' + a + '), D)') + a * value(S, `leaves(pruned(D, 12, ${a}))`); assert.ok(paid(1) <= value(S, 'wrong(tree(D, 2), D)') + value(S, 'leaves(tree(D, 2))') + 1e-9);
  close(value('D = [0, 1; 1, 1; 2, 5; 3, 6]', 'value(tree(D, 1), 0)'), 1); close(value('D = [0, 1; 1, 1; 2, 5; 3, 6]', 'value(tree(D, 1), 9)'), 5.5); refuses(['D = [0, 1; 1, 1]', 'cuts(poly(D, 1))'], /дерево/);
});

test('a forest and boosting: three examples by hand, weights, steps', () => {
  const D = 'D = data(yes((1, 0), (2, 0), (5, 0)), no((3, 0), (4, 0)))'; // the best stump is x < 2.5 and misses the point 5: a fifth
  close(value(D, 'missof(D, 1)'), 0.2); close(value(D, 'powerof(D, 1)'), 0.5 * Math.log(4)); close(value(D, 'missof(D, 2)'), 2 * 0.125, 'the missed one weighs a half now, the others an eighth each'); assert.equal(value(D, 'wrong(adaboost(D, 3), D)'), 0);
  const sum = (n) => value(D, `score(adaboost(D, ${n}), (5, 0))`); assert.ok(sum(1) < 0 && sum(3) > 0);
  const S = 'S = [0, 0; 1, 0; 2, 6; 3, 6]'; close(value(S, 'value(gradboost(S, 1, 0.5, 1), 3)'), 3 + 0.5 * 3); close(value(S, 'value(gradboost(S, 2, 0.5, 1), 3)'), 3 + 1.5 + 0.75); close(value(S, 'value(gradboost(S, 0, 0.5, 1), 3)'), 3);
  assert.equal(value(D, 'score(forest(D, 5, 3, 1), (1, 0))'), value(D, 'score(forest(D, 5, 3, 1), (1, 0))'), 'the same forest every time');
  const mean = (...rows) => +[].concat(harness('learn').subject.describe(last(...rows), null, {})).join(' ').match(/выборкам ([\d.]+)/)[1], W = ['f = (3, 0, 0, -1, 0, -1)', 'C = classes(80, f, 0.1)', 'V = classes(100, f, 0.1)'];
  const [one, wood, out, ada] = ['Ein(tree(C, 8), V)', 'Ein(forest(C, 20, 8, 1), V)', 'oob(C, 20, 8, 1)', 'Ein(adaboost(C, 20), V)'].map((row) => mean(...W, row)); assert.ok(wood < one - 0.02 && Math.abs(out - wood) < 0.05 && ada < one, `${one} ${wood} ${out} ${ada}`);
  // a longer list must not change the shorter model that is already made
  { const S5 = `D = data(yes((-2, 2), (-1, 0.5), (0.5, 1.5), (0, -1), (1, 0.2)), no((2.5, 2), (2, -0.5), (3, -2), (-2.5, -2), (1, -2.5)))`, rows = [S5, 'g = adaboost(D, 1)', 'h = adaboost(D, 9)', '(wrong(g, D), wrong(h, D))']; close(value(...rows), [2, 0]); close(value(S5, 'a = forest(D, 1, 3)', 'b = forest(D, 9, 3)', 'score(a, (1, 0.2)) - score(forest(D, 1, 3), (1, 0.2))'), 0); }
  refuses([D, 'gradboost(D, 5, 2)'], /между 0 и 1/); refuses(['D = data(yes((1, 0)), no((3, 0)))', 'missof(D, 5)'], /не понадобилось/);
});

test('the widest road: two points by hand, the conditions of the dual problem, violations', () => {
  close(value('D = data(no((0, 0)), yes((2, 2)))', 'svm(D)'), [-1, 0.5, 0.5], 'two points', 1e-5); assert.equal(value('D = data(no((0, 0)), yes((2, 2), (5, 5)))', 'supports(D)'), 2);
  const text = (...rows) => [].concat(harness('learn').subject.describe(last(...rows), null, {})).join(' '); assert.match(text('D = data(no((0, 0)), yes((2, 2)))', 'road(D)'), /2.828, опорных точек 2/); assert.match(text('D = data(no((0, 0), (3, 3)), yes((2, 2)))', 'road(D)'), /дороги нет/);
  // ½|w|² + C Σ violations is at its bottom: no small step makes it less
  const pts = Array.from({ length: 30 }, (_, i) => [+(Math.sin(i * 4.7) * 3).toFixed(3), +(Math.cos(i * 1.9) * 3).toFixed(3), Math.sin(i * 4.7) + 0.6 * Math.sin(i * 2.3) > 0 ? 1 : -1]), S = `D = [${pts.map((p) => p.join(', ')).join('; ')}]`, cost = (w) => (w[1] ** 2 + w[2] ** 2) / 2 + 2 * pts.reduce((s, [x, y, c]) => s + Math.max(0, 1 - c * (w[0] + w[1] * x + w[2] * y)), 0), w = value(S, 'svm(D, 2)'), low = cost(w);
  for (const j of [0, 1, 2]) for (const d of [-0.01, 0.01]) assert.ok(cost(w.map((x, i) => x + (i === j ? d : 0))) >= low - 1e-5, `${j} ${d}`); close(value(S, 'slacks(D, 2)'), (low - (w[1] ** 2 + w[2] ** 2) / 2) / 2, 'violations', 1e-4);
  // the kernel (1 + x·z/16)¹ is the plane again, with a price 16 times as high, and a narrow bell remembers everything
  const [a, b] = ['svmpoly(D, 32, 1)', 'svm(D, 2)'].map((m) => value(S, `score(${m}, (1, 2))`)); assert.ok(Math.abs(a - b) < 1e-3, `${a} ${b}`); assert.equal(value(S, 'wrong(svm(D, 1000, 0.3), D)'), 0); refuses(['svm(data(yes((1, 1))), 1)'], /обоих классов/);
});

test('kernels: ridge regression as in the features, a mean with weights', () => {
  close(value('bell((0, 0), (1, 1))'), Math.exp(-1)); close(value('bell(0, 2, 2)'), Math.exp(-0.5));
  close(value('P = [0, 1]', 'value(kridge(P, 1, 1), 0)'), 0.5, 'one example', 1e-6); close(value('P = [0, 1; 2, 5]', 'value(kridge(P, 0.7, 0), 2)'), 5, 'no penalty', 1e-4);
  const q = [0.25, 0.75].map((d) => Math.exp(-d * d / 2)); close(value('P = [0, 0; 1, 4]', 'value(kmean(P, 1), 0.25)'), (4 * q[1]) / (q[0] + q[1])); close(value('P = [0, 0; 1, 4]', 'value(kmean(P, 0.01), 0.4)'), 0); refuses(['P = [0, 0; 1, 4]', 'attend(P, 0, 1)'], /больше нуля/);
});

test('a probability on functions: one example by hand, evidence, crossings of zero, what is not a kernel', () => {
  const P = 'D = points((0, 1))', k = 'exp(-x^2/2)', text = (...rows) => [].concat(harness('learn').subject.describe(last(...rows), null, {})).join(' ');
  close(value(P, `value(gp(${k}, D), 1)`), Math.exp(-0.5), 'the mean', 1e-6); close(value(P, `unsure(gp(${k}, D), 1)`) ** 2, 1 - Math.exp(-1), 'the variance', 1e-6); close(value(P, `value(gp(${k}, D, 1), 0)`), 0.5, 'with noise', 1e-6);
  // two examples: the logarithm of the normal density of two related numbers
  const c = Math.exp(-0.5), a = 1.25, det = a * a - c * c, q = (a * 1 - 2 * c * 2 + a * 4) / det; close(value('D = points((0, 1), (1, 2))', `evidence(${k}, D, 0.5)`), -q / 2 - Math.log(det) / 2 - Math.log(2 * Math.PI), 'evidence', 1e-6);
  close(value('D = points((0, 1), (1, 2))', `match(${k}, D, 0.5) + simple(${k}, D, 0.5) - ln(2 pi)`), value('D = points((0, 1), (1, 2))', `evidence(${k}, D, 0.5)`), 'the terms', 1e-9);
  assert.match(text('draws(exp(-x^2/(2*0.1^2)))'), /ноль снизу вверх 1\.[56]/); assert.match(text('draws(1 - x^2)'), /не ядро/); refuses(['D = points((0, 1), (1, 0), (2, 3))', 'gp(1 - x^2, D)'], /не ядро/);
  // the mean is kernel ridge regression with the penalty equal to the variance of the noise
  close(value('D = [0, 1; 2, 5; 3, -1]', 'value(gp(exp(-x^2/2), D, 0.6), 1.3)'), value('D = [0, 1; 2, 5; 3, -1]', 'value(kridge(D, 1, 0.36), 1.3)'), 'ridge', 1e-6);
  close(value('f(x) = sin(x)', 'D = [-3, -0.14; 0, 0; 3, 0.14]', 'covers(f, gp(4 exp(-x^2/2), D, 0.5))'), 1, 'inside', 1e-6);
});

test('the belief about the weights of a line', () => {
  const text = (...rows) => [].concat(harness('learn').subject.describe(last(...rows), null, {})).join(' '); assert.match(text('D = points((1, 2))', 'fan(D, 1, 1)'), /\(0\.667, 0\.667\).*\(0\.816, 0\.816\)/); assert.match(text('fan(2)'), /\(0, 0\).*\(2, 2\)/); refuses(['fan(points((1, 2)), 1)'], /разброс весов/);
});

test('groups: a bad start, shares of clouds, merges, islands, silhouettes', () => {
  const R = 'D = points((0, 0), (0, 1), (3, 0), (3, 1))', L = 'D = points((0, 0), (1, 0), (3, 0), (6, 0), (7.5, 0))'; close(value(R, 'apart(kmeans(D, 10, (1.5, 0), (1.5, 1)), D)'), 9); close(value(R, 'apart(kmeans(D, 10, (0, 0), (3, 1)), D)'), 1); close(value(R, 'apart(bestmeans(D, 2), D)'), 1); close(value(R, 'apart(bestmeans(D, 4), D)'), 0);
  close(value('D = points((0, 0))', 'sharesat(em(D, 0, (0, 0), (4, 0)), (1, 0))'), [1 / (1 + Math.exp(-4)), 1 / (1 + Math.exp(4))]); close(value(R, 'loglik(em(D, 0, (0, 0), (3, 1)), D)'), [[0, 0], [0, 1], [3, 0], [3, 1]].reduce((s, [x, y]) => s + Math.log((Math.exp(-(x * x + y * y) / 2) + Math.exp(-((x - 3) ** 2 + (y - 1) ** 2) / 2)) / (4 * Math.PI)), 0) / 4);
  // no round of expectation and maximization makes the points less probable
  const P = `D = [${Array.from({ length: 40 }, (_, i) => `${(3 * Math.sin(i * 2.3)).toFixed(3)}, ${(2 * Math.cos(i * 1.7) + (i % 2 ? 2 : -2)).toFixed(3)}`).join('; ')}]`; let before = -Infinity; for (const n of [0, 1, 2, 3, 5, 8, 13]) { const now = value(P, `loglik(em(D, ${n}, (0, 1), (1, -1)), D)`); assert.ok(now > before - 1e-3, `${n}: ${now} ${before}`); before = now; }
  close(value(L, 'heights(D, 1)'), [1, 1.5, 2, 3]); close(value(L, 'heights(D, 2)'), [1, 1.5, 3, 7.5]); close(value(L, 'heights(D, 3)'), [1, 1.5, 2.5, (6 + 5 + 3 + 7.5 + 6.5 + 4.5) / 6]); assert.equal(value(L, 'parts(D, 1, 2)'), 2); assert.equal(value(L, 'islands(D, 1.5, 2)'), 2); assert.equal(value(L, 'islands(D, 2, 2)'), 2); assert.equal(value(L, 'islands(D, 3, 2)'), 1);
  // two groups on a line: own distance 1, the others 4 and 5 away
  close(value('D = points((0, 0), (1, 0), (5, 0), (6, 0))', 'silhouette(D, kmeans(D, 5, (0, 0), (6, 0)))'), (2 * (4.5 / 5.5) + 2 * (3.5 / 4.5)) / 4); refuses([L, 'silhouette(D, bestmeans(D, 1))'], /две группы/);
});

test('fewer numbers: directions, the loss on own and fresh points, a network bends the plane', () => {
  close(value('D = points((2, 1), (-2, -1))', 'pca(D)'), [2 / Math.sqrt(5), 1 / Math.sqrt(5)]); close(value('D = points((2, 1), (-2, -1))', 'lost(D, 1, points((3, -1)))'), 5); close(value('D = points((3, 0), (-3, 0), (0, 1), (0, -1))', 'spreads(D)'), [4.5, 0.5]); close(value('D = points((3, 0), (-3, 0), (0, 1), (0, -1))', 'kept(D, 1)'), 0.9);
  const at = (...rows) => across(value('M = signals(30, 12, 3, 1)', ...rows), { seed: 1 }, 1)[0], own = [0, 1, 2, 3, 6, 12].map((k) => at(`lost(M, ${k})`)); assert.ok(own.every((v, j) => !j || v < own[j - 1])); close(own.at(-1), 0, 'everything is kept', 1e-9); assert.ok(at('lost(M, 6, signals(100, 12, 3, 1))') > at('lost(M, 6)')); close(at('spreads(M)').reduce((a, b) => a + b, 0), own[0], 'the whole spread', 1e-8);
  const X = 'D = data(yes((1, 1), (-1, -1)), no((1, -1), (-1, 1)))'; assert.equal(value(X, 'wrong(net(D, 2), D)'), 0); assert.ok(value(X, 'wrong(net(D, 1), D)') > 0); refuses([X, 'net(D, 20)'], /от 1 до 12/);
});

test('softmax regression stands at the bottom of its loss: the slope is zero, and a small step makes it no less', () => {
  const D = `D = data(${[1, 2, 3].map((k) => `kind(${k}, ${Array.from({ length: 12 }, (_, i) => `(${(2 * Math.cos(2.1 * k) + 1.5 * Math.sin(i * 2.7 + k)).toFixed(2)}, ${(2 * Math.sin(2.1 * k) + 1.5 * Math.cos(i * 1.9 + k)).toFixed(2)})`).join(', ')})`).join(', ')})`, W = value(D, 'multi(D)').m, points = value(D).m;
  const share = ([x, y]) => { const e = W.map(([a, b, c]) => Math.exp(a + b * x + c * y)), s = e.reduce((p, q) => p + q, 0); return e.map((v) => v / s); };
  W.forEach((row, k) => row.forEach((w, j) => { const slope = points.reduce((s, p) => s + (share(p)[k] - (p[2] === k + 1)) * [1, p[0], p[1]][j], 0) / points.length + 2e-3 * w; assert.ok(Math.abs(slope) < 1e-8, `${k} ${j}: ${slope}`); }));
});

test('while a hand moves, means are taken over fewer samples, and the exact ones come back after it', () => {
  const now = scene(['n = Ein(squares(D, 3), D)', 'D = classes(200, (0, 1, 1), 0.1)', 'inside(Ein(squares(D, t), D), 1, 6)']), said = () => now.items.map((it) => learn.describe(it, now, { seed: 3 })).flat().join(' | ');
  const exact = said(); assert.match(exact, /100/);
  learn.hasten(true); let rough; try { rough = across(now.items[0].value, { seed: 3 }, 1e6).length; } finally { learn.hasten(false); }
  assert.ok(rough >= 3 && rough < 1e6); assert.equal(said(), exact);
});
test('the widest road of many points is the one that the general method finds', () => {
  for (const seed of [1, 2, 3]) {
    const now = scene(['w = svm(D)', 'v = svm(D, 100000)', 's = supports(D)', 'D = classes(40, (0, 1, 1))']), [w, v, s] = [0, 1, 2].map((k) => current(now.items[k].value, { seed }));
    w.forEach((x, j) => assert.ok(Math.abs(x - v[j]) < 1e-3 * Math.hypot(...w), `${w} ${v}`)); assert.ok(s === 2 || s === 3);
  }
});
