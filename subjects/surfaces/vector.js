// Vectors as plain arrays and the colors with a meaning.
import { colors } from '../../engine/theme.js';

/** Vector product: across both, as long as the area of the parallelogram. */
export const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
/** a + k b */
export const add = (a, b, k = 1) => a.map((x, i) => x + k * b[i]);
export const dot = (a, b) => a.reduce((s, x, k) => s + x * b[k], 0);
export const size = (v) => Math.hypot(...v);
export const unit = (v) => { const n = size(v); return v.map((x) => x / n); };
/** The point at the share s of the way from a to b. */
export const between = (a, b, s) => a.map((x, k) => x + (b[k] - x) * s);
/** Points of a segment. */
export const walk = (a, b, n = 60) => Array.from({ length: n + 1 }, (_, k) => between(a, b, k / n));

export const direction = (a) => [Math.cos(a), Math.sin(a)];
/** Handle that turns the direction from p; the angle is the argument number arg, from 0 to 2π. */
export const compass = (arg, p, a) => ({ arg, at: add(p, direction(a)), value: (z) => (Math.atan2(z[1] - p[1], z[0] - p[0]) + 2 * Math.PI) % (2 * Math.PI) });

/** Orange is a rate: a gradient, a slope, a velocity. */
export const rate = () => colors.series[0];
/** Blue is the thing itself: the land, a surface, a solid. */
export const body = () => colors.series[1];
export const ink = () => colors.ink;
export const BIND = ['x', 'y'];
