// The mode of chance: exact answers known in advance, experiments that repeat themselves and agree with the exact answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';
import { subject } from '../subjects/chance/subject.js';
import { lawOf, probability } from '../subjects/chance/exact.js';
import { choose, sharedDay } from '../subjects/chance/count.js';
import { hash, outcomes, shownOf, uniform } from '../subjects/chance/trials.js';
import { buildScene } from '../engine/scene.js';

const build = (...rows) => buildScene(rows.map((text, id) => ({ id, text })), subject.language);
const last = (...rows) => { const it = build(...rows).items.at(-1); assert.equal(it.error, undefined, `${rows}: ${it.error}`); return it; };
const near = (a, b, eps = 1e-12) => assert.ok(Math.abs(a - b) <= eps, `${a} instead of ${b}`);
const DICE = ['X = die(6)', 'Y = die(6)', 'Z = die(6)'];

test('probabilities that are known in advance', () => {
  for (const [row, value] of [
    ['P(X + Y = 7)', 6 / 36], ['P(X > 4)', 1 / 3], ['P(X + Y + Z = 9)', 25 / 216], ['P(X + Y + Z = 10)', 27 / 216],
    ['P(X = 6 | X + Y ≥ 10)', 3 / 6], ['P(X > 3, Y > 3)', 1 / 4], ['P(or(X = 6, Y = 6))', 11 / 36], ['P(not(X = 6))', 5 / 6],
    ['P(max(X, Y) = 6)', 11 / 36], ['P(X + X = 7)', 0], ['P(1 < X < 4)', 1 / 3], ['P(|X - Y| = 1)', 10 / 36], ['1 - P(X = 1)', 5 / 6],
  ]) near(last(...DICE, row).value, value);
  near(last('p = 0.3', 'C = coin(p)', 'D = coin(p)', 'P(C, D)').value, 0.09);
  near(last('P(die(6) + die(6) = 12)').value, 1 / 36); // two sources in one row
});

test('errors are said in words', () => {
  const error = (...rows) => build(...rows).items.at(-1).error;
  assert.match(error('X = die(6)', 'P(X)'), /события/);
  assert.match(error('X = die(6)', 'P(X = 1 | X > 6)'), /Условие/);
  assert.match(error('X = die(6)', 'cells(X)'), /двух бросков/);
  assert.match(error('hist(3)'), /случайная величина/);
  assert.match(error('coin(2)'), /от 0 до 1/);
  assert.match(error('die(2.5)'), /целое/);
});

test('experiments: the same seed repeats them, a new row and a new order change nothing', () => {
  const of = (built, name, seed = 1) => outcomes(built.byName.get(name).value, seed, 50), a = build('X = die(6)', 'Y = die(6)'), b = build('Q = coin(0.5)', 'Y = die(6)', 'X = die(6)');
  assert.deepEqual([of(a, 'X'), of(a, 'Y')], [of(b, 'X'), of(b, 'Y')]);
  assert.notDeepEqual(of(a, 'X'), of(a, 'Y'));
  assert.notDeepEqual(of(a, 'X'), of(a, 'X', 2));
  const [few, more] = [0.4, 0.6].map((p) => of(build(`C = coin(${p})`), 'C'));
  assert.ok(few.every((x, k) => x <= more[k])); // the same throws, a larger p only turns some zeros into ones
});

test('random numbers are uniform and independent', () => {
  const N = 20000, limit = 50; // chi-square with 24 degrees of freedom exceeds 50 about once in 700 cases; the seeds are fixed
  for (const [seed, one, two] of [[1, 'X/0', 'Y/0'], [2, 'X/0', 'X/1'], [77, 'S/0', 'S/1'], [3, 'C/0', 'D/0']]) {
    const pairs = Array(25).fill(0), steps = Array(25).fill(0), at = (name, k) => Math.floor(5 * uniform(seed, hash(name), k));
    for (let k = 1; k <= N; k++) { pairs[5 * at(one, k) + at(two, k)]++; steps[5 * at(one, k) + at(one, k + 1)]++; }
    for (const table of [pairs, steps]) { const chi = table.reduce((s, c) => s + (c - N / 25) ** 2 / (N / 25), 0); assert.ok(chi < limit, `${seed} ${one} ${two}: ${chi}`); }
  }
});

test('frequencies come to the exact answers', () => {
  const N = 10000;
  for (const row of ['P(X + Y = 7)', 'P(X + Y + Z = 10)', 'P(X > Y | X + Y > 6)']) for (const seed of [1, 2, 3]) {
    const { call, value } = last(...DICE, row), happened = call.args.map((v) => outcomes(v, seed, N)), given = call.given.map((v) => outcomes(v, seed, N));
    let yes = 0, all = 0;
    for (let k = 0; k < N; k++) if (given.every((g) => g[k])) { all++; yes += happened.every((g) => g[k] === 1); }
    near(yes / all, value, 4 * Math.sqrt((value * (1 - value)) / all));
  }
});

test('too many outcomes: the answer is an estimate and is called so', () => {
  const rows = Array.from({ length: 8 }, (_, k) => `X${k} = die(6)`), sum = rows.map((r) => r.split(' ')[0]).join(' + '), it = last(...rows, `P(${sum} > 28)`);
  assert.equal(probability(it.call.args, it.call.given).exact, false);
  near(it.value, (1 - 135954 / 6 ** 8) / 2, 0.02); // by symmetry; 135954 ways to make 28 with eight dice
  assert.match(subject.describe(it, null, {})[0], /точного ответа нет/);
});

test('laws, counting and the calendar', () => {
  const law = lawOf(last(...DICE, 'X + Y').value);
  assert.deepEqual(law.map(({ x }) => x), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  near(law.reduce((s, { p }) => s + p, 0), 1);
  assert.deepEqual([choose(5, 2), choose(10, 0), choose(10, 11), choose(40, 20)], [10, 1, 0, 137846528820]);
  near(sharedDay(23, 365), 0.5072972343239857);
  assert.ok(sharedDay(22, 365) < 0.5);
  assert.deepEqual([0, 0.01, 1].map((s) => shownOf({ options: {}, s })), [0, 1, 1000]);
});

test('lines under the rows', () => {
  const says = (...rows) => [subject.describe(last(...rows), null, { seed: 1, many: 100, exact: true })].flat();
  assert.match(says(...DICE, 'P(X + Y = 7)')[0], /^точно 1\/6 ≈ 0\.16667$/);
  assert.match(says(...DICE, 'P(X > 3)')[0], /^точно 0\.5$/);
  assert.match(says(...DICE, 'P(X > 3)')[1], /^в опытах 0\.\d+: \d+ из 100$/);
  assert.match(says('X = die(6)')[0], /^опыты: \d, \d/);
});

test('the harness of a course works with this mode', () => {
  const { checkScene, checkAnswer } = harness('chance');
  assert.equal(checkScene(['X = die(6)', 'k = 3'], ['P(X = k) = 1/6', 'k = 3']), true);
  assert.equal(checkAnswer({ answer: '1/6' }, 'P(1 = 1)').status, 'error');
  assert.equal(checkAnswer({ answer: '1/6' }, '0.1667').status, 'right');
});
