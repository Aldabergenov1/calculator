// One qubit and a pair, checked against matrices of complex numbers that are written out here from the definitions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { half, answers } from '../subjects/qubit/pairs.js';
import { S as entropyOf, chance, chi, gain, ket, reach, written } from '../subjects/qubit/states.js';
import { capacity, damp, dephase, depolar, pass } from '../subjects/qubit/noise.js';
import { harness } from './harness.mjs';

const { last, close, scene } = harness('qubit'), value = (...rows) => last(...rows).value, deg = Math.PI / 180, H = (p) => (p > 0 && p < 1 ? -p * Math.log2(p) - (1 - p) * Math.log2(1 - p) : 0);
let state = 11; const random = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; }, direction = () => ket(Math.acos(2 * random() - 1), 2 * Math.PI * random());

// complex numbers [re, im], matrices as rows of them
const mul = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c], sum = (all) => all.reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
const product = (A, B) => A.map((row) => B[0].map((_, j) => sum(row.map((x, k) => mul(x, B[k][j]))))), trace = (A) => sum(A.map((row, k) => row[k]));
const vector = (t, f) => [[Math.cos(t / 2), 0], [Math.sin(t / 2) * Math.cos(f), Math.sin(t / 2) * Math.sin(f)]], outer = (v) => v.map((x) => v.map((y) => mul(x, [y[0], -y[1]])));
const matrixOf = ([x, y, z]) => [[[(1 + z) / 2, 0], [x / 2, -y / 2]], [[x / 2, y / 2], [(1 - z) / 2, 0]]], kron = (A, B) => A.flatMap((ra) => B.map((rb) => ra.flatMap((a) => rb.map((b) => mul(a, b)))));
const alike = (A, B, what) => A.forEach((row, i) => row.forEach((x, j) => x.forEach((v, k) => close(v, B[i][j][k], what, 1e-9)))), dagger = (A) => A[0].map((_, j) => A.map((row) => [row[j][0], -row[j][1]])), plus = (...all) => all[0].map((row, i) => row.map((_, j) => sum(all.map((A) => A[i][j])))), real = (rows) => rows.map((r) => r.map((x) => [x, 0]));

test('a state: its matrix, its eigenvalues, the probability of an answer', () => {
  for (let n = 0; n < 20; n++) {
    const t = Math.PI * random(), f = 2 * Math.PI * random(), a = ket(t, f), d = direction(), c = a.map((x) => x * random()), M = matrixOf(c); alike(matrixOf(a), outer(vector(t, f)), 'pure');
    close(trace(product(matrixOf(a), matrixOf(d)))[0], chance(a, d), 'Born', 1e-9);
    const det = M[0][0][0] * M[1][1][0] - M[0][1][0] ** 2 - M[0][1][1] ** 2, root = Math.sqrt(1 - 4 * det); close(entropyOf(c), H((1 + root) / 2), 'entropy', 1e-9);
  }
  close(value('chance(ket(60deg), ket(0))'), 0.75, '60 degrees'); assert.equal(written([0, 1, 0]), '[0.5, −0.5i; 0.5i, 0.5]'); assert.equal(written([0.4, -0.2, 0]), '[0.5, 0.2 + 0.1i; 0.2 − 0.1i, 0.5]');
  assert.match(scene(['S((1, 1, 0))']).items[0].error, /шаре/); assert.match(scene(['rho((0, 1, 0))']).items[0].error, /мнимыми/);
});

test('a pair: halves and answers from the vector of four numbers', () => {
  for (const t of [0, 20, 45, 70]) for (const [u, v] of [[0, 0], [90, 45], [30, 120]]) {
    const psi = [Math.cos(t * deg), 0, 0, Math.sin(t * deg)].map((x) => [x, 0]), P = outer(psi), J = answers(t * deg, u * deg, v * deg).m;
    [0, 180].forEach((a, i) => [0, 180].forEach((b, j) => close(trace(product(P, kron(outer(vector((u + a) * deg, 0)), outer(vector((v + b) * deg, 0)))))[0], J[i][j], `${t} ${u} ${v}`, 1e-9)));
    close(half(t * deg)[2], P[0][0][0] + P[1][1][0] - P[2][2][0] - P[3][3][0], 'half', 1e-9);
  }
  close(value('win(45deg, 90deg, 45deg)'), Math.cos(Math.PI / 8) ** 2, 'the game'); let most = 0; for (let t = 0; t <= 45; t += 5) for (let u = 0; u <= 180; u += 5) for (let v = 0; v <= 90; v += 5) most = Math.max(most, value(`win(${t}deg, ${u}deg, ${v}deg)`)); assert.ok(most < 0.8536);
  assert.ok(Math.max(...[0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].map((b) => [0, 1, 2, 3].filter((q) => (((a >> (q & 1)) & 1) ^ ((b >> (q >> 1)) & 1)) === +(q === 3)).length))) === 3); // answers agreed upon beforehand win three times of four
});

test('Holevo: no measurement brings more, the found direction is the best', () => {
  for (let n = 0; n < 60; n++) {
    const p = random(), a = direction().map((x) => x * random()), b = direction().map((x) => x * (n % 2 ? 1 : random())), bound = chi(p, a, b), best = reach(p, a, b); assert.ok(best <= bound + 1e-9);
    for (let k = 0; k < 40; k++) assert.ok(gain(p, a, b, direction()) <= best + 1e-6);
  }
  close(value('chi(0.5, ket(0), ket(90deg))'), 0.600876, 'the bound'); close(value('reach(0.5, ket(0), ket(90deg))'), 0.399124, 'the best', 1e-6); close(reach(0.5, [0, 0, 0], [0, 0, 0]), 0, 'nothing');
});

test('channels: the same as their matrices; capacities against a search', () => {
  const g = 0.3, r = Math.sqrt, kinds = [[damp(g), [real([[1, 0], [0, r(1 - g)]]), real([[0, r(g)], [0, 0]])]], [dephase(g), [real([[r(1 - g), 0], [0, r(1 - g)]]), real([[r(g), 0], [0, -r(g)]])]]];
  for (const [C, K] of kinds) for (let n = 0; n < 10; n++) { const a = direction(); alike(matrixOf(pass(C, a)), plus(...K.map((k) => product(product(k, matrixOf(a)), dagger(k)))), 'operators'); }
  close(capacity(depolar(0.2)), 1 - H(0.1), 'depolar'); close(capacity(dephase(0.3)), 1, 'dephase'); close(capacity(damp(1)), 0, 'all fall'); close(capacity(damp(0)), 1, 'nothing falls');
  for (const C of [damp(0.3), damp(0.7), depolar(0.4), dephase(0.2)]) { const most = capacity(C); const unit = (v) => v.map((x) => x / Math.hypot(...v)), near = (v, w) => unit(v.map((x) => x + w * (random() - 0.5))); let seen = 0, at = [0.5, direction(), direction()]; for (let n = 0; n < 8000; n++) { const w = n < 2000 ? 4 : 0.3, next = [n < 2000 ? random() : Math.min(1, Math.max(0, at[0] + 0.1 * (random() - 0.5))), near(at[1], w), near(at[2], w)], got = chi(next[0], pass(C, next[1]), pass(C, next[2])); if (got > seen) { seen = got; at = next; } } assert.ok(seen <= most + 1e-6 && seen > most - 0.003, `${seen} ${most}`); }
  const half = value('capacity(damp(0.5))'); assert.ok(half > 0.4 && half < 0.5, `${half}`);
});
