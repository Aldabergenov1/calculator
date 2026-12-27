// Mouse and fingers on the main plane: moving and scaling it, dragging points, turning space.
import { niceStep } from './plane.js';
import { dragged, flat } from './space.js';

const MIN_SIZE = 1e-4, MAX_SIZE = 1e5;
export const clampSize = (x) => Math.max(MIN_SIZE, Math.min(MAX_SIZE, x));
const limitTilt = (x) => Math.max(-1.5, Math.min(1.5, x));

/**
 * Dragging over a canvas turns `turn`. way: 1 or -1, which way the picture follows the finger; it depends on the projection of the canvas.
 * enabled(): is there a body now; press(), changed(): see createGestures().
 */
export function turnable(canvas, turn, { way = 1, enabled, press, changed }) {
  let from = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!enabled()) return;
    press();
    from = { x: e.clientX, y: e.clientY, ...turn };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => { if (from) { rotate(turn, from, way * (e.clientX - from.x), e.clientY - from.y); changed(); } });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { from = null; });
}
function rotate(turn, from, dx, dy) { turn.yaw = from.yaw + dx / 120; turn.tilt = limitTilt(from.tilt + dy / 120); }

/**
 * plane: the Plane of the canvas; turn: { yaw, tilt }, changed in place.
 * host: what the gestures ask and tell.
 *   view, view = {…}   { x, y, size, tall } of the plane
 *   solid              does the plane show space
 *   grips              points that can be dragged: [{ key, at }]
 *   grab(grip)         a point is taken; returns move(to, digits), called on the way
 *   press()            a finger or the wheel touched the plane
 *   read(point)        the point under the mouse, null if there is none
 *   changed()          the view or the turn has changed, draw again
 *   done()             the gesture is over
 * Returns { active, upright, forget }: upright(key) tells if a point of space moves along z and not over the floor; a tap switches it.
 */
export function createGestures(plane, turn, host) {
  const { canvas } = plane, fingers = new Map(), upright = new Set();
  let drag = null, pinch = null; // drag: { x, y, grip, move, tap } or { x, y, view, turn }

  const pointer = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const digits = () => Math.max(0, Math.ceil(-Math.log10(Math.min(plane.view.scale, plane.scaleY))));
  /** Snaps coordinates to the grid within 7 px. Alt turns it off. */
  const snap = (point, e) => (e.altKey ? point : point.map((x, k) => {
    const unit = k === 1 && !host.solid ? plane.scaleY : plane.view.scale, step = niceStep(unit) / 2, node = Math.round(x / step) * step;
    return Math.abs(x - node) < 7 * unit ? node : x;
  }));

  function gripAt(x, y, reach) {
    let best = null;
    for (const grip of host.grips) {
      const [a, b] = plane.px(host.solid ? flat(turn, grip.at) : grip.at), d = Math.hypot(a - x, b - y);
      if (d < reach && (!best || d < best.d - 1)) best = { d, grip }; // of two in one place the earlier row: figures are usually written after what they stand on
    }
    return best?.grip;
  }
  /** Changes the scale so that the point z of the plane stays where it is. */
  function zoom(z, size) {
    const { view } = host, k = size / view.size;
    host.view = { ...view, x: z[0] + (view.x - z[0]) * k, y: z[1] + (view.y - z[1]) * k, size };
    host.changed();
  }
  function spread() {
    const [a, b] = [...fingers.values()];
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, span: Math.max(12, Math.hypot(a[0] - b[0], a[1] - b[1])) };
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    host.press();
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = pointer(e);
    fingers.set(e.pointerId, [x, y]);
    if (fingers.size === 2) { drag = null; const p = spread(); pinch = { span: p.span, z: plane.at(p.x, p.y), size: host.view.size }; }
    if (fingers.size > 1) return;
    const grip = gripAt(x, y, e.pointerType === 'touch' ? 24 : 13);
    drag = grip ? { x, y, grip, move: host.grab(grip), tap: host.solid } : { x, y, view: { ...host.view }, turn: { ...turn } };
  });

  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = pointer(e), z = plane.at(x, y);
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
    if (pinch) { if (fingers.size === 2) pinchTo(spread()); return; }
    host.read(host.solid ? null : z, digits());
    if (!drag) { canvas.style.cursor = gripAt(x, y, 13) ? 'grab' : host.solid ? 'move' : 'default'; return; }
    if (drag.tap && Math.hypot(x - drag.x, y - drag.y) < 5) return; // still a tap
    drag.tap = false;
    if (drag.grip) dragPoint(z, e);
    else if (host.solid) { rotate(turn, drag.turn, drag.x - x, y - drag.y); host.changed(); }
    else { host.view = { ...host.view, x: drag.view.x - (x - drag.x) * plane.view.scale, y: drag.view.y + (y - drag.y) * plane.scaleY }; host.changed(); }
  });
  function pinchTo({ x, y, span }) {
    const size = clampSize((pinch.size * pinch.span) / span), scale = (2 * size) / Math.min(plane.w, plane.h), { view } = host;
    host.view = { ...view, x: pinch.z[0] - (x - plane.w / 2) * scale, y: pinch.z[1] + ((y - plane.h / 2) * scale) / view.tall, size }; // the point between the fingers stays there
    host.changed();
  }
  function dragPoint(z, e) {
    if (!host.solid) { drag.move(snap(z, e), digits()); return; }
    const start = plane.at(drag.x, drag.y), to = snap(dragged(turn, drag.grip.at, [z[0] - start[0], z[1] - start[1]], upright.has(drag.grip.key)), e);
    host.read(to, digits());
    drag.move(to, digits());
  }

  function letGo(e) {
    if (drag?.tap && e.type === 'pointerup') { const { key } = drag.grip; if (!upright.delete(key)) upright.add(key); host.changed(); }
    fingers.delete(e.pointerId);
    if (fingers.size) return;
    drag = pinch = null;
    if (host.solid) host.read(null);
    host.done();
  }
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);
  canvas.addEventListener('pointerleave', () => { if (!drag) host.read(null); });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    host.press();
    const { view } = host, by = Math.max(-60, Math.min(60, e.deltaY));
    zoom(host.solid ? [view.x, view.y] : plane.at(...pointer(e)), clampSize(view.size * Math.exp(by * 0.0022)));
    host.done();
  }, { passive: false });

  return { get active() { return Boolean(drag); }, upright: (key) => upright.has(key), forget: () => upright.clear() };
}
