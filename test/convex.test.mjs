// Regions, chords and the search of the lowest point in the mode "Surfaces": answers that are known exactly, edges, corners, ties and empty regions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hullOf, lowestOf } from '../subjects/surfaces/convex.js';
import { landOf } from '../subjects/surfaces/relief.js';
import { harness } from './harness.mjs';

const { close, last, scene } = harness('surfaces'), value = (...rows) => last(...rows).value, error = (...rows) => scene(rows).items.at(-1).error;

test('the lowest point of a land', () => {
  close(value('f(x, y) = (x - 1)^2 + 3(y + 2)^2', 'argmin(f)'), [1, -2], 'a bowl');
  close(value('f(x, y) = |x - 1| + 2|y + 2.03|', 'argmin(f)'), [1, -2.03], 'edges');
  close(value('f(x, y) = |(x, y)| + |(x, y) - (8, 0)| + |(x, y) - (0, 6)|', 'argmin(f)').map((v) => +(v > 0 && v < 3)), [1, 1], 'three houses');
  const wells = lowestOf((x, y) => (x * x - 1) ** 2 + y * y);
  assert.deepEqual([wells.points.length, wells.edge], [2, false]);
  close(wells.points.map((p) => p[0]).sort(), [-1, 1], 'two equal pits');
  assert.equal(lowestOf((x, y) => Math.exp(-x) + y * y).edge, true);
  const deep = lowestOf((x, y) => (x ** 4 - 4 * x * x + x) / 4 + y * y / 2);
  assert.equal(deep.points.length, 1); assert.ok(deep.points[0][0] < -1.4);
});

test('the lowest point of a region', () => {
  close(value('f(x, y) = (x - 3)^2 + (y - 2)^2', 'argmin(f, x + y - 3)'), [2, 1], 'on a side');
  close(value('f(x, y) = (x - 3)^2 + (y - 2)^2', 'argmin(f, x + y - 9)'), [3, 2], 'inside');
  close(value('f(x, y) = -3x - 2y', 'argmin(f, (x + y - 4, x + 3y - 6, x - 3, -x, -y))'), [3, 1], 'a corner');
  close(value('f(x, y) = x + y', 'argmin(f, x^2 + y^2 - 4)'), [-Math.SQRT2, -Math.SQRT2], 'on a circle');
  close(value('f(x, y) = x', 'argmin(f, (x^2 + y^2 - 4, 4 - x^2 - y^2))'), [-2, 0], 'an equality as two inequalities', 1e-5);
  close(value('f(x, y) = |x| + |y|', 'argmin(f, 4 - x - 2y)'), [0, 2], 'edges and a side');
  assert.ok(error('f(x, y) = x', 'argmin(f, x^2 + y^2 + 1)'));
});

test('the nearest point', () => {
  close(value('nearest(x^2 + y^2 - 4, (3, 4))'), [1.2, 1.6], 'a disk');
  close(value('nearest(x^2 + y^2 - 169, (24, 10))'), [12, 5], 'far away');
  close(value('nearest(x + y, (2, 0))'), [1, -1], 'a half-plane');
  close(value('nearest((-x, -y), (-3, -1))'), [0, 0], 'a corner'); close(value('nearest((-x, -y), (-3, 2))'), [0, 2], 'a side'); close(value('nearest((-x, -y), (1, 2))'), [1, 2], 'inside');
  assert.equal(last('project(4 - x^2 - y^2, (0, 0))').shape.to.length > 1, true);
  assert.equal(last('project((1 - x)(1 + x), (0, 0))').shape.to.length, 2);
});

test('the condition of a region is not a land', () => {
  const items = (...rows) => scene(rows).items;
  assert.equal(landOf(items('region(G)', 'G(x, y) = x^2 + y^2 - 1')), undefined);
  assert.equal(landOf(items('region(G)', 'G(x, y) = x^2 + y^2 - 1', 'f(x, y) = x'))(3, 1), 3);
  assert.equal(landOf(items('G(x, y) = x^2 + y^2 - 1'))(1, 1), 1);
});

test('segments, chords and hulls', () => {
  const ring = '(x^2 + y^2 - 4, 1 - x^2 - y^2)', inside = (...ends) => last(`join(${ring}, ${ends.join(', ')})`).shape.parts.map((p) => +p.inside);
  assert.deepEqual([inside('(1.5, 0)', '(1.5, 1)'), inside('(-1.5, 0)', '(1.5, 0)')], [[1], [1, 0, 1]]);
  close(value('gap(x^2 + y^2, (0, 0), (2, 0), 0.5)'), 1, 'the gap of a square: t(1 - t)|p - q|^2');
  close(last('chord(x^2, (0, 0), (2, 1))').shape.broken, 0, 'convex'); close(last('chord(-x^2, (0, 0), (2, 0))').shape.broken, 1, 'concave');
  assert.equal(hullOf([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1], [1, 0]]).length, 4);
  close([value('max(1, 5, 3)'), value('min(4, 2)')], [5, 2], 'max and min');
});
