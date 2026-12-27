// Solutions of y' = f(t, y) for a list of numbers y: the pair of Dormand and Prince with a step that follows the error.
import { T } from '../../engine/i18n.js';

const A = [[1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729], [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656], [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]];
const NODES = [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1], ERROR = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];
const FAR = 1e12, STEPS = 20000;

/**
 * The solution from y at the moment t to the moment `to`, forward or back. Returns { ts, ys, ds, end }: accepted steps, the derivatives there and
 * how it has ended: '' if it has come to `to`; 'infinity' if it goes to infinity before; 'wall' if it cannot be continued though it stays finite
 * (the slope is infinite or not defined); 'far' if it is only too large to follow; 'steps' if the way needs too many steps: it is long or stiff.
 */
export function trace(f, t, y, to, tol = 1e-9) {
  const size = y.length, ts = [t], ys = [y], way = Math.sign(to - t), sound = (v) => v.every(Number.isFinite), big = (v) => { let m = 0; for (let c = 0; c < size; c++) m = Math.max(m, Math.abs(v[c])); return m; };
  let d = f(t, y), h = Math.min(Math.abs(to - t), 0.01 * (1 + big(y)) / (1 + big(d)));
  const ds = [d], done = (end) => ({ ts, ys, ds, end });
  if (!sound(d)) return done('wall');
  for (let n = 0; way && n < STEPS; n++) {
    const rest = Math.abs(to - t), last = h >= rest * (1 - 1e-12), step = way * (last ? rest : h), ks = [d];
    let next = y, miss = 0; // plain loops: these lines take most of the time of a scene
    for (let i = 0; i < 6; i++) {
      const row = A[i]; next = new Array(size);
      for (let c = 0; c < size; c++) { let s = 0; for (let j = 0; j <= i; j++) s += row[j] * ks[j][c]; next[c] = y[c] + step * s; }
      ks.push(f(t + NODES[i] * step, next));
    }
    for (let c = 0; c < size; c++) { let s = 0; for (let j = 0; j < 7; j++) if (ERROR[j]) s += ERROR[j] * ks[j][c]; const m = Math.abs(step * s) / (tol * (1 + Math.max(Math.abs(y[c]), Math.abs(next[c])))); miss = m <= miss ? miss : m; } // NaN stays
    if (miss <= 1) {
      t = last ? to : t + step; y = next; d = ks[6]; ts.push(t); ys.push(y); ds.push(d);
      if (last) return done('');
      if (big(y) > FAR) return done(big(y) < 1e-4 * big(d) ? 'infinity' : 'far');
    }
    h = Math.abs(step) * (Number.isFinite(miss) ? Math.min(5, Math.max(0.15, 0.9 * (miss + 1e-12) ** -0.2)) : 0.15);
    if (h < 1e-12 * Math.max(1, Math.abs(t))) return done(big(y) > 1e4 ? 'infinity' : 'wall');
  }
  return done(way ? 'steps' : '');
}
/** What to tell the reader when a path could not be followed, '' if nothing is wrong. */
export function trouble({ end, ts }) {
  if (end === 'wall' && ts.length === 1) return T`В начальной точке правая часть не определена: там деление на ноль или корень, логарифм, дробная степень отрицательного числа`;
  return end === 'steps' ? T`Просчитано только до ${+ts.at(-1).toPrecision(4)}: дальше слишком много шагов, уравнение жёсткое или промежуток длинный` : '';
}
/** The line under a figure and what has gone wrong with its path. */
export function told(path, line) { const say = trouble(path); return !say ? line : path.ts.length === 1 ? say : [line, say]; }

/** The solution at a moment inside the k-th step, a cubic with the same values and derivatives at its ends. */
export function inside({ ts, ys, ds }, k, t) {
  const h = ts[k + 1] - ts[k], s = (t - ts[k]) / h, a = (1 + 2 * s) * (1 - s) ** 2, b = s * (1 - s) ** 2, c = s * s * (3 - 2 * s), e = s * s * (s - 1);
  return ys[k].map((v, i) => a * v + b * h * ds[k][i] + c * ys[k + 1][i] + e * h * ds[k + 1][i]);
}
/** The value at the moment t, null outside. */
export function valueAt(path, t) {
  const { ts, ys } = path, way = Math.sign(ts.at(-1) - ts[0]) || 1;
  if ((t - ts[0]) * way < 0 || (t - ts.at(-1)) * way > 0) return null;
  let a = 0, b = ts.length - 1;
  if (!b) return ys[0];
  while (b - a > 1) { const m = (a + b) >> 1; if ((t - ts[m]) * way >= 0) a = m; else b = m; }
  return inside(path, a, t);
}

/** Where the solution comes at the moment t; throws if it does not live so long. */
export function reach(f, t0, y0, t) {
  const path = trace(f, t0, y0, t, 1e-10);
  if (trouble(path)) throw new Error(trouble(path));
  if (path.end) throw new Error(path.end === 'far' ? T`Решение слишком быстро растёт` : T`Решение туда не доходит: оно кончается у ${(+path.ts.at(-1).toFixed(4)).toString()}`);
  return path.ys.at(-1);
}

/** n steps of length h by one of the simple methods. */
export const METHODS = {
  euler: (f, t, y, h) => y + h * f(t, y),
  heun: (f, t, y, h) => { const a = f(t, y); return y + (h / 2) * (a + f(t + h, y + h * a)); },
  runge: (f, t, y, h) => { const a = f(t, y), b = f(t + h / 2, y + (h / 2) * a), c = f(t + h / 2, y + (h / 2) * b), d = f(t + h, y + h * c); return y + (h / 6) * (a + 2 * b + 2 * c + d); },
};
export function steps(method, f, [t, y], h, n) {
  const out = [[t, y]];
  for (let k = 0; k < n; k++) { y = METHODS[method](f, t, y, h); t += h; if (!Number.isFinite(y)) break; out.push([t, y]); }
  return out;
}

/** Picard's approximations on the points ts: each next one is y0 + the integral of f(t, previous). start: number of the point where y = y0. */
export function picard(f, ts, start, y0, n) {
  const all = [ts.map(() => y0)];
  for (let k = 0; k < n; k++) {
    const g = ts.map((t, i) => f(t, all[k][i])), middle = (i) => { const [a, b] = [ts[i], ts[i + 1]], m = (all[k][i] + all[k][i + 1]) / 2; return ((b - a) / 6) * (g[i] + 4 * f((a + b) / 2, m) + g[i + 1]); };
    const next = new Array(ts.length).fill(NaN); next[start] = y0;
    for (let i = start; i + 1 < ts.length; i++) next[i + 1] = next[i] + middle(i);
    for (let i = start; i > 0; i--) next[i - 1] = next[i] - middle(i - 1);
    all.push(next);
  }
  return all;
}
