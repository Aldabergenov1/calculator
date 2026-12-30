// The mode "World": numbers known exactly, episodes against values, levers, dragging.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';
import { buildScene, grips, moved } from '../engine/scene.js';

const { subject, last, close, scene } = harness('agent'), value = (...rows) => last(...rows).value;

test('values: exact numbers of small worlds', () => {
  const line = 'W = pay(world(4, 1, end((4, 1), -1)), -1)'; // three cells before the goal, a coin over four moves: up and down stay
  assert.deepEqual([1, 2, 3].map((x) => value(line, `value(values(W, 1), (${x}, 1))`)), [-3, -2, -1]);
  [[1, -24], [2, -20], [3, -12]].forEach(([x, v]) => close(value(line, `value(worth(coin(W), 1), (${x}, 1))`), v, 'twice as long as with two moves', 1e-6));
  const W = 'W = world(6, 3, end((6, 3), 10), end((1, 1), 6))';
  close(value(W, 'gain(W, 0.9, (3, 1), (6, 3))'), 10 * 0.9 ** 4, 'far'); close(value(W, 'gain(W, 0.9, (3, 1), (1, 1))'), 5.4, 'near');
  close(value(W, 'value(values(W, 0.9), (3, 1))'), 10 * 0.9 ** 4, 'the best of both'); close(value(W, 'value(values(W, 0.5), (3, 1))'), 3, 'impatient');
  assert.equal(value(W, 'value(values(W, 0.9, 4), (3, 1))'), 5.4); // the wave of the far goal has not come yet
  close(value('W = slip(world(3, 3, end((3, 2), 10)), 0.2)', 'value(values(W, 0, 1), (2, 2))'), 8, 'a slip');
  assert.match(scene(['W = world(2, 1, prize((2, 1), 1))', 'values(W, 1)']).items[1].error, /не сходится/);
});
test('a policy cannot beat the best values, a greedy one reaches them', () => {
  const W = 'W = slip(pay(world(5, 4, end((5, 4), 10), (3, 3), (2, 2), end((5, 1), -20)), -0.5), 0.3)', best = value(W, 'values(W, 0.95)');
  value(W, 'V = values(W, 0.95)', 'worth(greedy(V), 0.95)').forEach((x, k) => close(x, best[k], `cell ${k}`, 1e-7));
  for (const P of ['coin(W)', 'always(W, 0)', 'turn(always(W, 1), (1, 1), 0)']) value(W, `worth(${P}, 0.95)`).forEach((x, k) => assert.ok(x <= best[k] + 1e-7));
});
test('the return of episodes is on average the value', () => {
  const W = 'W = pay(world(3, 2, end((3, 2), 10)), -1)'; let s = 0;
  for (let k = 1; k <= 3000; k++) { const { rewards } = scene([W, `walk(coin(W), 0.8, (1, 1), ${k})`]).items[1].shape; s += rewards.reduceRight((G, r) => r + 0.8 * G, 0); }
  assert.ok(Math.abs(s / 3000 - value(W, 'value(worth(coin(W), 0.8), (1, 1))')) < 0.15);
});
test('levers and a moving level', () => {
  close(value('estimate((4, 8, 6), 0.5)'), 5.5, 'constant step'); close(value('estimate((4, 8, 6), 0)'), 6, 'average');
  let play = 0, hope = 0, never = 0;
  for (let k = 1; k <= 100; k++) { play += value(`lost(play((1, 0.5, 0), 0.1, 500, ${k}))`); hope += value(`lost(hope((1, 0.5, 0), 1, 500, ${k}))`); never += value(`lost(play((1, 0.5, 0), 0, 500, ${k}))`); }
  assert.ok(hope < play && play < never, `${hope} ${play} ${never}`);
});
test('a dragged cell moves from cell to cell and stays in the world', () => {
  const rows = ['W = world(6, 4, end(g, 10))', 'grid(W, g)', 'g = (6, 4)'], built = scene(rows), [grip] = grips(built);
  assert.equal(moved(rows[2], grip, [3.3, 2.6], 2), 'g = (3, 3)'); assert.equal(moved(rows[2], grip, [9, -4], 2), 'g = (6, 1)');
  assert.equal(grips(built).length, 1);
});

test('a drag of the world is quick', () => {
  const from = performance.now();
  for (let k = 0; k < 10; k++) buildScene([{ id: 0, text: 'W = slip(world(14, 14, end((14, 14), 10)), 0.2)' }, { id: 1, text: 'V = values(W, 0.99)' }, { id: 2, text: 'worth(greedy(V), 0.99)' }], subject.language);
  assert.ok((performance.now() - from) / 10 < 150, `${(performance.now() - from) / 10} ms`);
});
test('pulls of the reader: an old win does not change when a new pull is added', () => {
  const m = 'm = secret(3, 1)', wins = (list) => scene([m, `R = mine(m, ${list})`]).items[1].value.run.log;
  assert.deepEqual(wins('(1, 2, 2, 3, 1)').slice(0, 4), wins('(1, 2, 2, 3)'));
  assert.equal(value(m, 'pulled(mine(m, (1, 2, 2, 3)), 2)'), 2);
  close(value('lost(mine((1, 0.5, 0), (1, 2, 2, 3)))'), 2, 'lost');
});
test('a constant step on a drifting level: the error is the one of the theory', () => {
  let s = 0; const a = 0.2, v = 0.1;
  for (let k = 1; k <= 60; k++) s += value(`miss(drift(1000, ${v}, ${k}), ${a})`);
  const theory = ((1 - a) ** 2 * v * v + a * a) / (1 - (1 - a) ** 2);
  assert.ok(Math.abs(s / 60 / theory - 1) < 0.05, `${s / 60} ${theory}`);
});
test('learning: Q-learning and the best values, a search tree and perfect play', () => {
  const W = 'W = pay(world(4, 3, end((4, 3), 10), (2, 2)), -1)', best = value(W, 'values(W, 0.9)')[0]; // the start (1, 1)
  assert.ok(Math.abs(value(W, 'value(best(qlearn(W, (1, 1), (0.5, 0.2, 0.9), 800)), (1, 1))') - best) < 0.3);
  assert.equal(value('perfect(board(0))'), 0.5); assert.equal(value('perfect(board((1, 5, 9, 3)))'), 1); // a corner loses to the fork
  assert.ok([2, 4, 6, 8].includes(value('choice(think(board((1, 5, 9)), 1000, 1.4))')));
});
test('policies: the corridor without sight, the softmax, the shelf, advantages', () => {
  close(value('corridor(0.5)'), -12, 'a coin'); close(value('corridor(2 - sqrt(2))'), -(6 + 4 * Math.SQRT2), 'the top', 1e-9);
  assert.match(last('blind(1)').shape ? 'ok' : '', /ok/); close(value('softmax((1, 1, 1, 1))'), [0.25, 0.25, 0.25, 0.25], 'equal');
  close(value('clip(1.5, 2, 0.2)'), 2.4, 'a good move'); close(value('clip(1.5, -2, 0.2)'), -3, 'a bad move'); close(value('credit((1, -1, 2), 0.45)'), [0.955, -0.1, 2], 'advantages', 1e-9);
  assert.match(scene(['W = pay(world(6, 4, end((6, 4), 10), (4, 3), (4, 2)), -1)', 'actor(W, (1, 1), (0.1, 0.2, 1), 1, 300, 13)']).items[1].error, /разошлись/);
});
test('saved networks: the pole, noughts and crosses', () => {
  assert.equal(value('held(ppo(8), 0, 1)'), 500); assert.ok(value('held(rule((0, 0, 1, 0)), 0, 1)') < 60);
  const p = value('hint(pupil(8), board((1, 5, 2)))'); close([...p].reduce((a, b) => a + b), 1, 'probabilities', 1e-9); assert.deepEqual([p[0], p[1], p[4]], [0, 0, 0]);
  const n = value('guided(pupil(8), board((1, 5, 2)), 26, 1.5)'); assert.equal([...n].reduce((a, b) => a + b), 25); assert.equal(n.indexOf(Math.max(...n)), 2);
});
test('an interval for the mean of a few runs', () => { close(value('halfwidth((210, 95, 240, 180, 275))'), 85.0, 'Student', 0.05); assert.equal(value('some((1, 2, 3, 4, 5), 3)').length, 3); });
