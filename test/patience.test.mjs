// What asks for too much work says so and lets the page live.
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildScene } from '../engine/scene.js';
import { within } from '../engine/patience.js';
import { SUBJECTS } from '../subjects/index.js';

const last = (mode, rows) => { const from = performance.now(), it = buildScene(rows.map((text, id) => ({ id, text })), SUBJECTS.find((s) => s.id === mode).language).items.at(-1); return { ...it, time: performance.now() - from }; };
const LONG = {
  functions: [['f(x) = sum(sin(n x)/n, 1, 100000)', 'area(f, 0, 1)'], ['integral(sin(1000000 x), 0, 1000)']],
};
for (const [mode, all] of Object.entries(LONG)) for (const rows of all) test(`too long: ${rows.join(' | ')}`, () => {
  const { error, time } = last(mode, rows);
  assert.match(error ?? 'no error', /Слишком долгий счёт|переменн|аргумент/); assert.ok(time < 8000, `${time.toFixed(0)} ms`);
});
test('the limit ends with the work, the rows that are quick are as before', () => {
  assert.match(within(0, () => last("functions", ["sum(1/n, 1, 90000)"]).error), /Слишком долгий/);
  assert.equal(last('functions', ['sum(1/n^2, 1, 1000)']).error, undefined);
  assert.ok(Math.abs(last('functions', ['f(x) = x^2', 'integral(f, 0, 3)']).value - 9) < 1e-9);
});
