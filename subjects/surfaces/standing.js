// The land as a surface in the second plane with everything that stands on it. Other modes use it with their own figures.
import { T } from '../../engine/i18n.js';
import { paint } from '../../engine/figures.js';
import { isVector, show } from '../../engine/values.js';
import { mainRange, sample } from './terrain.js';
import { camera } from './surface.js';
import { drawSurface, levelStepOn } from './relief.js';

/** row: the row of the function; shapes: the table of figures, their painters lift() get what is said at the top of land.js; water: its height, if there is any. */
export function drawLand(plane, now, { row, shapes, water }) {
  const { items, turn, view, main } = now, f = row.fn, half = view.size, region = [view.x - half, view.x + half, view.y - half, view.y + half];
  const [low, top] = mainRange(sample(f, region, 40, 40).z), high = top > low ? top : low + 1, stretch = Math.min(1, (1.3 * half) / (high - low));
  const look = camera({ yaw: turn.yaw, tilt: Math.min(1.5, turn.tilt + 0.2) }, [view.x, view.y, (low + high) / 2], stretch);
  plane.view = { x: 0, y: 0, scale: Math.max((2.95 * half) / plane.w, (2.3 * half) / plane.h) };
  drawSurface(plane, f, region, look, { low, high, step: levelStepOn(main), water }, turn);
  const over = (p) => look([...p, f(...p)]), inside = ([x, y]) => x >= region[0] && x <= region[1] && y >= region[2] && y <= region[3];
  paint(plane, shapes, { ...now, f, region, half, low, look, over, inside }, 'lift');
  for (const it of items) if (isVector(it.value) && it.value.length === 2 && inside(it.value)) { plane.dot(over(it.value), 5.5, it.color); if (it.name) plane.tag(it.name, over(it.value)); }
  return { title: stretch < 0.95 ? T`Поверхность ${row.name || 'z'}, высоты уменьшены в ${show(1 / stretch, 2)} раза` : T`Поверхность ${row.name || 'z'}` };
}
