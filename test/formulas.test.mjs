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
  for (const rows of [['2+'], ['(1'], ['xy'], ['a = b', 'b = a'], ['(1, 2)(3, 4)'], ['[1, 2; 3, 4] (1, 2, 3)'], ['[1, 1; 1, 1]^-1'], ['sin'], ['1/0'], ['pi = 3'], ['f(x) = x', 'f'], ['f(x) = x', 'f(1, 2)'], ['(1, (2, 3))'], ['1 + (1, 2)'], ['2 $ 3']]) assert.ok(error(...rows), rows.join(' | '));
  assert.equal(scene(['a = 1', '', '  ']).items[1].kind, 'empty');
});

test('formulas as people write them', () => {
  const x = 'x = 2';
  for (const [text, v] of [['x²', 4], ['x⁻¹', 0.5], ['3x²+1', 13], ['10¹²', 1e12], ['5!', 120], ['2 3!', 12], ['2,5', 2.5], ['2,5 + 0,5', 3], ['26÷13', 2], ['sin 2x', Math.sin(4)], ['sin x cos x', Math.sin(2) * Math.cos(2)],
    ['2 sin x', 2 * Math.sin(2)], ['sin^2(x)', Math.sin(2) ** 2], ['sin²x', Math.sin(2) ** 2], ['1/cos^2(π/4)', 2], ['sin (x) + 1', Math.sin(2) + 1], ['ln x²', Math.log(4)], ['|sin x|', Math.sin(2)], ['sinx', Math.sin(2)], ['sin2x', Math.sin(4)], ['5ln5', 5 * Math.log(5)], ['tg(1)', Math.tan(1)], ['ctg 1', 1 / Math.tan(1)], ['lg 100', 2], ['arcsin(1)', Math.PI / 2],
    ['xe^x', 2 * Math.exp(2)], ['-2xe^(-x^2)', -4 * Math.exp(-4)], ['xsin(x)', 2 * Math.sin(2)], ['xsin(x)^2', 2 * Math.sin(2) ** 2], ['xx', 4], ['(х+4)^2 - 1', 35], ['соs(х)', Math.cos(2)]]) close(value(x, text), v, text);
  close(value('f(х) = х^2', 'f(3)'), 9, 'a Russian letter as an argument'); close(value('dot((1; 2), (3, 4))'), 11, 'a semicolon in a vector'); close(value('(2,5)'), [2, 5], 'a comma in brackets divides');
  close(value('xe = 7', 'x = 1', 'xe'), 7, 'a defined name is not divided'); close(value('t = 2', 'f(x) = xe^t', 'f(3)'), 3 * Math.exp(2), 'inside a function');
  assert.ok(error('sin^', 'sin^') && error('q²') && error('sin + 1') && error('2,'));
});

test('y = x^2 and x^2 are graphs, also several of them', () => {
  const kinds = (...rows) => scene(rows).items.map((it) => (it.error ? `! ${it.error}` : it.kind));
  assert.deepEqual(kinds('y = 2x + 1', 'y = x^2', 'x^2 - 1', 'tan(x)', 'у = х²', '2 + 2', 'y(1)').slice(0, 6), ['func', 'func', 'func', 'func', 'func', 'value']);
  close(last('y = 2x + 1').fn(3), 7, 'y at 3');
  const s = scene(['x = 2.5', 'y = 2x + 1', 'x^2', 'p = (x, y)']); // the slider of the first example is called x
  assert.deepEqual(s.items.map((it) => it.kind), ['slider', 'func', 'value', 'value']); close(s.items[1].fn(1), 3, 'graph'); close(s.items[3].value, [2.5, 6], 'and a value');
  assert.deepEqual(kinds('y = 3', 'y = 4')[0], 'slider'); assert.match(kinds('y = 3', 'y = 4')[1], /!/); assert.match(kinds('q x')[0], /!.*q/);
  assert.deepEqual(kinds('f(t) = t^2', 'f(2)', 'integral(x^2, 0, 1)', 'k = f(3)', 'y = f(2)'), ['func', 'value', 'value', 'value', 'value'], 'variables of other rows do not count');
  close(value('y = x^2', 'integral(y, 0, 3)'), 9, 'a graph as an argument', 1e-4);
  const land = harness('surfaces');
  assert.equal(land.last('z = x² + y²').fn(1, 2), 5); assert.equal(land.last('x^2 - y').vars.length, 2);
  assert.ok(harness('matrices').scene(['y = 2x + 1']).items[0].error);
});

test('a row with a derivative on the left is an equation', () => {
  const equations = { vars: (names) => { if (names.length > 2) throw new Error('too many'); return names.includes("x''") ? ['x', "x'", 't'] : ['x', 'y', 't']; }, build: (rates) => ({ rates }) };
  const language = { equations, functions: { rate: { args: 1, field: true, f: ({ rates }, p) => Object.values(rates).map((f) => f(...p, 0)) } }, shapes: { orbit: { args: 1, field: true, make: ([p], system) => ({ p, system }) } } };
  const build = (rows, old) => buildScene(rows.map((text, id) => ({ id, text })), language, old), at = (rows, p = '(2, 3)') => build([...rows, `rate(${p})`]).items.at(-1);
  close(at(["x' = y", "y' = -x - b y", 'b = 2']).value, [3, -8], 'a system'); close(at(["x'' = -x - 0.5x' + t"]).value, [-3.5], 'the second order');
  for (const row of ["x″ = -x - 0.5x′", 'x" = -x - 0.5x’', "х'' = -х - 0.5х'"]) close(at([row]).value, [-3.5], row);
  close(at(["y' = x y", 'x = 7']).value, [6], 'a variable of the equation hides a slider');
  const kinds = build(["x' = q", 'rate((1, 1))', 'orbit((1, 1))', 'k = 1']).items; assert.ok(kinds.slice(0, 3).every((it) => it.error?.includes('q')) && !kinds[3].error, 'an error in an equation is told by everything that needs it');
  assert.ok(build(["x' = 1", "y' = 1", "z' = 1"]).items.every((it) => it.error === 'too many')); assert.ok(build(["x' = 1", "x' = 2"]).items[1].error);
  const { equations: heat } = { equations: { names: ['u_t'], vars: () => ['u'], build: (rates) => rates } }; close(buildScene([{ id: 0, text: 'u_t = 2u' }], { equations: heat }).system.u_t(3), 6, 'an equation without a prime'); assert.equal(scene(['u_t = 2']).items[0].kind, 'slider');
  assert.match(error("x' = y"), /Уравнен/); assert.match(scene(["x' = 1"]).items[0].error, /Уравнен/); assert.equal(scene(["x' = 1"]).system, null);

  // While an unrelated slider moves, the orbit is not computed again; when any equation changes, it is.
  const rows = ["x' = y", "y' = -b x", 'b = 1', 'c = 1', 'orbit((1, 0))', 'rate((1, 0))'], a = build(rows), shape = (s) => s.items[4].shape, put = (k, text) => rows.map((r, i) => (i === k ? text : r));
  const other = build(put(3, 'c = 2'), a); assert.equal(shape(other), shape(a)); assert.equal(other.system, a.system);
  const moved = build(put(2, 'b = 4'), a); assert.notEqual(shape(moved), shape(a)); close(moved.items[5].value, [0, -4], 'the new equation');
  const less = build(put(0, ''), a); assert.notEqual(shape(less), shape(a)); assert.equal(less.items[5].value.length, 1);
});

test('a scene takes over what has not changed, and only that', () => {
  const { language } = harness('surfaces').subject, build = (rows, old) => buildScene(rows.map((text, id) => ({ id, text })), language, old);
  const rows = ['h = 1', 'f(x, y) = x^2 + h y', 'g(x, y) = x y', 'q = volume(g, 0, 1, 0, 1)', 'z = h x', 'k = q + 1', 'w = p1'], a = build(rows), moved = ['h = 2', ...rows.slice(1)], b = build(moved, a), fresh = build(moved);
  assert.deepEqual(b.items.map((it) => [it.kind, it.value, it.error]), fresh.items.map((it) => [it.kind, it.value, it.error]));
  assert.deepEqual([b.items[1].fn(2, 3), b.items[4].fn(3, 0)], [10, 6]);
  assert.equal(b.items[2].fn, a.items[2].fn, 'kept'); assert.notEqual(b.items[1].fn, a.items[1].fn, 'computed anew');
  const c = build([...moved.slice(0, 6), 'w = p1', 'p1 = 5'], b); assert.equal(c.items[6].value, 5, 'a name that has appeared');
  assert.ok(build([...moved.slice(0, 3)], c).items.length === 3); assert.ok(build(['k = q + 1'], b).items[0].error, 'a name that is gone');
  const loop = build(['a = b', 'b = a'], build(['a = b', 'b = 1'])); assert.ok(loop.items.every((it) => it.error));
  const x = ['x = 2', 'y = x^2', 'x^2'], land = harness('functions').subject.language, at = (r, old) => buildScene(r.map((text, id) => ({ id, text })), land, old), one = at(x), two = at(['x = 3', x[1], x[2]], one), three = at(['t = 3', x[1], x[2]], two);
  assert.deepEqual([two.items[2].value, two.items[1].value, three.items[2].kind], [9, 9, 'func']);
});

test('an answer that leaves the work to the calculator is not taken', () => {
  const calc = harness('functions'), algebra = harness('matrices'), land = harness('surfaces'), status = (h, answer, text, variable) => h.checkAnswer({ answer, variable }, text).status;
  for (const [h, answer, text, variable] of [[calc, '26/3', 'integral(x^2, 1, 3)'], [calc, '26/3', '2integral(x^2, 1, 3)/2'], [calc, 'sin(x) - x cos(x)', 'integral(x sin(x), 0, x)', 'x'], [calc, '55', 'sum(n, 1, 10)'],
    [algebra, '[1, -1; -1, 2]', '[2,1;1,1]^-1'], [algebra, '[1, -1; -1, 2]', '[2,1;1,1]⁻¹'], [algebra, '10', 'det([3,2;1,4])'], [algebra, '10', '|[3,2;1,4]|'], [algebra, '(3, 7)', '[1,2;3,4](1,1)'], [algebra, '(3, 7)', '[1,2;3,4]*(1,1)'], [algebra, '[7, 10; 15, 22]', '[1,2;3,4]^2'], [algebra, '11', 'dot((1,2),(3,4))'],
    [land, '16/3', 'volume(x y^2, 0, 2, 0, 1)']]) assert.equal(status(h, answer, text, variable), 'error', text);
  for (const [h, answer, text, variable] of [[calc, '26/3', '9 - 1/3'], [calc, '10', '√(36+64)'], [calc, '6', '3!'], [calc, '5 ln(5)/ln(2)', '5ln5/ln2'], [calc, '-2x exp(-x^2)', '-2xe^(-x²)', 'x'], [calc, '6x(x^2 + 1)^2', '6х(х²+1)²', 'x'], [calc, '0.5', '0,5'], [calc, '3x - 2', 'y = 3x-2', 'x'],
    [algebra, '[0.5, 0; 0, 1]', '1/2 [1, 0; 0, 2]'], [algebra, '(4, 6)', '(4;6)'], [algebra, '(4, 6)', '2(2, 3)']]) assert.equal(status(h, answer, text, variable), 'right', text);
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

test('parts of a sum that do not depend on x are computed once and change nothing', () => {
  close(last('T(x) = sum((-1)^n x^(2n+1)/factorial(2n+1), 0, 12)').fn(1.3), Math.sin(1.3), 'sine', 1e-12);
  close(value('sum(sum(n k, 1, 3), 1, 4)'.replace('k', '2')), 4 * 12, 'a sum in a sum'); close(value('a = 2', 'f(n) = a n', 'sum(f(n), 1, 3)'), 12, 'through a function');
  close(value('g(x) = sum(n^2 x, 1, 3)', 'sum(g(n) + n^2, 1, 2)'), 14 * 3 + 5, 'the inner variable is another one'); close(value('n = 5', 'sum(1, 1, n) + n'), 10, 'a row called n');
  const before = scene(['k = 1', 'S(x) = sum(k n x, 1, 3)']); close(buildScene([{ id: 0, text: 'k = 2' }, { id: 1, text: 'S(x) = sum(k n x, 1, 3)' }], before.language, before).items[1].fn(1), 12, 'a slider in the term');
});
