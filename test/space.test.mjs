// Space on a flat canvas: the camera, dragging, the order of drawing. Independent of the subject.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cut, dragged, flat, ordered, toViewer } from '../engine/space.js';
import { createPlayer } from '../engine/script.js';

const near = (a, b, msg) => assert.ok(a.length === b.length && a.every((x, k) => Math.abs(x - b[k]) < 1e-9), `${msg}: ${a} instead of ${b}`);
const dot = (a, b) => a.reduce((s, x, k) => s + x * b[k], 0);
const TURNS = [{ yaw: 0, tilt: 0 }, { yaw: 0.6, tilt: 0.4 }, { yaw: -2, tilt: -0.9 }, { yaw: 4, tilt: 1.5 }];

test('the camera: z looks up, the picture is not distorted, the viewer sees no depth', () => {
  near(flat({ yaw: 0, tilt: 0 }, [1, 5, 2]), [1, 2], 'from the side of negative y');
  near(flat({ yaw: 0, tilt: Math.PI / 2 }, [1, 5, 2]), [1, 5], 'from above it is the usual plane');
  for (const turn of TURNS) {
    const v = toViewer(turn), [x, y, z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => flat(turn, e));
    near([Math.hypot(...v)], [1], 'a unit vector'); near(flat(turn, v), [0, 0], 'the look goes into a point');
    near([dot([x[0], y[0], z[0]], [x[0], y[0], z[0]]), dot([x[1], y[1], z[1]], [x[1], y[1], z[1]]), dot([x[0], y[0], z[0]], [x[1], y[1], z[1]])], [1, 1, 0], 'an orthogonal projection');
    assert.ok(z[1] >= 0, 'up is up');
  }
});

test('a dragged point stays under the finger', () => {
  const p = [1, -2, 0.5];
  for (const turn of TURNS.slice(1)) for (const upright of [false, true]) {
    const by = upright ? [0, 0.7] : [0.3, 0.7], q = dragged(turn, p, by, upright), [a, b] = [flat(turn, p), flat(turn, q)];
    if (upright && Math.cos(turn.tilt) < 0.2) { near(q, p, 'from above there is no height'); continue; }
    near([b[0] - a[0], b[1] - a[1]], by, 'moved as the finger');
    if (upright) near(q.slice(0, 2), p.slice(0, 2), 'only up'); else near([q[2]], [p[2]], 'over the floor');
  }
  const low = dragged({ yaw: 0, tilt: 0.05 }, p, [0.3, 0.7], false);
  near(low, [1.3, -2, 0.5], 'a look along the floor: the point does not fly away');
});

test('cutting by a plane', () => {
  const n = [0, 0, 1], square = [[0, 0, -1], [1, 0, -1], [1, 0, 1], [0, 0, 1]];
  const [up, down] = cut(square, n, 0);
  assert.deepEqual([up.length, down.length], [4, 4]);
  assert.ok(up.every((p) => p[2] >= -1e-9) && down.every((p) => p[2] <= 1e-9));
  assert.deepEqual(cut([[0, 0, -1], [0, 0, 3]], n, 0), [[[0, 0, 0], [0, 0, 3]], [[0, 0, -1], [0, 0, 0]]]);
  assert.deepEqual(cut([[0, 0, 0], [0, 0, 3]], n, 0)[1], null, 'a segment from the plane is on one side');
  assert.deepEqual(cut([[1, 1, 0], [2, 0, 0]], n, 0), [null, null], 'inside the plane');
  assert.deepEqual(cut([[1, 1, 2]], n, 0), [[[1, 1, 2]], null]);
});

test('far things are drawn first, an arrow through a plane is cut in two', () => {
  const floor = { name: 'floor', points: [[-2, -2, 0], [2, -2, 0], [2, 2, 0], [-2, 2, 0]] }, needle = { name: 'needle', points: [[0, 0, -1], [0, 0, 1]] }, drawn = { name: 'drawn', points: [[-1, 0, 0], [1, 0, 0]] };
  const names = (tilt) => ordered([needle, drawn, floor], toViewer({ yaw: 0.3, tilt })).map((t) => [t.name, t.points[0][2] + (t.points[1]?.[2] ?? 0)]);
  assert.deepEqual(names(0.5), [['needle', -1], ['floor', 0], ['drawn', 0], ['needle', 1]], 'from above');
  assert.deepEqual(names(-0.5), [['needle', 1], ['floor', 0], ['drawn', 0], ['needle', -1]], 'from below');
  // Two crossing planes and a cloud of points: whatever covers whatever, the order agrees with the depth along the look.
  const wall = { name: 'wall', points: [[0, -2, -2], [0, 2, -2], [0, 2, 2], [0, -2, 2]] }, dots = [-1, 1].flatMap((x) => [-1, 1].map((z) => ({ name: 'dot', points: [[x, 0.5, z]] })));
  for (const turn of TURNS) {
    const v = toViewer(turn), all = ordered([...dots, wall, floor], v), size = (t) => t.points.length;
    for (const [axis, name] of [[0, 'wall'], [2, 'floor']]) {
      if (Math.abs(v[axis]) < 1e-9) continue;
      const pieces = all.flatMap((t, k) => (t.name === name ? [k] : []));
      all.forEach((t, k) => { if (size(t) === 1) { const behind = t.points[0][axis] * v[axis] < 0; const same = pieces.filter((i) => all[i].points.every((p) => [0, 1, 2].every((j) => j === axis || Math.abs(p[j]) < 1e-6 || Math.sign(p[j]) === Math.sign(t.points[0][j]) || j === 1))); assert.ok(same.every((i) => (behind ? k < i : k > i)), `${name} and a dot`); } });
    }
  }
  assert.deepEqual(ordered([], [0, 0, 1]), []);
  const flatBox = { name: 'thin', points: [[0, 0, 0], [1, 1, 1], [2, 2, 2], [1, 1, 1]] };
  assert.equal(ordered([flatBox, floor], [0, 0, 1]).filter((t) => t.name === 'floor').length, 1, 'a folded polygon has no plane of its own');
});

test('a script turns the camera only if the scene has one', () => {
  const steps = [{ say: 'a' }, { say: 'b', view: { yaw: 1, size: 1 } }], scene = { rows: ['a = 1'], hide: [], s: 1 };
  const p = createPlayer(steps, { ...scene, view: { x: 0, y: 0, size: 4, tall: 1, yaw: 0, tilt: 0.4 } });
  p.seek(0.5);
  assert.deepEqual(p.moment.view, { x: 0, y: 0, size: 2, yaw: 0.5, tilt: 0.4 });
  const plain = createPlayer(steps, { ...scene, view: { x: 0, y: 0, size: 4 } });
  plain.seek(1);
  assert.deepEqual(plain.moment.view, { x: 0, y: 0, size: 1 });
});
