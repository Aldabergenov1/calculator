// Places where the calculator once gave a wrong number without a word: edges of a domain, corners, holes, walls and quick waves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';

const value = (mode, rows, expected, eps = 1e-5) => { const h = harness(mode); h.close(h.last(...rows).value, expected, rows.at(-1), eps); };
const refuses = (mode, rows, message) => { const it = harness(mode).scene(rows).items.at(-1); assert.match(it.error || `${JSON.stringify(it.value)} without an error`, message, rows.at(-1)); };

test('a derivative next to the edge and at a corner', () => {
  value('functions', ['f(x) = sqrt(x)', "f'(0.0015)"], 0.5 / Math.sqrt(0.0015));
  value('functions', ['f(x) = sin(x)', "f'(6283)"], Math.cos(6283));
  value('functions', ['f(x) = |x|', "f'(1)"], 1);
  refuses('functions', ['f(x) = |x|', "f'(0)"], /не определено/);
});

test('integrals: a wall, a wave, an upright edge', () => {
  refuses('surfaces', ['volume(1/x, 0, 1, 0, 1)'], /не сходится/);
  value('surfaces', ['volume(1/sqrt(x), 0, 1, 0, 1)'], 2);
  value('surfaces', ['volume(sin(50x)^2, 0, 1, 0, pi)'], Math.PI / 2);
  value('surfaces', ['arc((cos(t), sin(t)), 0, 2000pi)'], 2000 * Math.PI, 1e-6);
  value('surfaces', ['arc((t, sqrt(1 - t^2)), -1, 1)'], Math.PI);
  value('surfaces', ['r(t) = (t, sqrt(t))', 'F(x, y) = (y, x)', 'work(r, F, 0, 1)'], 1);
  value('surfaces', ['area((u cos(v), u sin(v), sqrt(1 - u^2)), 0, 1, 0, 2pi)'], 2 * Math.PI, 1e-3);
});

test('nothing is made up in a hole of a field or at the tip of a cone', () => {
  const whirl = 'F(x, y) = (-y/(x^2 + y^2), x/(x^2 + y^2))';
  refuses('surfaces', [whirl, 'curl(F, (0, 0))'], /не определена/);
  value('surfaces', [whirl, 'curl(F, (1, 0))'], 0);
  refuses('surfaces', ['f(x, y) = sqrt(x^2 + y^2)', 'gradient(f, (0, 0))'], /излом/);
});

test('close eigenvalues stay apart, a small turn has no real ones', () => {
  value('matrices', ['eigenvalues([2, 0; 0, 2.00001])'], [2.00001, 2], 1e-8);
  refuses('matrices', ['eigenvalues([1, -1e-5; 1e-5, 1])'], /Вещественных/);
});

test('the best price when the free bottom is far away', () => {
  value('descent', ['f(x, y) = (x - 9)^2 + y^2', 'g(x, y) = x - 8.5', 'bestprice(f, g)'], 1, 1e-4);
  value('descent', ['f(x, y) = (x - 9)^2 + y^2', 'g(x, y) = x - 8.5', 'dualvalue(f, g, 1)'], 0.25);
});

test('names, equations and formulas in two variables', () => {
  refuses('functions', ['constructor'], /Неизвестное имя/);
  refuses('matrices', ['x + y = 3'], /Слева от знака/);
  const { checkAnswer } = harness('functions'), spec = { answer: 'x + y - 1', variable: 'x, y' };
  assert.equal(checkAnswer(spec, '2x - 0.4').status, 'wrong');
  assert.equal(checkAnswer(spec, 'y + x - 1').status, 'right');
  assert.equal(checkAnswer({ answer: '90' }, 'k <= 90').status, 'error');
});
