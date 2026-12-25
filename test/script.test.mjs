// A scene told in steps: stops, the way between them, the slider, the hand of the reader. Independent of the subject.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer, ease, mixText } from '../engine/script.js';
import { createHistory } from '../engine/history.js';

const rows = ['L = f(1, -2, 4)', 'q = 1', 'k = 0', 'free = 7'], scene = { rows, hide: [], view: { x: 0, y: 0, size: 4 }, s: 1 };
const steps = [{ say: 'start', s: 0 }, { say: 'move', set: { L: 'f(0, 3, 6)', k: 2 }, mark: ['L'], time: 2 }, { say: 'only words' }, { say: 'row and view', show: ['q'], view: { size: 1 }, s: 0.5, time: 1 }];
const make = (at) => createPlayer(steps, scene, at);
/** Frames until the player stops; returns all moments. */
function frames(p, dt = 1 / 60, calm = false) { const all = []; while (p.running && all.length < 1e4) all.push(p.tick(dt, calm)); assert.ok(!p.running, 'it never stops'); return all; }

test('numbers in a row flow, other changes happen at once', () => {
  assert.equal(mixText('L = f(1, -2, 4)', 'L = f(3, 2, 4)', 0.5), 'L = f(2, 0, 4)');
  assert.equal(mixText('A = [1, 0; 0, 1]', 'A = [0, -1; 1, 0]', 0.25), 'A = [0.75, -0.25; 0.25, 0.75]');
  assert.equal(mixText('2e1 - 3 x2', '4e1 - 5 x2', 0.5), '3e1 - 4 x2', 'names with digits stay, a minus between terms too');
  assert.deepEqual([0.4, 0.6].map((u) => mixText('w = A v', 'w = B v', u)), ['w = A v', 'w = B v']);
  assert.deepEqual([0, 1].map((u) => mixText('a = 1.50', 'a = 2.0', u)), ['a = 1.50', 'a = 2.0'], 'ends are the texts of the author');
  assert.deepEqual([ease(0), ease(0.5), ease(1)], [0, 0.5, 1]);
});

test('stops keep everything that was said before', () => {
  const p = make(), at = (t) => { p.seek(t); return p.moment; };
  assert.deepEqual([at(0).rows, at(0).shown, at(0).s, at(0).view], [{ 0: rows[0], 2: 'k = 0' }, { 1: 0 }, 0, { x: 0, y: 0, size: 4 }]);
  assert.deepEqual([at(1).rows, at(1).mark, at(2).mark], [{ 0: 'L = f(0, 3, 6)', 2: 'k = 2' }, { 0: 1 }, {}]);
  assert.deepEqual([at(3).rows[0], at(3).shown[1], at(3).view.size, at(3).s], ['L = f(0, 3, 6)', 1, 1, 0.5]);
  assert.ok(Math.abs(at(2.5).view.size - 2) < 1e-9, 'halfway from 4 to 1 the eye expects 2');
  assert.equal(at(2.5).shown[1], 0.5);
  assert.ok(!(3 in at(1).rows), 'a row the script does not mention belongs to the reader');
  for (const bad of [[{ say: 'a' }], [{ say: 'a' }, { say: 'b', set: { nope: 1 } }], [{ say: 'a' }, { say: 'b', show: [9] }], [{ say: 'a' }, { say: 'b', view: { size: 0 } }]]) assert.throws(() => createPlayer(bad, scene));
});

test('next, back, play', () => {
  const p = make();
  p.next(p.moment);
  const way = frames(p);
  assert.ok(Math.abs(way.length - 120) <= 1, 'two seconds');
  assert.deepEqual([p.t, p.say, p.moment.rows[0]], [1, 'move', 'L = f(0, 3, 6)']);
  p.next(p.moment); assert.equal(frames(p).length, 1, 'only the caption changes: nothing to wait for');
  p.back(p.moment); frames(p); p.back(p.moment); assert.ok(frames(p).length <= 61, 'back is faster');
  assert.deepEqual([p.t, p.moment.rows[0]], [0, rows[0]]);
  p.back(p.moment); assert.equal(p.running, false);

  p.play(p.moment); const all = frames(p);
  assert.ok(p.t === p.end && all.length > 60 * 5, 'the pauses for reading are there');
  p.play(p.moment); assert.deepEqual([p.t, p.running], [0, true], 'from the end it starts over');
  p.stop(); assert.equal(p.tick(1), p.moment);

  p.seek(0); p.next(p.moment); assert.equal(frames(p, 1 / 60, true).length, 1, 'without motion the next stop comes at once');
  assert.equal(p.t, 1);
});

test('the slider goes back to the same pictures', () => {
  const p = make(), there = [], ts = [0, 0.3, 1, 1.7, 2.2, 3];
  for (const t of ts) { p.seek(t); there.push(JSON.stringify(p.moment)); }
  for (const t of [...ts].reverse()) { p.seek(t); assert.equal(JSON.stringify(p.moment), there.pop()); }
  p.seek(0.4); p.next(p.moment); frames(p); assert.equal(p.t, 1);
  p.seek(1.4); p.back(p.moment); frames(p); assert.equal(p.t, 1);
  for (const [t, to] of [[-5, 0], [99, 3], ['x', 0]]) { p.seek(t); assert.equal(p.t, to); }
});

test('the reader stops the script and drags: it returns smoothly and goes on', () => {
  const p = make();
  p.next(p.moment);
  for (let k = 0; k < 40; k++) p.tick(1 / 60);
  p.stop();
  const { t, moment } = p, touched = { ...moment, rows: { ...moment.rows, 0: 'L = f(5, 5, 5)' }, view: { x: 3, y: 0, size: 4 } };
  assert.ok(t > 0 && t < 1);
  p.next(touched);
  const way = frames(p), first = way[0].rows[0].match(/-?[\d.]+/g).map(Number);
  assert.ok(first.every((x) => Math.abs(x - 5) < 0.05) && way[0].view.x > 2.9, 'no jump at the start');
  assert.ok(way.some((m) => m.rows[0] === moment.rows[0]), 'through the place where it was stopped');
  assert.deepEqual([p.t, p.moment.rows[0], p.moment.view.x], [1, 'L = f(0, 3, 6)', 0]);
  p.seek(3); p.next({ ...p.moment, rows: { ...p.moment.rows, 0: 'L = f(9, 9, 9)' } });
  assert.equal(p.running, true, 'at the end there is still a way back to the script'); frames(p); assert.equal(p.t, 3);
});

test('a script survives a link, also after rows have moved', () => {
  const p = make(1.5), json = (x) => JSON.parse(JSON.stringify(x));
  const again = createPlayer(json(p.steps()), scene, 1.5);
  assert.deepEqual(json(again.steps()), json(p.steps()));
  assert.deepEqual([again.t, again.moment, again.say], [1.5, p.moment, p.say]);
  const now = ['new = 1', ...p.moment.rows[0] ? ['L = f(0, 3, 6)'] : [], 'k = 2', 'free = 7'], place = { 0: 1, 1: -1, 2: 2, 3: 3 };
  const moved = createPlayer(json(p.steps((k) => place[k])), { ...scene, rows: now }, 1);
  assert.deepEqual([moved.moment.rows, moved.moment.shown], [{ 1: 'L = f(0, 3, 6)', 2: 'k = 2' }, {}], 'the deleted row is forgotten');
});

test('undo returns to the place where the script was stopped', () => {
  const h = createHistory(), at = (key) => ({ key });
  h.reset(at('start')); h.amend(at('step 2')); h.record(at('dragged'));
  assert.equal(h.undo().key, 'step 2');
  assert.equal(h.undo(), null, 'playing is not an action');
  h.amend(at('step 3')); assert.equal(h.redo(), null);
});
