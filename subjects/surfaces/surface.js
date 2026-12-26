// The relief in space, seen along parallel rays. Cells are painted from the far ones to the near ones.
import { cell, cellLevel, sample } from './terrain.js';

const CELLS = 34, ROUGH = 20;

/** [x, y, height] -> [right, up, depth] on the screen; yaw and tilt are angles of now.turn. */
export function camera({ yaw, tilt }, [cx, cy, cz], stretch) {
  const [ca, sa, ct, st] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt)];
  return ([x, y, z]) => {
    const [dx, dy, dz] = [x - cx, y - cy, (z - cz) * stretch], away = dx * sa + dy * ca;
    return [dx * ca - dy * sa, dz * ct + away * st, away * ct - dz * st];
  };
}

/**
 * Paints the surface of f over the square region. low, high: heights outside are cut off; step: distance between level lines.
 * water: height of the water, everything below it is flat and flooded.
 * rough: fewer cells, for a picture that is about to change.
 * paint.face(points, t, light): t is the height from 0 to 1, null under water; light the brightness; paint.lines(pieces): the level lines of a face.
 */
export function paintSurface(f, region, look, { low, high, step, water = -Infinity, rough }, paint) {
  const count = rough ? ROUGH : CELLS, grid = sample(f, region, count, count), cells = [], margin = high - low; // a peak outside the main range stays, a pole is cut off
  for (let j = 0; j < count; j++) for (let i = 0; i < count; i++) {
    const land = cell(grid, i, j), wet = land.reduce((s, p) => s + p[2], 0) / 4 < water, corners = land.map(([x, y, z]) => [x, y, Math.max(z, water)]);
    if (!corners.every((p) => p[2] >= low - margin && p[2] <= high + margin)) continue;
    const seen = corners.map(look);
    cells.push({ corners, seen, wet, depth: seen.reduce((s, p) => s + p[2], 0) });
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const { corners, seen, wet } of cells) {
    const [a, b, , d] = corners, normal = [-(b[2] - a[2]) / (b[0] - a[0]), -(d[2] - a[2]) / (d[1] - a[1])], z = corners.reduce((s, p) => s + p[2], 0) / 4;
    const light = (0.5 * normal[0] - 0.35 * normal[1] + 1) / (1.17 * Math.hypot(normal[0], normal[1], 1)); // the sun is on the right
    paint.face(seen, wet ? null : (z - low) / (high - low), Math.max(0, Math.min(1, light)));
    const zs = corners.map((p) => p[2]);
    const pieces = [];
    for (let k = Math.ceil(Math.min(...zs) / step); k * step <= Math.max(...zs); k++) if (k * step > water) for (const piece of cellLevel(corners, k * step)) pieces.push(piece.map(([x, y]) => look([x, y, k * step])));
    paint.lines(pieces);
  }
}
