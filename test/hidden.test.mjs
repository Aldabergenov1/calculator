// Comparisons, conditions after a bar and values that depend on something hidden, see parser.js and values.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScene } from '../engine/scene.js';
import { sidesOf } from '../engine/answers.js';
import { Hidden, isHidden } from '../engine/values.js';

const language = {
  events: true,
  functions: {
    roll: { args: 1, source: true, f: (args, label) => new Hidden((w) => w[label]) },
    ask: { args: [1, 9], whole: true, given: true, f: (args, given) => args.length + 10 * given.length },
  },
};
const build = (rows, l = language) => buildScene(rows.map((text, id) => ({ id, text })), l).items;
const world = { 'X/0': 3, 'Y/0': 5, 'Y/1': 1 };
const at = (...rows) => { const it = build(rows).at(-1); assert.equal(it.error, undefined, rows.at(-1)); return isHidden(it.value) ? it.value.at(world) : it.value; };

test('a hidden value goes through arithmetic, functions and comparisons', () => {
  const X = 'X = roll(6)', Y = 'Y = roll(6) + roll(6)';
  for (const [row, value] of [['X + Y', 9], ['X X', 9], ['-X', -3], ['|X - 10|', 7], ['sqrt(X + 1)', 2], ['f(X)', 10], ['(X, 2)', [3, 2]], ['1 < X <= 3', 1], ['1 < X < 3', 0], ['(X = 3)', 1], ['X ≠ 3', 0], ['X ≥ 4', 0], ['A + 1', 2]])
    assert.deepEqual(at(X, Y, 'f(x) = x^2 + 1', 'A = X = 3', row), value, row);
  assert.deepEqual([at('3 > 2'), at('0.1 + 0.2 = 0.3'), at('0.1 + 0.2 > 0.3')], [1, 1, 0]);
});

test('a bar divides an event from its condition and still opens a modulus', () => {
  const call = build(['X = roll(6)', 'A = X = 3', 'ask(A, |X| > 2 | X > 1, X < 5)']).at(-1);
  assert.deepEqual([call.value, call.call.args.length, call.call.given.length], [22, 2, 2]);
  assert.match(build(['sin(1 | 2)'])[0].error, /Черта/);
  assert.match(build(['X = roll(6)', 'ask(2|X| > 2)']).at(-1).error, /звёздочку/);
  assert.equal(build(['X = roll(6)', 'ask(2*|X| > 2)']).at(-1).value, 1);
  assert.ok(build(['f(x) = x', 'f(1 | 2)']).at(-1).error);
});

test('subjects without events read these signs as before', () => {
  for (const row of ['x^2 + 1 = 2', 'x > 2', 'sin(1 | 2)']) assert.ok(build([row], {})[0].error, row);
});

test('a check is divided by the last sign = outside brackets', () => {
  assert.deepEqual(sidesOf('P(X = 3) = 1/6').map((s) => s.trim()), ['P(X = 3)', '1/6']);
  assert.deepEqual(sidesOf('det(A) = 2').map((s) => s.trim()), ['det(A)', '2']);
});
