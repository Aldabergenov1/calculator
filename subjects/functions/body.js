// A body of revolution as a stack of disks around the horizontal axis. Drawn without a depth buffer: disks go from the far
// one to the near one along the axis, and of each only the faces turned to the viewer are painted.

const SIDES = 36;

/** Directions of the x axis, of the vertical and of the depth on the screen; yaw and tilt are angles of now.turn. */
function camera({ yaw, tilt }) {
  const [cy, sy, ct, st] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt)];
  return ([x, y, z]) => { const depth = -x * sy + z * cy; return [x * cy + z * sy, y * ct - depth * st, y * st + depth * ct]; };
}

/** disks: [{ from, to, y }], y is the radius. paint(points, light) draws a flat polygon, light is from 0 to 1. */
export function paintBody(disks, turn, middle, paint) {
  const look = camera(turn), toward = look([1, 0, 0])[2], order = toward > 0 ? disks : [...disks].reverse();
  const at = (x, r, k) => look([x - middle, r * Math.cos((2 * Math.PI * k) / SIDES), r * Math.sin((2 * Math.PI * k) / SIDES)]);
  for (const { from, to, y } of order) {
    const r = Math.abs(y);
    for (let k = 0; k < SIDES; k++) {
      const facing = look([0, Math.cos((2 * Math.PI * (k + 0.5)) / SIDES), Math.sin((2 * Math.PI * (k + 0.5)) / SIDES)])[2];
      if (facing > 0) paint([at(from, r, k), at(to, r, k), at(to, r, k + 1), at(from, r, k + 1)], facing, 'side');
    }
    paint(Array.from({ length: SIDES }, (_, k) => at(toward > 0 ? to : from, r, k)), Math.abs(toward), 'face');
  }
}
