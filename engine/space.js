// Space on the same canvas as the plane, without WebGL: a camera and the order of drawing.
// The projection is parallel: parallel lines must look parallel in linear algebra, and depth is seen when the picture turns.
// turn: { yaw, tilt } in radians; z looks up, at yaw = 0 the viewer stands on the side of negative y.

/** A point of space -> a point of the plane, in the same units; the plane then does the rest: scale, shift, labels. */
export function flat({ yaw, tilt }, [x, y, z]) {
  const away = Math.cos(yaw) * y - Math.sin(yaw) * x; // distance along the floor from the viewer
  return [Math.cos(yaw) * x + Math.sin(yaw) * y, away * Math.sin(tilt) + z * Math.cos(tilt)];
}
/** Unit vector to the viewer. */
export const toViewer = ({ yaw, tilt }) => [Math.sin(yaw) * Math.cos(tilt), -Math.cos(yaw) * Math.cos(tilt), Math.sin(tilt)];

/**
 * Where a point goes when it is dragged by (dx, dy) on the plane. A finger gives two numbers and a point has three,
 * so it moves over the horizontal plane or, if upright, along z. When the camera looks along this plane, the lost direction stands still.
 */
export function dragged({ yaw, tilt }, [x, y, z], [dx, dy], upright) {
  if (upright) return [x, y, Math.abs(Math.cos(tilt)) < 0.2 ? z : z + dy / Math.cos(tilt)];
  const away = Math.abs(Math.sin(tilt)) < 0.2 ? 0 : dy / Math.sin(tilt);
  return [x + Math.cos(yaw) * dx - Math.sin(yaw) * away, y + Math.sin(yaw) * dx + Math.cos(yaw) * away, z];
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
function normal(points) { // Newell: works for any flat polygon, also if some points coincide
  const n = [0, 0, 0];
  points.forEach((p, k) => { const q = points[(k + 1) % points.length]; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, l = (i + 2) % 3; n[i] += (p[j] - q[j]) * (p[l] + q[l]); } });
  const len = Math.hypot(...n);
  return len > 1e-9 ? n.map((x) => x / len) : null;
}

const EPS = 1e-7;
/** Two parts of a convex polygon or of a segment (two points): on the side of the normal and on the other one, null if a part is empty. */
export function cut(points, n, c) {
  const at = points.map((p) => dot(n, p) - c);
  return [1, -1].map((sign) => {
    if (!at.some((d) => sign * d > EPS)) return null;
    const out = [], last = points.length === 2 ? 1 : points.length;
    for (let k = 0; k < points.length; k++) {
      const next = (k + 1) % points.length, a = sign * at[k], b = sign * at[next];
      if (a >= -EPS) out.push(points[k]);
      if (k < last && ((a > EPS && b < -EPS) || (a < -EPS && b > EPS))) out.push(mix(points[k], points[next], a / (a - b)));
    }
    return out;
  });
}

/**
 * Things to draw -> the same things in order from the far ones to the near ones, cut where they pass through each other.
 * A thing is { points, … }: one point, a segment or a flat convex polygon. The rest of its fields goes to the pieces.
 * Polygons divide space (a BSP tree), so an arrow through a half-transparent plane is behind it on one side and in front on the other.
 */
export function ordered(things, viewer) {
  const divider = things.find((t) => t.points.length > 2 && normal(t.points));
  if (!divider) return things.map((t) => [t, t.points.reduce((s, p) => s + dot(p, viewer), 0) / t.points.length]).sort((a, b) => a[1] - b[1]).map(([t]) => t);
  const n = normal(divider.points), c = dot(n, divider.points[0]), front = [], back = [], here = [];
  for (const t of things) {
    const [a, b] = t === divider ? [null, null] : cut(t.points, n, c);
    if (a) front.push(b ? { ...t, points: a } : t);
    if (b) back.push(a ? { ...t, points: b } : t);
    if (!a && !b) here.push(t);
  }
  here.sort((a, b) => b.points.length - a.points.length); // a line that lies in a polygon is drawn over it
  const [far, near] = dot(n, viewer) >= 0 ? [back, front] : [front, back];
  return [...ordered(far, viewer), ...here, ...ordered(near, viewer)];
}

/** Collects figures of space and draws them on a Plane (engine/plane.js) at once: order matters here, unlike on the plane. */
export class Space {
  constructor(plane, turn) { this.plane = plane; this.turn = turn; this.things = []; this.names = []; this.fade = 1; }

  add(points, draw) { this.things.push({ points, draw, fade: this.fade }); }
  face(points, { color, alpha = 0.2 }) { this.add(points, (p) => this.plane.line(p, { closed: true, fill: color, color, width: 0, alpha })); }
  /** Not transparent; the stroke of the same color closes the gaps between neighbours. */
  solidFace(points, color) { this.add(points, (p) => this.plane.line(p, { closed: true, fill: color, color, width: 1 })); }
  line([a, b], style) { this.add([a, b], (p) => this.plane.line(p, style)); }
  path(points, style) { for (let k = 1; k < points.length; k++) this.line([points[k - 1], points[k]], style); }
  dot(point, r, color) { this.add([point], ([p]) => this.plane.dot(p, r, color, null)); }
  arrow(from, to, { color, width = 3, dash } = {}) {
    const [a, b] = [from, to].map((p) => this.plane.px(flat(this.turn, p))), len = Math.hypot(a[0] - b[0], a[1] - b[1]), head = Math.min(6 + 2.2 * width, len * 0.6);
    if (len < 1) { this.dot(to, 3.5, color); return; } // it looks at the viewer
    const neck = mix(to, from, (0.8 * head) / len);
    this.line([from, neck], { color, width, dash });
    this.add([mix(neck, to, 0.5)], () => this.plane.head(flat(this.turn, from), flat(this.turn, to), { color, width }));
  }
  /** Height of a point over the screen: positive ones are closer to the viewer. */
  near(point) { return dot(point, toViewer(this.turn)); }
  /** A name is always readable: it is drawn over everything. */
  tag(text, point, color, dx = 10, dy = -12) { this.names.push({ text, point, color, dx, dy, fade: this.fade }); }

  render() {
    const { plane, turn } = this, old = plane.fade;
    for (const { points, draw, fade } of ordered(this.things, toViewer(turn))) { plane.fade = fade; draw(points.map((p) => flat(turn, p))); }
    for (const { text, point, color, dx, dy, fade } of this.names) { plane.fade = fade; plane.tag(text, flat(turn, point), dx, dy, color); }
    plane.fade = old;
  }
}
