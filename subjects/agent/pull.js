// Buttons under the levers of mine(…): a press writes the number of the lever at the end of the list in the row, as if the reader had typed it.
// The workbench only moves typed points and knows nothing of presses, so the row is found among the inputs of the page.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { FONT, blue, centered } from './grid.js';

const TOOLS = 52; // height of the strip at the bottom of the plane where the workbench keeps its own buttons, px
const LIST = /^(.*\bmine\(.*,\s*)\(([\d\s,]*)\)(\s*\)\s*)$/, HIGH = 40, SLIP = 8; // height of a button and how far a finger may slip, px
const numbers = (list) => list.split(',').map(Number);

/** The row with one more pull at the end, null if this row does not hold the pulls that are drawn. */
export function pressed(text, log, lever) {
  const [, head, list, tail] = LIST.exec(text) ?? [];
  return head && numbers(list).join() === log.map(([a]) => a + 1).join() ? `${head}(${list.trim()}, ${lever})${tail}` : null;
}

const drawn = new WeakMap(); // canvas -> { log, buttons } of the last picture
function buttonAt(canvas, e) {
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  return drawn.get(canvas).buttons.find((b) => Math.abs(x - b.x) <= b.wide / 2 && Math.abs(y - b.y) <= HIGH / 2);
}
function listen(canvas) {
  let from = null;
  canvas.addEventListener('pointerdown', (e) => { from = e.isPrimary && e.button === 0 ? e : null; });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && buttonAt(canvas, e)) canvas.style.cursor = 'pointer'; });
  canvas.addEventListener('pointerup', (e) => {
    const b = from && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < SLIP && buttonAt(canvas, from);
    from = null;
    if (!b) return;
    for (const input of document.querySelectorAll('#rows input.text')) {
      const text = pressed(input.value, drawn.get(canvas).log, b.lever);
      if (text) { input.value = text; input.dispatchEvent(new Event('input')); return; }
    }
  });
}

/** Draws the buttons at the bottom of the plane and makes them work. log: the pulls as they are written in the row. */
export function pullButtons(plane, levers, log) {
  const { canvas, ctx } = plane, step = plane.px([2, 0])[0] - plane.px([1, 0])[0], wide = Math.min(120, 0.86 * step), y = plane.h - TOOLS - HIGH / 2;
  const buttons = Array.from({ length: levers }, (_, i) => ({ lever: i + 1, x: plane.px([i + 1, 0])[0], y, wide }));
  for (const { lever, x } of buttons) {
    ctx.beginPath(); ctx.roundRect(x - wide / 2, y - HIGH / 2, wide, HIGH, 10);
    ctx.fillStyle = colors.paper; ctx.fill(); ctx.strokeStyle = blue(); ctx.lineWidth = 2; ctx.stroke();
    const label = T`Нажать ${lever}`; ctx.font = `17px ${FONT}`;
    centered(plane, ctx.measureText(label).width < wide - 8 ? label : String(lever), x, y, colors.ink, 17);
  }
  if (!canvas?.addEventListener) return; // a picture without a page
  if (!drawn.has(canvas)) listen(canvas);
  drawn.set(canvas, { log, buttons });
}
/** The picture has no buttons any more. */
export const noButtons = ({ canvas }) => { if (canvas && drawn.has(canvas)) drawn.get(canvas).buttons = []; };
