// A function of two variables as a relief: heights on a grid, level lines, slopes. No drawing here.

const finite = Number.isFinite;

/** Heights of f in the nodes of a grid over [x0, x1, y0, y1]: { nx, ny, x(i), y(j), z[j * (nx + 1) + i] }. */
export function sample(f, [x0, x1, y0, y1], nx, ny) {
  const x = (i) => x0 + ((x1 - x0) * i) / nx, y = (j) => y0 + ((y1 - y0) * j) / ny, z = new Float64Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = f(x(i), y(j)); z[j * (nx + 1) + i] = finite(v) ? v : NaN; }
  return { nx, ny, x, y, z };
}

/** Heights that matter: a few percent of the lowest and of the highest are left out, or a pole would eat the whole scale. */
export function mainRange(z, part = 0.03) {
  const all = [...z].filter(finite).sort((a, b) => a - b);
  return all.length ? [all[Math.floor(part * (all.length - 1))], all[Math.ceil((1 - part) * (all.length - 1))]] : [0, 1];
}

/** Round step that divides the range into about ten levels. */
export function levelStep([low, high], count = 10) {
  const raw = Math.max(1e-9, (high - low) / count), p = 10 ** Math.floor(Math.log10(raw));
  return p * [1, 2, 5, 10].find((m) => m * p >= raw * (1 - 1e-9));
}

/** Pieces of the level c inside a cell; corners [x, y, z] go around it. */
export function cellLevel(corners, c) {
  const cuts = [];
  for (let k = 0; k < 4; k++) {
    const a = corners[k], b = corners[(k + 1) % 4];
    if (!finite(a[2]) || !finite(b[2])) return [];
    if (a[2] < c !== b[2] < c) { const t = (c - a[2]) / (b[2] - a[2]); cuts.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
  }
  if (cuts.length < 4) return cuts.length === 2 ? [cuts] : [];
  const middle = corners.reduce((s, p) => s + p[2], 0) / 4; // a saddle: the height in the middle tells which corners are connected
  return corners[0][2] < c === middle < c ? [[cuts[0], cuts[1]], [cuts[2], cuts[3]]] : [[cuts[3], cuts[0]], [cuts[1], cuts[2]]];
}

export const cell = ({ nx, x, y, z }, i, j) => [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [x(a), y(b), z[b * (nx + 1) + a]]);

/** All pieces of the level line f = c on the grid. */
export function levelLine(grid, c) {
  const out = [], { nx, ny, z } = grid;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const n = j * (nx + 1) + i, low = z[n] < c;
    if (low === z[n + 1] < c && low === z[n + nx + 1] < c && low === z[n + nx + 2] < c) continue; // most cells: the line does not come here
    out.push(...cellLevel(cell(grid, i, j), c));
  }
  return out;
}

/** Partial derivatives at [x, y], central differences of the fourth order. */
export function gradientAt(f, [x, y]) {
  const partial = (g, t) => { const h = 1e-3 * Math.max(1, Math.abs(t)); return (8 * (g(t + h) - g(t - h)) - (g(t + 2 * h) - g(t - 2 * h))) / (12 * h); };
  return [partial((t) => f(t, y), x), partial((t) => f(x, t), y)];
}

/** Path of the steepest ascent from a point: steps of the given length along the gradient until it vanishes. */
export function climbFrom(f, start, step, most = 1500) {
  const unit = (p) => { const [a, b] = gradientAt(f, p), n = Math.hypot(a, b); return n > 1e-4 ? [a / n, b / n] : null; };
  const path = [start];
  while (path.length < most) {
    const p = path.at(-1), a = unit(p), b = a && unit([p[0] + (step * a[0]) / 2, p[1] + (step * a[1]) / 2]);
    if (!b) break;
    const next = [p[0] + step * b[0], p[1] + step * b[1]];
    if (!(f(...next) > f(...p))) break; // the top is closer than a step
    path.push(next);
  }
  return path;
}
