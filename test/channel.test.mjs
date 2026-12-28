// Channels and codes with answers known exactly or found by going through everything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decode, distances, encode, guilty, randomCode, syndrome, votes } from '../subjects/channel/codes.js';
import { grid, lloyd, under } from '../subjects/channel/analog.js';
import { peel, sparse } from '../subjects/channel/graphs.js';
import { CAT } from '../subjects/channel/picture.js';
import { harness } from './harness.mjs';

const { last, close, scene } = harness('channel'), value = (...rows) => last(...rows).value, H = (p) => (p > 0 && p < 1 ? -p * Math.log2(p) - (1 - p) * Math.log2(1 - p) : 0);

test('repetition and Hamming: every word, every single error', () => {
  close(votes(0.1, 3), 0.028, 'three'); close(votes(0.1, 1), 0.1, 'one'); close(votes(0.3, 2), 0.3, 'a tie');
  for (let w = 0; w < 16; w++) { const d = [8, 4, 2, 1].map((b) => +Boolean(w & b)), t = encode(d); assert.deepEqual(syndrome(t), [0, 0, 0]); for (let e = 0; e < 7; e++) { const r = t.map((x, k) => (k === e ? 1 - x : x)); assert.equal(guilty(r), e); assert.deepEqual(decode(r), t); } }
  let ok = 0; for (let e = 0; e < 128; e++) { const r = [0, 1, 2, 3, 4, 5, 6].map((k) => (e >> k) & 1), n = r.reduce((a, b) => a + b); if (decode(r).every((x) => !x)) ok += 0.1 ** n * 0.9 ** (7 - n); } close(1 - ok, 1 - 0.9 ** 7 - 0.7 * 0.9 ** 6, 'a block is wrong');
});

test('capacity: symmetric, erasing, Z', () => {
  close(value('capacity(flip(0.1))'), 1 - H(0.1), 'flips'); close(value('capacity(erase(0.3))'), 0.7, 'erasures'); close(value('capacity(zed(0.5))'), Math.log2(1.25), 'Z', 1e-6); assert.ok(Math.abs(value('best(zed(0.5))')[1] - 0.4) < 1e-4); assert.ok(Math.abs(value('capacity([1/3, 1/3, 1/3; 1/3, 1/3, 1/3])')) < 1e-9);
  assert.match(scene(['capacity([1, 1; 0, 1])']).items[0].error, /каждой строке/);
});

test('random codes: distances are distributions, the bound falls below the capacity and rises above it', () => {
  for (const key of ['true', 'other']) close(distances(60, 0.4, 0.1).reduce((s, x) => s + x[key], 0), 1, key, 1e-9);
  const C = 1 - H(0.1); assert.ok(randomCode(2000, C - 0.1, 0.1) < 1e-5 && randomCode(2000, C + 0.07, 0.1) > 0.98); close(randomCode(3, 0, 0), 1 / 8, 'one more word of three bits at random'); // R = 0 still leaves one other word
  let near = 0; for (let e = 0; e < 32; e++) { const k = e.toString(2).replace(/0/g, '').length; let as = 0; for (let w = 0; w < 32; w++) as += (w.toString(2).replace(/0/g, '').length <= k) / 32; near += 0.1 ** k * 0.9 ** (5 - k) * Math.min(1, 2 * as); } close(randomCode(5, 0.2, 0.1), near, 'by hand');
});

test('real numbers: the bell, the best steps, signals of unit power', () => {
  close(under(1.96), 0.9750021048517795, 'table', 1e-9); close(under(0), 0.5, 'half'); close(lloyd(2).D, 1 - 2 / Math.PI, 'one bit', 1e-8); assert.ok(Math.abs(lloyd(4).D - 0.1175) < 1e-4 && Math.abs(lloyd(8).D - 0.03454) < 1e-4);
  for (const m of [2, 4, 16]) close(grid(m).reduce((s, [x, y]) => s + x * x + y * y, 0) / (m * m), 1, `grid ${m}`);
  assert.equal(last('stars(4, 0.01)').shape.C > 12, true);
});

test('sparse checks: a regular graph, a threshold near 0.43', () => {
  const g = sparse(4096, 1), count = new Uint8Array(4096); g.forEach((c) => { assert.equal(new Set(c).size, 6); c.forEach((b) => count[b]++); }); assert.ok(count.every((x) => x === 3));
  const left = (e) => { let state = 7; const lost = Uint8Array.from({ length: 4096 }, () => { state = (state * 1103515245 + 12345) % 2147483648; return +(state / 2147483648 < e); }); return peel(g, lost).rounds.at(-1).reduce((a, b) => a + b, 0); };
  assert.ok(left(0.38) < 20 && left(0.47) > 1000);
  const say = (e) => harness('channel').subject.describe(last(`stairs(${e})`), null, {}); assert.match(say(0.429), /все биты/); assert.match(say(0.43), /застревает/);
  assert.ok(CAT.reduce((a, b) => a + b) > 800 && CAT.length === 4096);
});

test('almost useless channels: the best input of a Z channel tends to 1/e', () => {
  const p = value('best(zed(0.9999))')[1]; assert.ok(Math.abs(p - 1 / Math.E) < 1e-3, `${p}`); const C = value('capacity(zed(0.9999))'); assert.ok(Math.abs(C - 5.31e-5) < 1e-7, `${C}`);
  close(value('capacity([0.5, 0.5; 0.5, 0.5])'), 0, 'nothing', 1e-12); close(value('capacity([1, 0; 0, 1])'), 1, 'everything', 1e-9);
});
