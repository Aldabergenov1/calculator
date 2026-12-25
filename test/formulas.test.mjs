// The language of formulas and values.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, grips, moved } from '../engine/scene.js';
import { exact, show } from '../engine/values.js';
import { createHistory } from '../engine/history.js';
import { harness } from './harness.mjs';

const { close, last, scene } = harness('functions');

const value = (...rows) => last(...rows).value;
const error = (...rows) => scene(rows).items.at(-1).error;

test('numbers, products and powers', () => {
  for (const [text, v] of [['2+3*4', 14], ['-2^2', -4], ['2^-1', 0.5], ['2^3^2', 512], ['1/2*4', 2], ['(1+2)(3+4)', 21], ['2π', 2 * Math.PI], ['√(9)+√4', 5], ['|3-5|2', 4], ['||-2|-5|', 3], ['2·3−1', 5], ['1.5e2', 150], ['sin(π/6)', 0.5]]) close(value(text), v, text);
  close(value('a = 3', 'b = 2', 'a b + 2a'), 12, 'a space multiplies');
  close(value('a = 3', 'a(1+1)'), 6, 'a bracket after a number multiplies');
  close(value('x = 2', '6x(x^2 + 1)^2'), 300, 'a power belongs to the bracket, not to the product'); close(value('f(x) = x + 1', 'f(2)^2'), 9, 'and to the whole call of a function'); close(value('sin(π/6)^2'), 0.25, 'a built-in one too'); close(value('a = 2', 'a(1 + 2)^-1'), 2 / 3, 'a negative power');
  close(value('x = y + 1', 'y = 2', 'x'), 3, 'the order of rows does not matter');
});

test('vectors and matrices', () => {
  const A = 'A = [1, 2; 3, 4]';
  close(value(A, 'A (1, 1)'), [3, 7], 'A v');
  close(value(A, 'A(1, 1)'), [3, 7], 'A(1, 1)');
  close(value(A, 'B = [0, 1; 1, 0]', 'A B'), { m: [[2, 1], [4, 3]] }, 'A B');
  close(value(A, 'det(A)'), -2, 'det'); close(value(A, 'A A^-1'), { m: [[1, 0], [0, 1]] }, 'inverse'); close(value(A, 'transpose(A)'), { m: [[1, 3], [2, 4]] }, 'transpose');
  close(value('det([0, 1, 2; 3, 0, 1; 1, 1, 0])'), 7, 'det 3x3');
  close(value('u = (3, 4)', '2u - (1, 1)'), [5, 7], 'combination'); close(value('|(3, 4)|'), 5, 'length'); close(value('dot((1, 2), (3, 4))'), 11, 'dot');
});

test('functions and derivatives', () => {
  close(value('f(x) = x^3', "f'(2)"), 12, 'derivative', 1e-9);
  close(value('f(x, y) = x - y', 'f(5, 3)'), 2, 'two arguments');
  close(value('g(t) = (cos(t), sin(t))', "g'(0)"), [0, 1], 'velocity');
  assert.equal(last('f(x) = x + 1').kind, 'func');
});

test('errors are said in words', () => {
  for (const rows of [['2+'], ['(1'], ['xy'], ['a = b', 'b = a'], ['(1, 2)(3, 4)'], ['[1, 2; 3, 4] (1, 2, 3)'], ['[1, 1; 1, 1]^-1'], ['sin 2'], ['1/0'], ['pi = 3'], ['f(x) = x', 'f'], ['f(x) = x', 'f(1, 2)'], ['(1, (2, 3))'], ['1 + (1, 2)'], ['2 $ 3']]) assert.ok(error(...rows), rows.join(' | '));
  assert.equal(scene(['a = 1', '', '  ']).items[1].kind, 'empty');
});

test('kinds of rows and dragging', () => {
  const s = scene(['a = -2', 'p = (1, -2)', 'A = [1, 0; 0, 1]', 'segment((0, 0), p)', 'q = 2p', 'b = 1 + 1']);
  assert.deepEqual(s.items.map((it) => it.kind), ['slider', 'point', 'matrix', 'shape', 'value', 'value']);
  const g = grips(s);
  assert.deepEqual(g.map((x) => x.at), [[1, -2], [1, 0], [0, 1], [0, 0]]);
  assert.equal(moved(s.items[1].text, g[0], [2.456, 3], 1), 'p = (2.5, 3)');
  assert.equal(moved(s.items[2].text, g[2], [0.5, 2], 2), 'A = [1, 0.5; 0, 2]');
  assert.equal(moved(s.items[3].text, g[3], [1, 1], 1), 'segment((1, 1), p)');
});

test('numbers as text', () => {
  assert.deepEqual([show(-0.5), show([1, 1 / 3]), show({ m: [[1, 1e-17], [0, 2]] })], ['−0.5', '(1, 0.33333)', '[1, 0; 0, 2]']);
  assert.deepEqual([exact(Math.PI / 6), exact(-Math.SQRT2 / 2), exact(0.7), exact(2)], ['π/6', '−√2/2', null, null]);
});

test('undo and redo', () => {
  const h = createHistory(3), at = (key) => ({ key });
  h.reset(at('a'));
  for (const k of ['b', 'b', 'c']) h.record(at(k));
  assert.deepEqual([h.undo().key, h.undo().key, h.undo(), h.redo().key], ['b', 'a', null, 'b']);
  h.record(at('d'));
  assert.equal(h.redo(), null);
});

test('a function as an argument: an expression, a name, a built-in one', () => {
  const language = {
    functions: { twice: { args: 2, bind: 'x', f: (f, a) => f(f(a)) } },
    shapes: { mark: { args: 2, bind: 'x', make: ([f, a]) => ({ y: f(a), handles: [{ arg: 1, at: [a, f(a)], value: (z) => z[0] }] }) } },
  };
  const build = (...rows) => buildScene(rows.map((text, id) => ({ id, text })), language), get = (...rows) => build(...rows).items.at(-1);
  close(get('twice(x^2, 3)').value, 81, 'expression'); close(get('f(x) = x + 1', 'twice(f, 3)').value, 5, 'name'); close(get('twice(cos, 0)').value, Math.cos(1), 'built-in');
  close(get('x = 5', 'twice(2x, x)').value, 20, 'a slider with the name of the variable'); close(get('g(t) = twice(x + t, 1)', 'g(3)').value, 7, 'inside another function');
  const plane = { functions: { at: { args: 3, bind: ['x', 'y'], f: (f, a, b) => f(a, b) } } }, pair = (...rows) => buildScene(rows.map((text, id) => ({ id, text })), plane).items.at(-1);
  close(pair('at(x - 2y, 7, 3)').value, 1, 'two variables'); close(pair('g(s, t) = s t', 'at(g, 4, 5)').value, 20, 'a function of two variables'); close(pair('f(x) = x^2', 'at(f, 3, 8)').value, 9, 'a function of the first one alone');
  assert.ok(get('twice(q, 1)').error && get('f(x) = twice(f, x)').error);

  const s = build('f(x) = x^2', 'a = -2', 'mark(f, a)', 'mark(f, 3)', 'mark(f, a + 1)'), g = grips(s);
  assert.deepEqual(g.map(({ id, of, at }) => [id, of, at]), [[1, 2, [-2, 4]], [3, 3, [3, 9]]]); // a sum of a slider and a number cannot be dragged
  const flat = { shapes: { tip: { args: 1, make: ([v]) => ({ handles: [{ arg: 0, parts: [0, 1], at: [v[0], v[1]], value: (z) => z }] }) } } }, rows = ['h = 2', 'v = (1, -2, h)', 'tip(v)', 'tip((h, 1, 1))'];
  const both = grips(buildScene(rows.map((text, id) => ({ id, text })), flat));
  assert.equal(both.length, 1); assert.equal(moved(rows[1], both[0], [3, 0.5], 1), 'v = (3, 0.5, h)'); // two components of a vector, the third is a formula
  assert.deepEqual([moved('a = -2', g[0], [1.5, 7], 1), moved('mark(f, 3)', g[1], [-1, 7], 1)], ['a = 1.5', 'mark(f, -1)']);
});
