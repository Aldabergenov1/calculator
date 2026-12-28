// Entropies, codes and searches with answers known exactly, and where they end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { grips, moved } from '../engine/scene.js';
import { H, entropy, lawOf, leaves, lengths, weight } from '../subjects/bits/law.js';
import { ask, order } from '../subjects/bits/search.js';
import { flatness } from '../subjects/bits/columns.js';
import { roads } from '../subjects/bits/luck.js';
import { message } from '../subjects/bits/average.js';
import { harness } from './harness.mjs';

const { last, scene, close, checkAnswer } = harness('bits');
const value = (...rows) => last(...rows).value;

test('entropy: exact values, zeros, a coin', () => {
  close(value('H((1/2, 1/4, 1/8, 1/8))'), 1.75, 'four'); close(value('H((0, 1, 0))'), 0, 'certain'); close(value('H(1/2)'), 1, 'fair'); close(value('H(0)'), 0, 'end');
  close(value('H(0.1)'), 0.4689955935892812, 'coin'); close(value('p = (0.3, 0.7)', 'H(p) - H(0.3)'), 0, 'two ways'); close(value('h(1/8)'), 3, 'h'); close(value('log2 32'), 5, 'log2');
  assert.ok(Number.isNaN(weight(0)) && Number.isNaN(H(1.2)));
});

test('what is not a distribution is refused, a rounded third is not', () => {
  for (const [row, say] of [['H((0.5, 0.2))', /в сумме 0.7/], ['bits((1.2, -0.2))', /отрицательной/], ['bits(3)', /вероятности/], ['h(0)', /не определено/], ['questions(10, 11)', /от 1 до 10/], ['search(8, 8)', /от 0 до 7/]]) assert.match(scene([row]).items[0].error, say, row);
  close(entropy(lawOf([0.33, 0.33, 0.33])), Math.log2(3), 'thirds');
});

test('the tree of questions: Huffman lengths fill the segment and are at most one bit above the entropy', () => {
  assert.deepEqual(lengths([0.5, 0.25, 0.125, 0.125]), [1, 2, 3, 3]); assert.deepEqual(lengths([1]), [0]);
  for (let seed = 1; seed < 60; seed++) {
    const raw = Array.from({ length: 2 + (seed % 9) }, (_, k) => 0.02 + Math.abs(Math.sin(seed * 7.3 + k * 2.1))), sum = raw.reduce((a, b) => a + b, 0), law = raw.map((x) => x / sum), depth = lengths(law), mean = law.reduce((s, p, k) => s + p * depth[k], 0);
    close(depth.reduce((s, l) => s + 2 ** -l, 0), 1, 'Kraft'); assert.ok(mean >= entropy(law) - 1e-9 && mean < entropy(law) + 1);
    for (const { from, length } of leaves(depth)) assert.ok(Number.isInteger(from * 2 ** length), 'a leaf stands at its own place of the tree');
  }
});

test('search: any strategy finds the number and brings the same bits', () => {
  for (const t of [0.02, 0.2, 0.5, 0.9]) for (const x of [1, 37, 100]) {
    const steps = ask(100, x, t), { lo, hi } = steps.at(-1); let bits = 0;
    assert.deepEqual([lo, hi], [x - 1, x]);
    for (const s of steps.slice(0, -1)) bits += Math.log2((s.hi - s.lo) / (s.yes ? s.cut - s.lo : s.hi - s.cut));
    close(bits, Math.log2(100), `t = ${t}`);
  }
  assert.equal(Math.max(...Array.from({ length: 100 }, (_, k) => ask(100, k + 1, 0.5).length - 1)), 7);
  for (const n of [2, 8, 32, 63, 64]) assert.equal(new Set(order(n)).size, n);
});

test('a dragged border keeps the sum, typed vectors have no points of their own', () => {
  const built = scene(['p = (0.5, 0.25, 0.25)', 'bits(p)']), all = grips(built);
  assert.equal(all.length, 2);
  assert.equal(moved('p = (0.5, 0.25, 0.25)', all[0], [0.6, 3], 2), 'p = (0.6, 0.15, 0.25)');
  assert.equal(moved('p = (0.5, 0.25, 0.25)', all[1], [2, 0], 2), 'p = (0.5, 0.49, 0.01)');
});

test('the cut has a handle only if it was typed', () => {
  for (const [row, n] of [['questions(100, 37)', 1], ['questions(100, 37, 0.2)', 2]]) assert.equal(grips(scene([row])).length, n, row);
});

test('a message: the mean comes to the entropy, the same seed gives the same letters', () => {
  const law = [0.5, 0.25, 0.125, 0.125], mean = (seed) => message(law, 5000, seed).reduce((a, b) => a + b, 0) / 5000;
  assert.ok(Math.abs(mean(1) - 1.75) < 0.05); assert.equal(mean(2), mean(2)); assert.notEqual(mean(1), mean(2));
});

test('columns stand at the ends of the motion and are level in the middle', () => assert.deepEqual([0, 0.5, 1].map(flatness), [0, 1, 0]));

test('an answer may use log2 but not H', () => {
  assert.equal(checkAnswer({ answer: 'log2(5)', wrong: [] }, '2.32').status, 'right'); assert.equal(checkAnswer({ answer: '2.3219', wrong: [] }, 'log2 5').status, 'right');
  assert.match(checkAnswer({ answer: '1', wrong: [] }, 'H(0.5)').say, /посчитает/);
});

test('a wrong model: the price, the excess, what is infinite', () => {
  close(value('CE(0.9, 0.5)'), 1, 'half'); close(value('CE(0.9, 0.1)'), 3.0049355947431306, 'opposite'); close(value('KL(0.5, 0.9)'), 0.7369655941662061, 'one way'); close(value('KL(0.9, 0.5)'), 0.5310044064107189, 'the other way');
  close(value('p = (0.5, 0.3, 0.2)', 'q = (0.2, 0.3, 0.5)', 'CE(p, q) - H(p) - KL(p, q)'), 0, 'the sum'); close(value('KL((0, 1), (0.5, 0.5))'), 1, 'zero in p');
  assert.match(scene(['KL((0.5, 0.5), (0, 1))']).items[0].error, /ноль/); assert.match(scene(['CE((0.5, 0.5), (0.2, 0.3, 0.5))']).items[0].error, /поровну/);
  const { fn } = last('y = KL(0.3, x)'); assert.ok(Number.isNaN(fn(1.5)) && !Number.isFinite(fn(0)) && Math.abs(fn(0.3)) < 1e-12);
  close(value('bell(3, 0.5, 100)').reduce((a, b) => a + b, 0), 1, 'bell');
});

test('the top of a column changes the model and keeps its sum', () => {
  const all = grips(scene(['p = (0.5, 0.5)', 'q = (0.25, 0.75)', 'cross(p, q)'])), top = all.find((g) => g.at[1] === 2);
  assert.equal(moved('q = (0.25, 0.75)', top, [0, 1], 2), 'q = (0.5, 0.5)');
});

test('fortunes and evidence grow at the mean speed', () => {
  const { shape } = last('wealth(0.6, 0.2, 2000)'); close(shape.mean, 0.029049405545331, 'Kelly');
  const ends = roads(shape.law, shape.steps, 2000, 1, 60).map((r) => r.at(-1)); assert.ok(Math.abs(ends.reduce((a, b) => a + b, 0) / 60 - 58) < 10);
  close(last('evidence(0.6, 0.5, 10)').shape.mean, 0.029049405545331, 'the same number'); assert.equal(last('wealth(0.6, 1, 10)').shape.mean, -Infinity);
});
