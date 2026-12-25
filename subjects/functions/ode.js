// Equations y' = g(x, y): the solution through a point and Euler's broken line.

/** One step of the classical Runge-Kutta method. */
function step(g, x, y, h) {
  const a = g(x, y), b = g(x + h / 2, y + (h * a) / 2), c = g(x + h / 2, y + (h * b) / 2), d = g(x + h, y + h * c);
  return y + (h * (a + 2 * b + 2 * c + d)) / 6;
}

/** Values of the solution through [x0, y0] at the increasing xs; NaN after it has gone to infinity. */
export function solve(g, [x0, y0], xs) {
  const out = new Array(xs.length).fill(NaN), found = xs.findIndex((x) => x >= x0), middle = found < 0 ? xs.length : found;
  const walk = (from, to, by) => {
    let [x, y] = [x0, y0];
    for (let k = from; k !== to; k += by) {
      const parts = Math.max(4, Math.min(400, Math.ceil(Math.abs(xs[k] - x) / 0.02))), h = (xs[k] - x) / parts;
      for (let i = 0; i < parts; i++) { y = step(g, x, y, h); x += h; }
      if (!(Math.abs(y) < 1e6)) return;
      x = xs[k]; out[k] = y;
    }
  };
  walk(middle, xs.length, 1); walk(middle - 1, -1, -1);
  return out;
}

/** n steps of length h along the slopes, each taken at the beginning of the step. */
export function euler(g, start, h, n) {
  const points = [start];
  while (points.length <= n) { const [x, y] = points.at(-1); points.push([x + h, y + h * g(x, y)]); }
  return points;
}
