// Partial differential equations in numbers. F(u, p, q, x, t) is the right side, p = u_x, q = u_xx.
// The solvers choose their own steps from the speeds in the equation. When a long time would need more steps than a scene can afford, they stop earlier and
// say so: { cut: true }, end is less than the time asked for. Only chain() takes the step from outside, and the reader may break it on purpose.
import { T } from '../../engine/i18n.js';

/** The same right side without a walk along the tree of the formula, if it is g + a u + b p + d u p + k q + c v with constant numbers: so are most equations of a textbook. */
export function plain(F) {
  const g = F(0, 0, 0, 0, 0, 0), a = F(1, 0, 0, 0, 0, 0) - g, b = F(0, 1, 0, 0, 0, 0) - g, k = F(0, 0, 1, 0, 0, 0) - g, c = F(0, 0, 0, 0, 0, 1) - g, d = F(1, 1, 0, 0, 0, 0) - g - a - b, short = (u, p, q, x, t, v = 0) => g + a * u + b * p + d * u * p + k * q + c * v;
  const same = [[0.7, -1.3, 2.1, 0.4, 0.9, -0.6], [-2.2, 0.8, -0.5, 1.7, 0.2, 1.1], [3.1, 2.4, 1.3, 2.9, 1.6, 0.3], [-0.4, -3.7, -6.1, 5.3, 3.8, -2.5]].every((z) => Math.abs(F(...z) - short(...z)) < 1e-9 * (1 + Math.abs(F(...z))));
  return same ? short : F;
}

/** Solves a tridiagonal system: a[i] x[i-1] + b[i] x[i] + c[i] x[i+1] = d[i]. The answer replaces d. */
function sweep(a, b, c, d, n, w) {
  w[0] = c[0] / b[0]; d[0] /= b[0];
  for (let i = 1; i < n; i++) { const m = b[i] - a[i] * w[i - 1]; w[i] = c[i] / m; d[i] = (d[i] - a[i] * d[i - 1]) / m; }
  for (let i = n - 2; i >= 0; i--) d[i] -= w[i] * d[i + 1];
}
/** The same on a ring, where a[0] and c[n-1] join the ends (Sherman and Morrison). */
function sweepRing(a, b, c, d, n, w) {
  const g = -b[0], left = a[0], right = c[n - 1], b0 = b[0], bn = b[n - 1], z = new Float64Array(n);
  b[0] -= g; b[n - 1] -= (left * right) / g; a[0] = 0; c[n - 1] = 0; z[0] = g; z[n - 1] = right;
  sweep(a, b, c, d, n, w); sweep(a, b, c, z, n, w);
  const k = (d[0] + (left * d[n - 1]) / g) / (1 + z[0] + (left * z[n - 1]) / g); for (let i = 0; i < n; i++) d[i] -= k * z[i];
  a[0] = left; c[n - 1] = right; b[0] = b0; b[n - 1] = bn;
}
/** Derivatives on the grid. ends: 'fixed', 'free' (nothing goes through) or 'ring'. */
const around = (u, i, n, ends) => (ends === 'ring' ? [u[(i + n - 1) % n], u[(i + 1) % n]] : [i ? u[i - 1] : u[1], i < n - 1 ? u[i + 1] : u[n - 2]]);
const samples = (f, n, dx) => Float64Array.from({ length: n }, (_, i) => { const v = f(i * dx); if (!Number.isFinite(v)) throw new Error(T`Начальный профиль не определён при x = ${+(i * dx).toFixed(3)}`); return v; });

/** A solution on a grid: us[k] at the moments ts[k], evenly spaced. */
function film(us, dt, dx, L, ends, more = {}) {
  const end = dt * (us.length - 1), n = us[0].length;
  const at = (t) => { const z = Math.max(0, Math.min(us.length - 1, t / dt)), k = Math.min(us.length - 2, Math.floor(z)); if (us.length < 2) return us[0]; const w = z - k; return us[k].map((v, i) => v + w * (us[k + 1][i] - v)); };
  const value = (x, t) => { const z = Math.max(0, Math.min(L, x)) / dx, i = Math.min(Math.floor(z), ends === 'ring' ? n - 1 : n - 2), y = Math.max(0, Math.min(us.length - 1, t / dt)), k = Math.min(us.length - 2, Math.floor(y)), [a, b] = [us[k], us[k + 1]].map((u) => u[i] + (z - i) * (u[(i + 1) % n] - u[i])); return a + (y - k) * (b - a); };
  /** Area under the profile. */
  const total = (t) => { const u = at(t); let s = 0; for (const v of u) s += v; if (ends !== 'ring') s -= (u[0] + u[n - 1]) / 2; return s * dx; };
  return { us, dt, dx, L, ends, end, at, value, total, rate: (t) => { const d = Math.min(dt, end / 2), a = at(Math.max(0, t - d)), b = at(Math.min(end, t + d)), h = Math.min(end, t + d) - Math.max(0, t - d); return a.map((v, i) => (b[i] - v) / h); }, ...more };
}

const MOST = 4000; // steps of diffuse()
/** u_t = F: the second derivative is taken implicitly, the rest explicitly, two steps back (SBDF2). */
export function diffuse(formula, f, L, time, ends, N = 240) {
  const F = plain(formula);
  const dx = L / N, n = ends === 'ring' ? N : N + 1, start = samples(f, n, dx), slope = (u, i) => { if (ends === 'free' && (i === 0 || i === n - 1)) return 0; const [a, b] = around(u, i, n, ends); return (b - a) / (2 * dx); };
  let steps = 240, cut = false;
  for (let attempt = 0; attempt < 12; attempt++) {
    const out = run(steps); if (out.us) return film(out.us, time / (out.us.length - 1) * out.share, dx, L, ends, { extra: out.extra, burst: out.burst, cut });
    if (out.need > MOST) { time *= MOST / out.need; cut = true; } // fewer steps would be unstable, so the time is shorter
    steps = Math.min(MOST, Math.max(steps + 1, out.need));
  }
  throw new Error(T`Решение слишком быстро растёт`);
  function run(steps) {
    const dt = time / steps, keep = Math.max(1, Math.ceil(steps / 240)), last = Math.ceil(steps / keep) * keep, us = [start]; let u = start, old = null, before = null, extra = 0;
    const [a, b, c, w, D, R] = Array.from({ length: 6 }, () => new Float64Array(n));
    const look = (u, t) => { // F = R + D q, and how fast the profile is carried
      let fast = 0, own = 0, least = Infinity, r = new Float64Array(n);
      for (let i = 0; i < n; i++) { const x = i * dx, p = slope(u, i); r[i] = F(u[i], p, 0, x, t); D[i] = F(u[i], p, 1, x, t) - r[i]; least = Math.min(least, D[i]); if (!(i % 4)) { fast = Math.max(fast, Math.abs(F(u[i], p + 1, 0, x, t) - r[i])); own = Math.max(own, (r[i] - F(u[i] + 1e-4, p, 0, x, t)) * 1e4); } } // only what pulls u back can swing the calculation, growth cannot
      if (least < -1e-9) throw new Error(T`Коэффициент при u_xx отрицательный: вперёд по времени такую задачу решать нельзя`);
      if (!Number.isFinite(least)) return null;
      extra = Math.max(extra, (fast * dx) / 2 - least); // what a steep wall needs on this grid
      return { r, pace: Math.max(fast / (0.5 * dx), own / 0.3) }; // steps in a unit of time that transport and the terms with u need
    };
    const solve = (d, k) => { // (1 + 2z) u - z (left + right) = d, z = k D / dx²
      for (let i = 0; i < n; i++) { const z = (k * (D[i] + Math.max(0, extra))) / (dx * dx); a[i] = c[i] = -z; b[i] = 1 + 2 * z; }
      if (ends === 'ring') { sweepRing(a, b, c, d, n, w); return d; }
      if (ends === 'free') { c[0] *= 2; a[n - 1] *= 2; } else { a[0] = c[0] = a[n - 1] = c[n - 1] = 0; b[0] = b[n - 1] = 1; d[0] = start[0]; d[n - 1] = start[n - 1]; }
      sweep(a, b, c, d, n, w); return d;
    };
    for (let k = 0; k < last; k++) {
      const seen = look(u, k * dt); if (!seen || u.some((v) => Math.abs(v) > 1e6)) return { us: us.length > 1 ? us : [start, start], share: (us.length - 1) * keep * dt / time || 1e-6, extra, burst: true };
      if (seen.pace * dt > 1.2) return { need: Math.ceil(time * seen.pace) };
      let next;
      if (!old) { next = u; for (let j = 0; j < 4; j++) { const d = new Float64Array(n), now = j ? look(next, (j * dt) / 4) : seen; for (let i = 0; i < n; i++) d[i] = next[i] + (dt / 4) * now.r[i]; next = solve(d, dt / 4); } } // corners of the first profile are smoothed
      else { const d = new Float64Array(n); for (let i = 0; i < n; i++) d[i] = (4 * u[i] - old[i] + 2 * dt * (2 * seen.r[i] - before[i])) / 3; next = solve(d, (2 * dt) / 3); }
      old = u; before = seen.r; u = next; if ((k + 1) % keep === 0) us.push(u);
    }
    return { us, share: (last * dt) / time, extra: Math.max(0, extra) };
  }
}

/** u_tt = F with the first profile f and the first velocity g: leapfrog, where a wave goes about one cell in a step. */
export function vibrate(formula, f, g, L, time, ends, N = 240) {
  const F = plain(formula);
  let fast = 0, own = 0, cut = false, burst = false; // the square of the speed and the force that pulls u back
  for (let i = 0; i <= 60; i++) for (const t of [0, time / 2, time]) {
    const x = (i * L) / 60, u = f(x), r = F(u, 0, 0, x, t, 0), d = F(u, 0, 1, x, t, 0) - r; if (d < -1e-9) throw new Error(T`Коэффициент при u_xx отрицательный: вперёд по времени такую задачу решать нельзя`);
    fast = Math.max(fast, d || 0); own = Math.max(own, Math.abs(F(u + 1e-4, 0, 0, x, t, 0) - r) * 1e4 || 0);
  }
  const need = (n) => time * Math.max((Math.sqrt(fast) * n) / L, Math.sqrt(own)); // a wave must not run over a cell in a step
  if (need(N) > 6000) N = Math.max(100, Math.floor((N * 6000) / need(N))); if (need(N) > 6000) { time *= 6000 / need(N); cut = true; }
  const dx = L / N, n = ends === 'ring' ? N : N + 1, u0 = samples(f, n, dx), v0 = samples(g, n, dx), least = Math.max(120, Math.ceil(need(N) - 1e-9)), keep = Math.max(1, Math.floor(least / 480)), steps = keep * Math.ceil(least / keep), dt = time / steps, us = [u0]; let u = u0, old = null;
  for (let k = 0; k < steps; k++) {
    const next = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      if (ends === 'fixed' && (i === 0 || i === n - 1)) { next[i] = u0[i]; continue; }
      const [a, b] = around(u, i, n, ends), v = old ? (u[i] - old[i]) / dt : v0[i], force = F(u[i], (b - a) / (2 * dx), (a - 2 * u[i] + b) / (dx * dx), i * dx, k * dt, v); next[i] = old ? 2 * u[i] - old[i] + dt * dt * force : u[i] + dt * v + (dt * dt * force) / 2;
    }
    if (next.some((v) => !(Math.abs(v) < 1e6))) { burst = true; break; }
    old = u; u = next; if ((k + 1) % keep === 0) us.push(u);
  }
  if (us.length < 2) us.push(u0);
  return film(us, dt * keep, dx, L, ends, { cut, burst });
}

/** n beads between the ends of a rod, a step h of the reader. explicit: the new state from the old one; otherwise the second derivative is taken at the new moment. */
export function chain(F, f, L, n, h, time, explicit) {
  const dx = L / (n + 1), start = samples(f, n + 2, dx), us = [start], steps = Math.max(1, Math.min(3000, Math.round(time / h))), [a, b, c, w] = Array.from({ length: 4 }, () => new Float64Array(n + 2)); let u = start, most = 0;
  for (let k = 0; k < steps; k++) {
    const next = new Float64Array(n + 2); next[0] = start[0]; next[n + 1] = start[n + 1]; a[0] = c[0] = a[n + 1] = c[n + 1] = 0; b[0] = b[n + 1] = 1;
    for (let i = 1; i <= n; i++) {
      const p = (u[i + 1] - u[i - 1]) / (2 * dx), q = (u[i + 1] - 2 * u[i] + u[i - 1]) / (dx * dx), still = F(u[i], p, 0, i * dx, k * h), D = F(u[i], p, 1, i * dx, k * h) - still, z = (h * D) / (dx * dx); most = Math.max(most, z);
      next[i] = u[i] + h * (still + (explicit ? D * q : 0)); a[i] = c[i] = -z; b[i] = 1 + 2 * z;
    }
    if (!explicit) sweep(a, b, c, next, n + 2, w);
    if (next.some((v) => !(Math.abs(v) < 1e9))) break;
    us.push(next); u = next;
  }
  if (us.length < 2) us.push(start);
  return { us, h, dx, number: most, end: h * (us.length - 1), cut: time / h > 3000.5 };
}

/** u_t = F without u_xx: every point of the profile goes along its own line dx/dt = c, du/dt = r. Returns the points at all moments and the moment of the first fold. */
export function characteristics(formula, f, a, b, time, n = 240) {
  const F = plain(formula), slope = (g) => Math.abs(g(1e-4) - g(0)) * 1e4 || 0; let pace = 0;
  for (let i = 0; i <= 40; i++) for (const t of [0, time]) { const x = a + ((b - a) * i) / 40, u = f(x); pace = Math.max(pace, slope((e) => F(u, 1, 0, x + e, t) - F(u, 0, 0, x + e, t)), slope((e) => F(u + e, 0, 0, x, t))); }
  const need = Math.ceil((time * pace) / 0.5), cut = need > 600; if (cut) time *= 600 / need; const steps = Math.max(80, Math.min(600, need));
  const near = (v) => Math.abs(v) < 1e-7;
  for (const [u, x, t] of [[0.37, a + 0.3 * (b - a), 0.1 * time], [-0.8, a + 0.7 * (b - a), 0.6 * time]]) {
    const [r0, r1, r2] = [0, 1, 2].map((p) => F(u, p, 0, x, t)); if (!near(F(u, 0.5, 1, x, t) - F(u, 0.5, 0, x, t)) || !near(r2 - 2 * r1 + r0)) throw new Error(T`carry годится для u_t = −c u_x без u_xx`);
  }
  const go = (x, u, t) => { const r = F(u, 0, 0, x, t); return [r - F(u, 1, 0, x, t), r]; }, h = time / steps, frames = []; let z = Array.from({ length: n + 1 }, (_, i) => { const x = a + ((b - a) * i) / n; return [x, f(x)]; }), fold = null;
  frames.push(z);
  for (let k = 0; k < steps; k++) {
    const t = k * h, next = z.map(([x, u]) => { const [c1, r1] = go(x, u, t), [c2, r2] = go(x + (h / 2) * c1, u + (h / 2) * r1, t + h / 2), [c3, r3] = go(x + (h / 2) * c2, u + (h / 2) * r2, t + h / 2), [c4, r4] = go(x + h * c3, u + h * r3, t + h); return [x + (h / 6) * (c1 + 2 * c2 + 2 * c3 + c4), u + (h / 6) * (r1 + 2 * r2 + 2 * r3 + r4)]; });
    if (fold === null) for (let i = 0; i < n; i++) { const was = z[i + 1][0] - z[i][0], now = next[i + 1][0] - next[i][0]; if (now <= 0 && was > 0) fold = Math.min(fold ?? Infinity, t + (h * was) / (was - now)); }
    frames.push(next); z = next;
  }
  const at = (t) => { const w = Math.max(0, Math.min(steps, t / h)), k = Math.min(steps - 1, Math.floor(w)); return frames[k].map(([x, u], i) => [x + (w - k) * (frames[k + 1][i][0] - x), u + (w - k) * (frames[k + 1][i][1] - u)]); };
  return { frames, at, fold, h, end: time, cut };
}

/** Coefficients of the sine series of f on (0, L), by Simpson's rule. */
export function sineSeries(f, L, N) {
  const n = 1200, h = L / n, v = Array.from({ length: n + 1 }, (_, i) => f(i * h) * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2)); if (!v.every(Number.isFinite)) throw new Error(T`Начальный профиль не определён на всём отрезке`);
  return Array.from({ length: N }, (_, k) => { let s = 0; for (let i = 1; i < n; i++) s += v[i] * Math.sin((Math.PI * (k + 1) * i) / n); return (2 / L) * (h / 3) * s; });
}

/** A square plate with the edges held at f, inside it starts from f too: u_t = kx u_xx + ky u_yy + G. The grid equations are solved exactly, through sines. */
export function plateOf(f, L, kx, ky, G, n = 39) {
  const h = L / (n + 1), S = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => Math.sqrt(2 / (n + 1)) * Math.sin((Math.PI * (i + 1) * (j + 1)) / (n + 1)))), own = (k) => S.map((_, i) => (4 * k * Math.sin((Math.PI * (i + 1)) / (2 * (n + 1))) ** 2) / (h * h)), [lx, ly] = [own(kx), own(ky)];
  const times = (A, B) => A.map((row) => { const out = new Float64Array(n); for (let k = 0; k < n; k++) { const v = row[k], other = B[k]; for (let j = 0; j < n; j++) out[j] += v * other[j]; } return out; }), both = (A) => times(times(S, A), S);
  const full = Array.from({ length: n + 2 }, (_, i) => Float64Array.from({ length: n + 2 }, (_, j) => { const v = f(i * h, j * h); if (!Number.isFinite(v)) throw new Error(T`Температура не определена на всей пластинке`); return v; }));
  const load = S.map((_, i) => Float64Array.from({ length: n }, (_, j) => G + (kx / (h * h)) * ((i === 0 ? full[0][j + 1] : 0) + (i === n - 1 ? full[n + 1][j + 1] : 0)) + (ky / (h * h)) * ((j === 0 ? full[i + 1][0] : 0) + (j === n - 1 ? full[i + 1][n + 1] : 0))));
  const rest = both(load).map((row, i) => row.map((v, j) => v / (lx[i] + ly[j]))), begin = both(S.map((_, i) => full[i + 1].slice(1, n + 1)));
  const at = (t) => { const inner = both(begin.map((row, i) => row.map((v, j) => rest[i][j] + (v - rest[i][j]) * Math.exp(-(lx[i] + ly[j]) * t)))); return full.map((row, i) => (i === 0 || i === n + 1 ? row : row.map((v, j) => (j === 0 || j === n + 1 ? v : inner[i - 1][j - 1])))); };
  /** The history of one point: a function of time that does not compute the whole plate. */
  const probe = ([x, y]) => {
    const [i, j] = [x, y].map((v) => Math.max(0, Math.min(n, Math.floor(v / h)))), [a, b] = [x / h - i, y / h - j], own = Array.from({ length: n }, () => new Float64Array(n)); let still = 0;
    for (const [p, q, w] of [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]]) { if (p === 0 || q === 0 || p === n + 1 || q === n + 1) { still += w * full[p][q]; continue; } for (let k = 0; k < n; k++) for (let m = 0; m < n; m++) own[k][m] += w * S[p - 1][k] * S[q - 1][m]; }
    for (let k = 0; k < n; k++) for (let m = 0; m < n; m++) { still += own[k][m] * rest[k][m]; own[k][m] *= begin[k][m] - rest[k][m]; }
    return (t) => { const [e, g] = [lx, ly].map((l) => l.map((v) => Math.exp(-v * t))); let s = still; for (let k = 0; k < n; k++) { let r = 0; for (let m = 0; m < n; m++) r += own[k][m] * g[m]; s += r * e[k]; } return s; };
  };
  return { at, probe, h, n: n + 2 };
}
export const onPlate = (u, h, [x, y]) => { const m = u.length - 1, i = Math.max(0, Math.min(m - 1, Math.floor(x / h))), j = Math.max(0, Math.min(m - 1, Math.floor(y / h))), [a, b] = [x / h - i, y / h - j]; return (1 - a) * ((1 - b) * u[i][j] + b * u[i][j + 1]) + a * ((1 - b) * u[i + 1][j] + b * u[i + 1][j + 1]); };

/** A liquid of density 1 in a round pipe of the radius R starts from rest under the pressure drop G: v_t = G + m (v_rr + v_r / r). */
export function pipeOf(G, m, R, time, n = 60, steps = 160) {
  const h = R / n, dt = time / steps, z = (m * dt) / (h * h), vs = [new Float64Array(n + 1)], [a, b, c, w] = Array.from({ length: 4 }, () => new Float64Array(n + 1)); let v = vs[0];
  for (let i = 1; i < n; i++) { a[i] = -z * (1 - 0.5 / i); c[i] = -z * (1 + 0.5 / i); b[i] = 1 + 2 * z; } b[0] = 1 + 4 * z; c[0] = -4 * z; b[n] = 1;
  for (let k = 0; k < steps; k++) { const d = v.map((x) => x + dt * G); d[n] = 0; sweep(a, b, c, d, n + 1, w); vs.push(d); v = d; }
  const at = (t) => { const q = Math.max(0, Math.min(steps, t / dt)), k = Math.min(steps - 1, Math.floor(q)); return vs[k].map((x, i) => x + (q - k) * (vs[k + 1][i] - x)); };
  const way = [vs[0]]; for (let k = 1; k <= steps; k++) way.push(way[k - 1].map((x, i) => x + (dt * (vs[k][i] + vs[k - 1][i])) / 2)); // how far each layer has gone
  return { h, at, gone: (t) => way[Math.round(Math.max(0, Math.min(steps, t / dt)))], flux: (t) => { const u = at(t); let s = 0; for (let i = 0; i < n; i++) { const [p, q] = [i * h, (i + 1) * h]; s += (h / 6) * (u[i] * p + 4 * ((u[i] + u[i + 1]) / 2) * ((p + q) / 2) + u[i + 1] * q); } return 2 * Math.PI * s; } };
}
