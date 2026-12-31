// The mode of chance: exact answers known in advance, experiments that repeat themselves and agree with the exact answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';
import { subject } from '../subjects/chance/subject.js';
import { lawOf, probability } from '../subjects/chance/exact.js';
import * as L from '../subjects/chance/laws.js';
import { choose, sharedDay } from '../subjects/chance/count.js';
import { reach } from '../subjects/chance/many.js';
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
  const rows = Array.from({ length: 8 }, (_, k) => `X${k} = die(6)`), names = rows.map((r) => r.split(' ')[0]), sum = names.join(' + '), it = last(...rows, `P(${names.join(' ')} > 2000)`);
  near(last(...rows, `P(${sum} > 28)`).value, (1 - 135954 / 6 ** 8) / 2); // a sum is taken apart; by symmetry; 135954 ways to make 28 with eight dice
  assert.equal(probability(it.call.args, it.call.given).exact, false);
  let ways = new Map([[1, 1]]); for (const _ of rows) { const next = new Map(); for (const [p, n] of ways) for (let k = 1; k < 7; k++) next.set(p * k, (next.get(p * k) || 0) + n); ways = next; }
  near(it.value, [...ways].reduce((s, [p, n]) => s + (p > 2000 ? n : 0), 0) / 6 ** 8, 0.02);
  assert.match(subject.describe(it, null, {})[0], /точно посчитать не умею, 20000 опытов/);
});

test('laws, counting and the calendar', () => {
  const law = lawOf(last(...DICE, 'X + Y').value).points;
  assert.deepEqual(law.map(({ x }) => x), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  near(law.reduce((s, { p }) => s + p, 0), 1);
  assert.deepEqual([choose(5, 2), choose(10, 0), choose(10, 11), choose(40, 20)], [10, 1, 0, 137846528820]);
  near(sharedDay(23, 365), 0.5072972343239857);
  assert.ok(sharedDay(22, 365) < 0.5);
  assert.deepEqual([0, 0.01, 1].map((s) => shownOf({ options: {}, s })), [0, 1, 1000]);
});

test('special functions and laws against numbers known in advance', () => {
  near(L.phi(1.959963984540054), 0.975, 1e-12); near(L.phi(-5), 2.866515718791939e-7, 1e-18); near(L.phi(1) - L.phi(-1), 0.6826894921370859, 1e-12);
  for (const u of [1e-6, 0.01, 0.3, 0.5, 0.9, 0.999]) near(L.phi(L.phiInverse(u)), u, 3e-9);
  near(L.betaPart(8, 4, 0.5), 0.11328125, 1e-12); // 232/2048: at least 8 heads in 11 tosses
  near(L.gammaParts(3, 2)[0], 1 - 5 * Math.exp(-2), 1e-13); near(L.studentLaw(4).cdf(2.7764451051977987), 0.975, 1e-10); near(L.studentLaw(1).cdf(1), 0.75, 1e-12);
  for (const law of [L.normalLaw(1, 2), L.gammaLaw(2.5, 1.5), L.betaLaw(2, 5), L.uniformLaw(-1, 3), L.studentLaw(5), L.cauchyLaw(0, 1)]) {
    for (const u of [0.02, 0.3, 0.5, 0.8, 0.99]) near(law.cdf(law.pick(u, 1 - u)), u, 2e-4);
    const x = law.pick(0.4, 0.6), h = 1e-5; near((law.cdf(x + h) - law.cdf(x - h)) / (2 * h), law.pdf(x), 1e-5); // the density is the slope of the cdf
  }
  const total = (law) => law.probs.reduce((a, b) => a + b, 0);
  for (const [law, mean, variance] of [[L.binomialLaw(10, 0.3), 3, 2.1], [L.binomialLaw(1000, 0.001), 1, 0.999], [L.geometricLaw(0.2), 5, 20], [L.poissonLaw(3.7), 3.7, 3.7], [L.matchesLaw(12), 1, 1], [L.matchesLaw(1), 1, 0]]) { near(total(law), 1, 1e-10); near(law.mean, mean, 1e-8); near(law.sd ** 2, variance, 1e-7); }
});

test('sums of independent copies', () => {
  const dice = L.sumLaw(L.evenLaw(6), 10), direct = L.sumLaw(L.evenLaw(6), 100);
  near(dice.mean, 35, 1e-9); near(dice.sd ** 2, (10 * 35) / 12, 1e-8); near(dice.probs[0], 6 ** -10, 1e-14); near(direct.mean, 350, 1e-6); near(direct.sd ** 2, 3500 / 12, 1e-5);
  const two = L.sumLaw(L.uniformLaw(0, 1), 2), twelve = L.sumLaw(L.uniformLaw(0, 1), 12);
  near(two.cdf(1), 0.5, 1e-6); near(two.cdf(0.5), 0.125, 1e-5); near(two.pdf(1), 1, 2e-3); near(twelve.mean, 6, 1e-9); near(twelve.sd, 1, 1e-5);
  near(L.sumLaw(L.normalLaw(1, 2), 9).sd, 6); near(L.sumLaw(L.gammaLaw(1, 2), 5).cdf(2), L.gammaParts(5, 4)[0], 1e-12);
});

test('E, Var, Cov of discrete values', () => {
  for (const [row, value] of [['E(X)', 3.5], ['Var(X)', 35 / 12], ['E(X + Y)', 7], ['Var(X + Y)', 35 / 6], ['Var(X + X)', 35 / 3], ['E(X Y)', 12.25], ['E(max(X, Y))', 161 / 36], ['E(X | X > 3)', 5], ['Cov(X, X + Y)', 35 / 12], ['corr(X, X + Y)', Math.SQRT1_2], ['Cov(X + Y, X - Y)', 0], ['E(X = 6)', 1 / 6], ['sd(X)^2', 35 / 12],
    ['E(sum(X, 10))', 35], ['E(collect(6))', 14.7], ['E(geometric(0.25))', 4], ['P(geometric(0.5) > 3)', 1 / 8], ['P(poisson(1) = 0)', Math.exp(-1)], ['P(matches(5) = 0)', 44 / 120], ['E(values([0, 10; 0.9, 0.1]))', 1], ['P(binomial(10, 0.25) ≥ 5)', 0.07812690734863281], ['E(3)', 3]]) near(last(...DICE, row).value, value, 1e-8);
});

test('continuous values: one and two sources, conditions, means, tails', () => {
  const Z = 'Z = normal(0, 1)', W = 'W = normal(0, 1)', U = 'U = uniform(0, 1)', V = 'V = uniform(0, 1)', phi = (x) => L.phi(x);
  for (const [rows, value, eps] of [
    [[Z, 'P(Z^2 > 2)'], 2 * phi(-Math.SQRT2), 1e-9], [[Z, 'P(-1 < Z < 1)'], phi(1) - phi(-1), 1e-9], [[Z, 'E(Z^2)'], 1, 1e-8], [[Z, 'E(Z^4)'], 3, 1e-6], [[Z, 'E(|Z|)'], Math.sqrt(2 / Math.PI), 1e-4], [[Z, 'P(Z > 1 | Z > 0)'], 2 * phi(-1), 1e-9],
    [[Z, 'E(Z | Z > 1)'], Math.exp(-0.5) / Math.sqrt(2 * Math.PI) / phi(-1), 1e-4], [[Z, 'Var(3 Z + 1)'], 9, 1e-6], [[U, 'Var(U)'], 1 / 12, 1e-12], [[U, 'E(U^2)'], 1 / 3, 1e-6], [[U, 'E(U > 0.3)'], 0.7, 1e-6],
    [['T = exponential(2)', 'P(T > 1)'], Math.exp(-2), 1e-9], [['T = exponential(2)', 'P(T > 1.5 | T > 0.5)'], Math.exp(-2), 1e-9], [[U, 'P(-ln(U) > 1)'], Math.exp(-1), 1e-9],
    [[U, V, 'P(U + V < 0.5)'], 0.125, 1e-6], [[U, V, 'P(|U - V| < 0.25)'], 7 / 16, 1e-6], [[U, V, 'E(max(U, V))'], 2 / 3, 1e-4], [[Z, W, 'P(Z + W > 1)'], phi(-Math.SQRT1_2), 1e-6], [[Z, W, 'P(Z > 0, W > 0)'], 0.25, 1e-6], [[Z, W, 'corr(Z, 0.6 Z + 0.8 W)'], 0.6, 1e-6], [[Z, W, 'P(Z > 0 | W > Z)'], 0.25, 1e-6],
    [[U, V, 'P(max(U, V) > 0.5, min(U, V) < 0.5, |U - V| < 0.5)'], 0.25, 2e-5], [[Z, W, 'E(0.6 Z + 0.8 W | 1.99 < Z < 2.01)'], 1.2, 1e-4], [[W, Z, 'E(0.6 Z + 0.8 W | 1.99 < Z < 2.01)'], 1.2, 1e-4],
    [[U, V, 'Cov(U, U V)'], 1 / 24, 1e-6], [['X = die(6)', U, 'P(X + U > 6.5)'], 1 / 12, 1e-7], [['p = beta(1, 1)', 'K = binomial(10, p)', 'P(K = 7)'], 1 / 11, 1e-6], [['p = beta(1, 1)', 'K = binomial(10, p)', 'E(p | K = 7)'], 8 / 12, 1e-5], [['p = beta(1, 1)', 'K = binomial(10, p)', 'E(K)'], 5, 1e-5],
  ]) { const it = last(...rows); near(it.value, value, eps); }
  const error = (...rows) => build(...rows).items.at(-1).error;
  assert.match(error('X = cauchy(0, 1)', 'E(X)'), /нет среднего/); assert.match(error('X = cauchy(0, 1)', 'E(2 X + 1)'), /нет среднего/); assert.match(error('X = student(2)', 'Var(X)'), /нет дисперсии/);
});

test('small parameters, far tails, means that do not exist', () => {
  const Z = 'Z = normal(0, 1)', two = (law) => [`X = ${law}`, `Y = ${law}`], none = /нет среднего/, wide = /нет дисперсии/;
  for (const [rows, value, eps] of [
    [['P(chi2(1) < 0)'], 0, 0], [['P(beta(0.5, 0.5) > 1)'], 0, 0], [['P(chi2(1000000) > 1002000)'], 0.07871866, 1e-6], [[Z, 'P(Z = 0)'], 0, 0], [['P(normal(100, 1) = 100)'], 0, 0],
    [['X = student(5)', 'E(X^4)'], 25, 1e-6], [['X = student(4)', 'E(X^2)'], 2, 1e-8], [['X = student(3)', 'Var(X)'], 3, 1e-9], [['X = student(7)', 'E(X^6)'], 7 ** 3 * 15 / (5 * 3 * 1), 1e-3],
    [[...two('chi2(1)'), 'P(X/Y < 1)'], 0.5, 1e-6], [['Q = beta(0.5, 0.5)', 'K = binomial(10, Q)', 'P(K = 0)'], 0.17619705200195312, 1e-7],
    [['E(1.9^geometric(0.5))'], 19, 1e-9], [['E(1/sqrt(uniform(0, 1)))'], 2, 1e-7], [[Z, 'E(exp(3 Z))'], Math.exp(4.5), 1e-6], [[Z, 'E(Z^12)'], 10395, 1e-3], [['E(sqrt(chi2(1)))'], Math.sqrt(2 / Math.PI), 1e-8], [['E(1/sqrt(|normal(0, 1)|))'], 1.7200799, 1e-6],
    [['E(max(uniform(0, 1), uniform(0, 1), uniform(0, 1)))'], 0.75, 1e-9], [[...two('exponential(1)'), 'Z = exponential(1)', 'P(X + Y + Z > 5)'], 0.12465201948308113, 1e-6], [['G = coin(0.3)', Z, 'P(2 G + Z > 1)'], 0.3 * L.phi(1) + 0.7 * L.phi(-1), 1e-8],
  ]) near(last(...rows).value, value, eps);
  for (const [rows, words] of [[['E(2^geometric(0.5))'], none], [['E(1/normal(0, 1))'], none], [['E(1/normal(1, 1))'], none], [['E(1/uniform(0, 1))'], none], [['Var(1/sqrt(uniform(0, 1)))'], wide], [[...two('normal(0, 1)'), 'E(X/Y)'], none], [[...two('uniform(0, 1)'), 'E(1/|X - Y|)'], none], [['X = student(4)', 'Var(X^2)'], wide]]) assert.match(build(...rows).items.at(-1).error ?? '', words, String(rows));
});

test('what is taken apart agrees with the integral over the sources', () => {
  // a quadratic term with a negligible factor cannot be taken apart, so the same number comes the long way
  for (const [rows, f] of [[['X = normal(1, 2)', 'W = normal(0, 1)'], (t) => `corr(X, 0.5 X - W${t})`], [['M = normal(500, 20)', 'X = normal(M, 50)'], (t) => `E(M${t} | X > 580)`], [['G = coin(0.5)', 'X = normal(0, 1)', 'W = normal(0, 1)'], (t) => `Var(3 G - X + W/2${t})`], [['X = exponential(1)', 'W = exponential(0.5)'], (t) => `P(X < W${t})`]]) {
    const x = rows.at(-1)[0]; near(last(...rows, f('')).value, last(...rows, f(` + 1e-13 ${x}^2`)).value, 2e-4 * Math.max(1, Math.abs(last(...rows, f('')).value) / 100));
  }
  assert.equal(last('X = die(6)', 'Var(X = 6)').value.toFixed(9), (5 / 36).toFixed(9));
});

test('no row takes long: samples of any size, sliders at their ends', () => {
  const slow = process.env.CI ? 4 : 1, t = performance.now(), it = last('D = sample(normal(0, 1), 2000)', 'E(median(D))');
  assert.match(subject.describe(it, null, { seed: 1, many: 10000 })[0], /умею, 400 опытов/);
  for (const [name, values, ...rows] of [['r', [-1, 0, 1], 'X = normal(0, 1)', 'W = normal(0, 1)', 'Y = r X + sqrt(1 - r^2) W', 'dots(X, Y)', 'ellipse(X, 0.5 X + Y)', 'corr(X, 2 X + Y)'], ['w', [0, 0.02, 1], 'X = uniform(0, 1)', 'Y = uniform(0, 1)', 'level(X, Y, |X - Y|, w)', 'P(|X - Y| < w)'], ['a', [0.05, 60], 'Q = beta(a, a)', 'bets(binomial(100, 0.5), binomial(100, Q), 60)']])
    for (const v of values) { const start = performance.now(); for (const it of build(`${name} = ${v}`, ...rows).items) assert.equal(it.error, undefined, `${it.text} ${v}`); assert.ok(performance.now() - start < 250 * slow, `${rows.at(-1)} ${name} = ${v}`); }
  assert.ok(performance.now() - t < 4000 * slow);
});

test('the page in one file computes the same', async () => {
  const { script } = await import('../bundle.mjs'), code = script(new URL('../', import.meta.url), 'test/glue.js');
  const items = new Function(`${code}\nreturn m_test_glue_js.run;`)()(['X = exponential(0.5)', 'Y = exponential(1)', 'P(X < Y)', 'E(max(X, Y))', 'hist(X + Y)']);
  assert.deepEqual(Array.from(items, (it) => it.error), Array(5).fill(undefined)); near(items[2].value, 1 / 3, 1e-9);
});

test('the keys of a die and a coin', () => {
  const [[, die], [, coin]] = subject.keys;
  assert.deepEqual([coin(['']), die(['X = coin(0.5)', 'hist(X)']), die(['X = die(6)', 'Y = X^2'])], [['X = coin(0.5)', 'hist(X)'], ['Y = die(6)'], ['Z = die(6)']]);
  assert.equal(build(...coin([''])).items.at(-1).error, undefined);
});

test('quantiles, the gap between buses, strips keep their areas', () => {
  for (const [row, value] of [['quantile(exponential(1), 0.5)', Math.log(2)], ['quantile(normal(50, 4), 0.975)', 50 + 4 * 1.959963984540054], ['quantile(beta(8, 4), 0.5)', 0.6761955374148125], ['quantile(binomial(10, 0.5), 0.5)', 5], ['quantile(cauchy(0, 1), 0.75)', 1]]) near(last(row).value, value, 1e-6);
  const lines = subject.describe(last('stop(0.5)'), null, { seed: 1, many: 10000 }), [gap, wait] = [/опытах ([\d.]+)/.exec(lines[0])[1], /опытах ([\d.]+)/.exec(lines[1])[1]].map(Number);
  near(gap, 4, 0.15); near(wait, 2, 0.1);
  for (const { ends, tall, p } of last('strips(x^2, uniform(0, 1), 12, 0.4)').shape.list) { near((ends[1] - ends[0]) * tall, p, 1e-12); near(p, 1 / 12, 1e-12); }
});

test('two values: the mean under X = x, the long axis of a cloud', () => {
  const X = 'X = normal(0, 1)', E = 'E1 = normal(0, 1)', it = last(X, E, 'cut(X, X^2 + E1, 1.5)').shape;
  for (const [x, m] of it.road) near(m, x * x, 1e-6);
  near(last('X = uniform(0, 1)', 'Y = uniform(0, 1)', 'cut(X, max(X, Y), 0.5)').shape.handles[0].at[1], (1 + 0.25) / 2, 1e-4);
  const { turn, long, short } = last(X, E, 'ellipse(X, 0.6 X + 0.8 E1)').shape;
  near(turn, Math.PI / 4, 1e-6); near(long ** 2, 1.6, 1e-6); near(short ** 2, 0.4, 1e-6);
});

test('walks and ruin: the formula against a system of equations', () => {
  for (const [p, a, b] of [[0.5, 3, 10], [18 / 37, 20, 40], [0.6, 2, 9]]) { // h(k) = p h(k + 1) + q h(k - 1), solved by going over it many times
    let h = Array.from({ length: b + 1 }, (_, k) => k / b);
    for (let j = 0; j < 20000; j++) for (let k = 1; k < b; k++) h[k] = p * h[k + 1] + (1 - p) * h[k - 1];
    near(reach(p, a, b), h[a], 1e-9);
  }
  near(reach(18 / 37, 100, 200), 1 / (1 + (19 / 18) ** 100), 1e-12);
  const [, tried] = subject.describe(last('ruin(0.5, 3, 10)'), null, { seed: 1, many: 1000 }); near(Number(/опытах ([\d.]+)/.exec(tried)[1]), 0.3, 0.05);
  const [, band] = subject.describe(last('funnel(normal(0, 1), 100, 0.2)'), null, { seed: 1, many: 1000 }); near(Number(/опытах ([\d.]+)/.exec(band)[1]), 0.0455, 0.03);
});

test('statistics: samples, exact laws of the mean and the variance, relabeling, likelihood', () => {
  const D = 'D = sample(normal(2, 3), 5)';
  for (const [rows, value, eps] of [[[D, 'E(mean(D))'], 2, 1e-9], [[D, 'sd(mean(D))'], 3 / Math.sqrt(5), 1e-9], [[D, 'E(var(D))'], 9, 1e-9], [[D, 'E(sqrt(var(D)))'], 3 * 0.9399856029866254, 1e-6], [['mean((2, 4, 4, 6, 9))'], 5, 1e-12], [['var((2, 4, 4, 6, 9))'], 7, 1e-12], [['median((2, 9, 4, 6))'], 5, 1e-12],
    [['E(mean(sample(die(6), 4)))'], 3.5, 1e-9], [['P(mean(sample(coin(0.5), 100)) ≥ 0.6)'], 0.028443966820490395, 1e-9], [['E(mean(resample((1, 2, 6))))'], 3, 1e-9], [['P(chi2(5) > 4)'], 0.5494159513527802, 1e-9], [['P(relabel((3, 4), (1, 2)) ≥ 2)'], 1 / 6, 1e-12], [['misfit((1, 2, 3, 4, 5, 6, 6, 6), die(6))'], 2.5, 1e-9]]) near(last(...rows).value, value, eps);
  // two numbers of one sample know about each other, so their joint law is left to experiments
  const it = last(D, 'P(mean(D) > 2, var(D) > 9)'); assert.equal(probability(it.call.args, it.call.given).exact, false);
  const t = last(D, 'P(|(mean(D) - 2)/sqrt(var(D)/5)| < 2.7764451)'); near(t.value, 0.95, 0.01); // Student with 4 degrees of freedom
  near(last('likelihood(exponential(x), (0.5, 1.5, 1, 3), 1, 0.05, 3)').shape.best, 2 / 3, 1e-6); near(last('likelihood(binomial(10, x), 7, 0.5, 0, 1)').shape.best, 0.7, 1e-6);
  const cover = (row) => Number(/ ([\d.]+):/.exec(subject.describe(last(row), null, { seed: 3, many: 10000 })[0])[1]);
  near(cover('intervals(normal(0, 1), 5, 0.95)'), 0.95, 0.02); near(cover('intervals(normal(0, 1), 5, 0.95, 0)'), 0.878, 0.025);
  near(Number(/опытах ([\d.]+)/.exec(subject.describe(last('fan(0.5, 1, 1, 10, 3)'), null, { seed: 1, many: 1000 })[0])[1]), last('fan(0.5, 1, 1, 10, 3)').shape.sd, 0.01);
});

test('Bayes: a random parameter, weights, curves of opinion, bets', () => {
  const Q = 'Q = beta(1, 1)', K = 'K = binomial(10, Q)';
  for (const [rows, value, eps] of [[[Q, K, 'P(K = 7)'], 1 / 11, 1e-7], [[Q, K, 'E(Q | K = 7)'], 2 / 3, 1e-7], [[Q, K, 'sd(Q | K = 7)'], Math.sqrt(32 / (144 * 13)), 1e-6], [['Q = beta(8, 4)', 'C1 = coin(Q)', 'C2 = coin(Q)', 'P(C2 = 1 | C1 = 1)'], 9 / 13, 1e-7]]) near(last(...rows).value, value, eps);
  const shape = last('Q = uniform(0, 1)', K, 'hist(Q | K = 7)').shape.law, exactly = L.betaLaw(8, 4); for (const x of [0.2, 0.45, 0.7, 0.9]) near(shape.pdf(x), exactly.pdf(x), 2e-3); // smooth, no comb
  const level = last('M = normal(500, 20)', 'X = normal(M, 50)', 'hist(M | X > 580)').shape.law; near(level.mean, 514.309, 0.01); near(level.pdf(514), 0.02123077, 1e-4);
  near(last('weigh((1, 1, 1), (0.1, 0.2, 0.7))').shape.after[2], 0.7, 1e-12);
  const says = (row) => [subject.describe(last(row), null, { seed: 1, many: 1000, exact: true })].flat().join(' ').replaceAll('−', '-').match(/-?\d+(\.\d+)?/g).map(Number);
  const curves = says('update(coin(x), (1, 0, 1, 1, 1, 0, 1, 1, 0, 1), beta(1, 1), 0, 1)'); near(curves[0], 2 / 3, 1e-4); near(curves[1], 0.131, 1e-3); near(curves[2], 0.7, 1e-4);
  assert.deepEqual(says('update(coin(x), (0, 0, 0, 1, 1, 1, 1, 1, 1, 1), beta(1, 1), 0, 1)'), curves); // the order means nothing
  const [m, s] = says('update(normal(x, 5), (181, 179), normal(170, 10), 100, 250)'), w = 1 / 100 + 2 / 25; near(m, (170 / 100 + 360 / 25) / w, 0.05); near(s, 1 / Math.sqrt(w), 5e-3);
  const { p, q } = last('bets(binomial(100, 0.5), binomial(100, uniform(0, 1)), 60)').shape; near(q, 1 / 101, 1e-7); near(p, 0.010843866711637987, 1e-12);
  const [top, middle, mean] = last('marks(beta(3, 9))').shape.places; near(top, 0.2, 1e-6); near(L.betaLaw(3, 9).cdf(middle), 0.5, 1e-9); near(mean, 0.25, 1e-12);
});

test('Bayes: intervals cover on average over the prior; groups pulled together err less', () => {
  const says = (row, seed) => [subject.describe(last(row), null, { seed, many: 10000, exact: true })].flat().join(' ').match(/\d+(\.\d+)?/g).map(Number);
  for (const row of ['credible(20, 0.95, 1, 1)', 'credible(20, 0.95, 3, 9)', 'credible(5, 0.8, 1, 1)']) near(says(row, 2)[0], row.includes('0.8') ? 0.8 : 0.95, 0.025);
  for (let seed = 1; seed < 6; seed++) { const [, , , raw, near_] = says('shrink(500, 20, 100)', seed); assert.ok(near_ < raw / 2); }
  const it = last('fan(0.5, 1, 1, 10, 3, 20)').shape, square = 2 * 9 * (1 + 49 / 81 + 25 / 81 + 9 / 81 + 1 / 81); near(it.usual, (0.5 * square) / (square + 20), 1e-9);
});

test('EM never loses likelihood; the walk of Metropolis comes to the curve', () => {
  for (const row of ['em((0, 5), (1, 2), 30)', 'em((0, 5, 10), (9, 11, 2), 60)', 'em((0, 3), (3, 3.1), 60)', 'em((0, 5, 10), (4, 6), 40)']) for (let seed = 1; seed <= 25; seed++) {
    const { shape } = last(row), { road } = subject.language.shapes.em.road(shape, seed); road.slice(1).forEach((r, k) => assert.ok(r.log >= road[k].log - 1e-9, `${row} ${seed} ${k}`));
    near(road.at(-1).bells.reduce((a, b) => a + b.w, 0), 1, 1e-9);
  }
  const { shape } = last('chain(x^7 (1 - x)^3, 0.5, 0.35, 0, 1)'), all = []; near(shape.mean, 8 / 12, 1e-9); near(shape.sd, Math.sqrt(32 / (144 * 13)), 1e-9);
  for (let seed = 1; seed <= 20; seed++) all.push(...subject.language.shapes.chain.road(shape, seed, 10000).places.slice(100));
  const law = L.betaLaw(8, 4), m = all.reduce((a, b) => a + b) / all.length; near(m, 8 / 12, 2e-3); near(all.reduce((a, x) => a + (x - m) ** 2, 0) / all.length, 32 / (144 * 13), 4e-4);
  for (const x of [0.4, 0.55, 0.7, 0.85]) near(all.filter((v) => v < x).length / all.length, law.cdf(x), 6e-3);
});

test('laws of computed values: their cdf and density', () => {
  const law = (...rows) => lawOf(last(...rows).value), Z = 'Z = normal(0, 1)', U = 'U = uniform(0, 1)', V = 'V = uniform(0, 1)';
  const square = law(U, 'U^2'), sum = law(U, V, 'U + V'), two = law(Z, 'W = normal(0, 1)', 'Z + 2 W');
  for (const x of [0.1, 0.5, 0.8]) { near(square.cdf(x), Math.sqrt(x), 3e-3); near(sum.cdf(x), (x * x) / 2, 4e-3); near(two.cdf(x), L.phi(x / Math.sqrt(5)), 4e-3); }
  near(square.pdf(0.25), 1, 0.02); near(sum.pdf(1), 1, 0.02); near(two.pdf(0), 1 / Math.sqrt(10 * Math.PI), 0.004);
  const least = law('X = exponential(0.5)', 'Y = exponential(1)', 'min(X, Y)');
  for (const x of [0.2, 0.5, 1, 1.5, 2]) { near(least.cdf(x), 1 - Math.exp(-1.5 * x), 0.01); near(least.pdf(x) / (1.5 * Math.exp(-1.5 * x)), 1, 0.06); }
  assert.deepEqual(law(U, 'U > 0.3').points.map(({ x }) => x), [0, 1]);
  near(law(U, 'floor(3 U)').points[1].p, 1 / 3, 1e-6);
});

test('lines under the rows', () => {
  const says = (...rows) => [subject.describe(last(...rows), null, { seed: 1, many: 100, exact: true })].flat();
  assert.match(says(...DICE, 'P(X + Y = 7)')[0], /^точно 1\/6 ≈ 0\.16667$/);
  assert.match(says(...DICE, 'P(X > 3)')[0], /^точно 0\.5$/);
  assert.match(says(...DICE, 'P(X > 3)')[1], /^в опытах 0\.\d+: \d+ из 100$/);
  assert.match(says('X = die(6)')[0], /^опыты: \d, \d/);
  assert.match(says(...DICE, 'E(X)')[0], /^точно 3\.5$/);
  assert.match(says(...DICE, 'E(X)')[1], /^в опытах 3\.\d/);
});

test('the harness of a course works with this mode', () => {
  const { checkScene, checkAnswer } = harness('chance');
  assert.equal(checkScene(['X = die(6)', 'k = 3'], ['P(X = k) = 1/6', 'k = 3']), true);
  assert.equal(checkAnswer({ answer: '1/6' }, 'P(1 = 1)').status, 'error');
  assert.equal(checkAnswer({ answer: '1/6' }, '0.1667').status, 'right');
});

test('one value reached by several sums is one column, conditions on a normal value do not break its law', () => {
  const signs = ['A', 'B', 'C', 'D', 'F', 'G'].map((n) => `${n} = 2 coin(0.5) - 1`), third = lawOf(last(...signs, 'T = (3 A + B + 4 C + 2 D + 5 F - G)/6').value).points;
  assert.equal(third.length, 17); third.forEach(({ x }, k) => near(x, (k - 8) / 3, 1e-9)); near(third.reduce((s, { p }) => s + p, 0), 1);
  const items = build('G = coin(0.3)', 'X = normal(4 G, 1)', 'A = G = 1').items, given = lawOf(items[1].value, [items[2].value]); near(given.mean, 4, 1e-9); near(given.sd, 1, 1e-9);
  assert.ok(Math.abs(last('C = normal(0, 1)', 'X = C + normal(0, 1)/2', 'Y = C + normal(0, 1)/2', 'corr(X, Y | -0.1 < C < 0.1)').value - 0.0132) < 0.002);
});

test('nothing false is called exact: jumps along one source, values far apart, narrow events, a heavy tail under a condition', () => {
  const at = (value, eps, ...rows) => { const it = last(...rows); near(it.value, value, eps); };
  const XY = ['X = uniform(0, 1)', 'Y = uniform(0, 1)'];
  at(0.375, 1e-6, ...XY, 'E(X Y | X > 0.5)'); at(0.25, 1e-6, ...XY, 'E(X (Y > 0.5))'); at(2, 1e-5, 'X = exponential(1)', 'Y = exponential(1)', 'E(X Y | X > 1)'); at(4.29788, 1e-4, 'X = uniform(2, 5)', 'Y = normal(X, 1)', 'E(Y | Y > X)');
  at(2, 0, 'Y = 2^geometric(0.5)', 'quantile(Y, 0.5)'); at(0.25, 1e-9, 'Y = 2^geometric(0.5)', 'Z = 2^geometric(0.5)', 'P(Y + Z < 5)'); at(0.3, 1e-12, 'X = values([1, 2, 100000000000; 0.3, 0.3, 0.4])', 'P(X = 2)');
  at(8.8649e-5, 1e-8, 'P(2.99 < normal(0, 1) < 3.01)'); at(2.35884e-4, 1e-8, 'P(60 < exponential(0.1) < 61)'); at(0, 0, 'P(normal(0, 1) = 3)'); at(0.99950, 1e-5, 'X = exponential(1)', 'P(X < 1.001 | X > 1)/0.001');
  at(0.352057, 1e-5, 'X = normal(0, 1)', 'h = 0.0001', 'P(0.5 < X < 0.5 + h)/h'); at(0.99995, 3e-5, 'X = exponential(1)', 'h = 0.0001', 'P(X < 1 + h | X > 1)/h'); at(1, 1e-3, 'P(0.5 < uniform(0, 1) < 0.50001)/0.00001');
  assert.match(build('X = student(1)', 'E(X | X > 0)').items[1].error, /нет среднего/);
  at(10, 1e-12, 'X = normal(5, 10)', 'Y = normal(5, 20)', 'sd(X + 0 Y)');
  const began = performance.now(); last('X = normal(170, 7)', 'Y = normal(160, 6)', 'N = geometric(0.1)', 'P(X/Y > 1 + N/100)'); assert.ok(performance.now() - began < 5000);
});

test('while a hand moves something the answers are rougher but close, and then exact again', () => {
  const rows = [['X = uniform(0, 1)', 'Y = uniform(0, 1)', 'P(X^2 + Y^2 < 1)', Math.PI / 4], ['R = sqrt(-2 ln(U))', 'a = uniform(0, 2 pi)', 'U = uniform(0, 1)', 'P(R cos(a) > 1)', 0.158655]];
  for (const list of rows) {
    const value = list.at(-1), of = () => last(...list.slice(0, -1)).value;
    subject.hasten(true); let rough; try { rough = of(); } finally { subject.hasten(false); }
    near(rough, value, 3e-3); near(of(), value, 1e-5);
  }
});

test('a law found through two sources, one of which sets the law of the other', () => {
  const law = lawOf(build('M = exponential(1)', 'X = uniform(0, M)', 'X M').items.at(-1).value); // P(U M² < t) = 1 - E(1 - t/M²)+
  const N = 4e5; let sum = 0; for (let k = 0; k < N; k++) { const m = -Math.log((k + 0.5) / N); sum += Math.min(1, 1 / m ** 2); }
  near(law.cdf(1), sum / N, 0.02);
});
