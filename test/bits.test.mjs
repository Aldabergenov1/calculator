// Entropies, codes and searches with answers known exactly, and where they end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { grips, moved } from '../engine/scene.js';
import { H, entropy, lawOf, leaves, lengths, weight } from '../subjects/bits/law.js';
import { ask, order } from '../subjects/bits/search.js';
import { flatness } from '../subjects/bits/columns.js';
import { groups, wordOf } from '../subjects/bits/codes.js';
import { cut, price } from '../subjects/bits/streams.js';
import { bill, cloud, letters, polynomial } from '../subjects/bits/learning.js';
import { PASSAGE } from '../subjects/bits/texts.js';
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

test('codes: Huffman on paper and against all lengths, blocks, Kraft', () => {
  close(value('p = (0.4, 0.2, 0.2, 0.1, 0.1)', 'dot(p, huffman(p))'), 2.2, 'five'); for (const [n, want] of [[1, 1], [2, 0.645], [3, 1.598 / 3], [4, 0.49255]]) close(value(`P = power((0.9, 0.1), ${n})`, `dot(P, huffman(P))/${n}`), want, `blocks of ${n}`);
  const best = (law) => { let least = Infinity; (function go(k, left, sum) { if (k === law.length) { least = Math.min(least, sum); return; } for (let l = 1; l <= law.length; l++) if (2 ** -l <= left + 1e-12) go(k + 1, left - 2 ** -l, sum + law[k] * l); })(0, 1, 0); return least; };
  for (const law of [[0.4, 0.2, 0.2, 0.1, 0.1], [0.35, 0.3, 0.2, 0.15], [0.7, 0.1, 0.1, 0.05, 0.05]]) close(lengths(law).reduce((s, l, k) => s + l * law[k], 0), best(law), `${law}`);
  close(value('kraft((1, 2, 3, 3))'), 1, 'full'); assert.match(scene(['code((0.5, 0.3, 0.2), (1, 1, 2))']).items[0].error, /1.25/);
  const { all } = last('tree((1, 3, 2, 3))').shape; assert.deepEqual([...all].sort((a, b) => a.k - b.k).map(wordOf), ['0', '110', '10', '111']);
});

test('long words: groups add up to one, the band takes everything in the end', () => {
  for (const [p, n] of [[0.1, 10], [0.3, 200], [0.9, 1000]]) close(groups(p, n).reduce((s, g) => s + g.p, 0), 1, `${p} ${n}`, 1e-9);
  close(value('inside(0.5, 100, 0.01)'), 1, 'fair'); close(value('spread(0.5, 100, 0.01)'), 1, 'all words'); assert.ok(value('inside(0.1, 100, 0.1)') < value('inside(0.1, 1000, 0.1)') && value('inside(0.1, 5000, 0.1)') > 0.9999);
  let brute = 0; for (let w = 0; w < 1024; w++) { const k = w.toString(2).replace(/0/g, '').length, P = 0.1 ** k * 0.9 ** (10 - k); if (Math.abs(-Math.log2(P) / 10 - H(0.1)) <= 0.2) brute += P; } close(value('inside(0.1, 10, 0.2)'), brute, 'brute force', 1e-9);
});

test('arithmetic code: the word lies in the segment and is at most two bits longer than the weight', () => {
  const { shape } = last('arithmetic((0.5, 0.25, 0.25), 0.6, 3)'); assert.deepEqual([shape.steps.map((s) => s.k), shape.a, shape.wide, shape.word], [[1, 0, 2], 0.59375, 1 / 32, '10011']);
  for (let k = 1; k < 200; k++) { const x = (k * 0.618034) % 1, s = last(`arithmetic((0.6, 0.3, 0.1), ${x.toFixed(6)}, 8)`).shape, from = parseInt(s.word || '0', 2) / 2 ** s.word.length; assert.ok(from >= s.a - 1e-9 && from + 2 ** -s.word.length <= s.a + s.wide + 1e-9 && s.word.length < 2 - Math.log2(s.wide)); assert.ok(x >= s.a - 1e-9 && x < s.a + s.wide + 1e-9); }
});

test('a learning model and phrases', () => {
  const choose = (n, k) => { let c = 1; for (let j = 1; j <= k; j++) c = (c * (n - j + 1)) / j; return c; };
  for (const m of [[1, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 1, 0], [1, 1, 1]]) { const n = m.length, k = m.reduce((a, b) => a + b); close(price(m), Math.log2((n + 1) * choose(n, k)), `${m}`); }
  assert.deepEqual(cut([1, 0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0]).map((c) => c.to - c.from), [1, 1, 2, 2, 3, 2, 2]);
  assert.ok(value('zipped(again((0, 1, 1), 300))') < 450 && value('zipped(sample(0.5, 900, 1))') > 900); assert.ok(value('sample(0.1, 1000, 3)').reduce((a, b) => a + b) > 60);
});

test('two values: joint entropy, what they have in common, a channel twice', () => {
  const J = 'J = [1/2, 0; 1/4, 1/4]'; close(value(J, 'H(J)'), 1.5, 'joint'); close(value(J, 'H(J) - H(ofY(J))'), 0.6887218755408672, 'given Y'); close(value(J, 'I(J)'), 0.31127812445913283, 'common'); close(value(J, 'I(J) - KL((1/2, 0, 1/4, 1/4), (3/8, 1/8, 3/8, 1/8))'), 0, 'as a divergence');
  close(value('I(joint((0.5, 0.5), flip(0.1)))'), 1 - H(0.1), 'a channel'); close(last('cascade((0.5, 0.5), flip(0.1), 2)').shape.all[2], 1 - H(0.18), 'twice'); close(value('I(joint((0.5, 0.5), flip(0.1) flip(0.1)))'), 1 - H(0.18), 'a product of tables');
  close(last('given([0.1, 0.2; 0.3, 0.4])').shape.rest, value('H([0.1, 0.2; 0.3, 0.4]) - H((0.4, 0.6))'), 'the picture'); assert.match(scene(['joint((0.5, 0.5), [1, 1; 0, 1])']).items[0].error, /каждой строке/);
});

test('densities and the most uncertain die', () => {
  assert.ok(Math.abs(last('slices(bell(200, 0.5, 0.05))').shape.h - (0.5 * Math.log2(2 * Math.PI * Math.E) + Math.log2(0.05))) < 2e-3); close(last('slices((0, 1, 0, 0))').shape.h, -2, 'a quarter');
  close(value('average(tilted(6, 4.5))'), 4.5, 'mean'); close(value('tilted(6, 4.5)')[5], 0.3474940657740612, 'six'); close(value('H(tilted(6, 3.5))'), Math.log2(6), 'fair'); close(value('average(tilted(10, 1.01))'), 1.01, 'an edge');
  const best = value('H(tilted(6, 4.5))'); for (let k = 0; k < 300; k++) { const raw = Array.from({ length: 6 }, (_, j) => Math.abs(Math.sin(k * 3.7 + j * 1.9)) + 0.01), all = raw.reduce((a, b) => a + b), p = raw.map((x) => x / all), m = p.reduce((a, x, j) => a + (j + 1) * x, 0); if (Math.abs(m - 4.5) < 0.05) assert.ok(H(p) < best + 0.05); }
});

test('learning: softmax and its gradient, chains, the bound', () => {
  const p = value('softmax((2, 1, 0))'); close(p.reduce((a, b) => a + b), 1, 'softmax'); close(p[0] / p[1], Math.E, 'ratio'); close(value('softmax((2, 1, 0), 0.5)')[0] / value('softmax((2, 1, 0), 0.5)')[1], Math.E ** 2, 'colder');
  const loss = (z) => Math.log2(1 / value(`softmax((${z.join(', ')}))`)[1]) * Math.LN2, h = 1e-5, z = [0.3, -0.2, 1.1], law = value(`softmax((${z.join(', ')}))`); z.forEach((_, k) => { const at = (d) => loss(z.map((x, j) => x + (j === k ? d : 0))); assert.ok(Math.abs((at(h) - at(-h)) / (2 * h) - (law[k] - (k === 1))) < 1e-6); });
  close(value('steady([0.9, 0.1; 0.5, 0.5])'), [5 / 6, 1 / 6], 'shares', 1e-9); close(value('pace([0.9, 0.1; 0.5, 0.5])'), (5 * H(0.1) + 1) / 6, 'pace', 1e-9); close(value('steady([0, 1; 1, 0])'), [0.5, 0.5], 'in circles', 1e-9);
  close(value('elbo((0.3, 0.1), (0.5, 0.5))'), Math.log2(0.4) - value('KL((0.5, 0.5), (0.75, 0.25))'), 'the gap is a divergence'); close(value('p = (0.2, 0.05, 0.1)', 'elbo(p, posterior(p))'), Math.log2(0.35), 'no gap');
  const { handles } = last('pull((2, 1, 0), 1)').shape; handles.forEach((g, k) => close(g.value(g.at), [2, 1, 0][k], 'a column at rest', 0.006));
});

test('a reader with a memory pays less, and the prices are those of a real model', () => {
  for (const text of Object.values(PASSAGE)) { const mean = [0, 1, 2, 3].map((k) => letters(text, k).reduce((a, b) => a + b) / text.length); assert.ok(text.length > 1000 && /^[a-zа-яё ]+$/.test(text)); assert.ok(mean[0] > mean[1] && mean[1] > mean[2] - 0.1 && mean[0] < 4.7, `${mean}`); }
  close(letters('aaaa', 0)[0], 0, 'one letter'); assert.ok(letters('abababababab', 1).at(-1) < letters('abababababab', 0).at(-1));
});

test('the price of a model: polynomials and the degree that is paid for', () => {
  const line = Array.from({ length: 20 }, (_, k) => [k / 20, 2 + 3 * (k / 20) ** 2]), { f, square } = polynomial(line, 2); assert.ok(square < 1e-20 && Math.abs(f(0.33) - (2 + 3 * 0.33 ** 2)) < 1e-9 && Math.abs(polynomial(line, 9).f(0.5) - 2.75) < 1e-6);
  let cubic = 0; for (let seed = 1; seed <= 40; seed++) { const points = cloud(40, 0.1, seed), all = Array.from({ length: 10 }, (_, k) => { const b = bill(points, k, 0.1); return b.data + b.model; }); cubic += all.indexOf(Math.min(...all)) === 3; } assert.ok(cubic >= 32, `${cubic} of 40`);
});

test('two numbers are coins only between 0 and 1; the law must have as many outcomes as the channel has inputs', () => {
  const { scene } = harness('bits'), error = (row) => scene([row]).items[0].error;
  for (const row of ['cross(2, 1)', 'evidence(1, 40, 100)', 'compare(-1, 0.5)']) assert.match(error(row) ?? '', /от 0 до 1/, row);
  assert.doesNotMatch(error('cascade((0, 0, 1), [0.9, 0.1; 0.1, 0.9], 5)') ?? 'Cannot', /Cannot/);
});
