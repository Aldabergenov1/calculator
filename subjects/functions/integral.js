// Numerical integrals. The nodes never fall on the ends, so sin(x)/x or 1/sqrt(x) from zero need no special care.

const NODES = [0.991455371120812639, 0.949107912342758525, 0.864864423359769073, 0.741531185599394440, 0.586087235467691130, 0.405845151377397167, 0.207784955007898468, 0];
const KRONROD = [0.022935322010529225, 0.063092092629978553, 0.104790010322250184, 0.140653259715525919, 0.169004726639267903, 0.190350578064785410, 0.204432940075298892, 0.209482141084727828];
const GAUSS = [0, 0.129484966168869693, 0, 0.279705391489276668, 0, 0.381830050505118945, 0, 0.417959183673469388];

/** Value by 15 nodes and its distance from the value by 7 of them. */
function rule(f, a, b) {
  const c = (a + b) / 2, h = (b - a) / 2;
  let fine = 0, rough = 0;
  NODES.forEach((t, k) => { const y = t ? f(c - h * t) + f(c + h * t) : f(c); fine += KRONROD[k] * y; rough += GAUSS[k] * y; });
  return [h * fine, Math.abs(h * (fine - rough))];
}

/** Integral of f from a to b; NaN where it does not exist (1/x across zero) or f is not a number. */
export function integral(f, a, b) {
  if (a === b) return 0;
  const [first] = rule(f, a, b), allowed = 1e-12 * Math.max(1, Number.isFinite(first) ? Math.abs(first) : 1);
  const refine = (from, to, depth) => {
    const [value, error] = rule(f, from, to);
    if (Number.isNaN(value) || error <= allowed) return value;
    if (!depth) return Math.abs(value) < 1e-4 ? value : NaN; // the piece at a divergence does not get smaller
    const middle = (from + to) / 2, left = refine(from, middle, depth - 1);
    return Number.isNaN(left) ? NaN : left + refine(middle, to, depth - 1);
  };
  return refine(a, b, 40);
}

const step = (f, a, b) => { const c = (a + b) / 2, h = (b - a) / 2, d = h * Math.sqrt(0.6); return (h * (5 * f(c - d) + 8 * f(c) + 5 * f(c + d))) / 9; };

/** Integrals of f from a to each of the increasing xs, for a graph: every piece is counted once. */
export function accumulate(f, a, xs) {
  const out = new Array(xs.length), found = xs.findIndex((x) => x >= a), start = found < 0 ? xs.length - 1 : found;
  out[start] = integral(f, a, xs[start]);
  for (let k = start + 1; k < xs.length; k++) out[k] = out[k - 1] + step(f, xs[k - 1], xs[k]);
  for (let k = start - 1; k >= 0; k--) out[k] = out[k + 1] - step(f, xs[k], xs[k + 1]);
  return out;
}
