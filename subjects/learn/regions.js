// The plane painted by any rule: a tint where the score is positive, or a color for every class, and the boundary between them.
import { colors } from '../../engine/theme.js';
import { WORLD } from './sample.js';

const STEP = 7; // pixels between the points where a rule is asked
/** Values of f on a grid of the view: { at(i, j), nx, ny, place(i, j) }. */
function gridOf(plane, f, step = STEP) {
  const nx = Math.ceil(plane.w / step) + 1, ny = Math.ceil(plane.h / step) + 1, values = new Float64Array(nx * ny), place = (i, j) => plane.at(i * step, j * step);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [x, y] = place(i, j); values[j * nx + i] = f(x, y); }
  return { nx, ny, step, at: (i, j) => values[j * nx + i] };
}
/** Lines where f = level, as segments with gaps between them. */
function contour({ nx, ny, step, at }, plane, level) {
  const out = [];
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], v = c.map(([a, b]) => at(a, b) - level), hits = [];
    for (let k = 0; k < 4; k++) { const [p, q] = [v[k], v[(k + 1) % 4]]; if (p > 0 !== q > 0 && Number.isFinite(p) && Number.isFinite(q)) { const t = p / (p - q), [a, b] = [c[k], c[(k + 1) % 4]]; hits.push(plane.at((a[0] + t * (b[0] - a[0])) * step, (a[1] + t * (b[1] - a[1])) * step)); } }
    for (let k = 0; k + 1 < hits.length; k += 2) out.push(hits[k], hits[k + 1], null);
  }
  return out;
}
/** The part of the view where the values are above the level: whole cells in runs, cells on the boundary cut along it. */
function fill(plane, { nx, ny, step, at }, level, color, alpha) {
  const { ctx } = plane, above = (i, j) => at(i, j) > level;
  ctx.save(); ctx.globalAlpha = alpha * plane.fade; ctx.fillStyle = color; ctx.beginPath();
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    const full = (k) => above(k, j) && above(k + 1, j) && above(k, j + 1) && above(k + 1, j + 1);
    if (full(i)) { let k = i; while (k + 2 < nx && full(k + 1)) k++; ctx.rect(i * step, j * step, (k - i + 1) * step, step); i = k; continue; }
    if (!(above(i, j) || above(i + 1, j) || above(i, j + 1) || above(i + 1, j + 1))) continue;
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], v = c.map(([a, b]) => at(a, b) - level);
    let pen = false; const go = (a, b) => { if (pen) ctx.lineTo(a * step, b * step); else ctx.moveTo(a * step, b * step); pen = true; };
    for (let k = 0; k < 4; k++) { const [p, q, a, b] = [v[k], v[(k + 1) % 4], c[k], c[(k + 1) % 4]]; if (p > 0) go(...a); if (p > 0 !== q > 0) { const t = Number.isFinite(p) && Number.isFinite(q) ? p / (p - q) : 0.5; go(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])); } }
    ctx.closePath();
  }
  ctx.fill(); ctx.restore();
}
/** The side where score(x, y) > 0 and its boundary; sides: other levels to be shown by thin lines. */
export function drawScore(plane, score, { color, tint = 0.13, width = 3, dash, alpha = 1, sides = [] }) {
  const grid = gridOf(plane, score, plane.rough ? 12 : STEP);
  if (tint) fill(plane, grid, 0, color, tint);
  plane.line(contour(grid, plane, 0), { color, width, dash, alpha });
  for (const level of sides) plane.line(contour(grid, plane, level), { color, width: 1.6 });
}
/** A probability: the more certain the answer +1, the denser the tint; lines where it is 0.1, 0.5 and 0.9. */
export function drawChance(plane, chance, { color }) {
  const grid = gridOf(plane, chance, plane.rough ? 12 : STEP);
  for (const level of [0.1, 0.3, 0.5, 0.7, 0.9]) fill(plane, grid, level, color, 0.07);
  for (const [level, width, dash] of [[0.1, 1.4, [5, 5]], [0.5, 3], [0.9, 1.4, [5, 5]]]) plane.line(contour(grid, plane, level), { color, width, dash });
}
export const tintOf = (k) => colors.series[[2, 3, 4, 6, 7][(k - 1) % 5]]; // blue, orange and the red of errors are taken
/** Regions of the classes 1, …, count. of(x, y) gives scores of all classes, the largest wins and the boundary is smooth, or the number of the class. */
export function drawAreas(plane, of, count) {
  const step = plane.rough ? 12 : 6, values = [], base = gridOf(plane, (x, y) => { values.push(of(x, y)); return 0; }, step);
  for (let k = 0; k < count; k++) {
    const ahead = values.map((v) => { if (!Array.isArray(v)) return v === k + 1 ? 1 : -1; let other = -Infinity; for (let j = 0; j < count; j++) if (j !== k && v[j] > other) other = v[j]; return v[k] - other; }), grid = { ...base, at: (i, j) => ahead[j * base.nx + i] };
    fill(plane, grid, 0, tintOf(k + 1), 0.2); plane.line(contour(grid, plane, 0), { width: 1.6, alpha: 0.7 });
  }
}
/** The share of the world where the statement is true, by a grid of its square. */
export function shareOf(statement, n = 120) {
  let count = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (statement(WORLD * ((2 * i + 1) / n - 1), WORLD * ((2 * j + 1) / n - 1))) count++;
  return count / n ** 2;
}
