// A coordinate plane on a canvas: axes, lines, arrows, points and labels.
import { colors } from './theme.js';

const FONT = '"CMU Serif", "Cambria Math", Cambria, Georgia, serif';

export function niceStep(scale, px = 85) {
  const raw = scale * px, p = 10 ** Math.floor(Math.log10(raw));
  return p * [1, 2, 5, 10].find((m) => m * p >= raw * (1 - 1e-9));
}

/** fade: opacity of everything drawn next, for rows that appear and disappear.
 *  rough: the picture is about to change, a figure that is dear to draw may be drawn roughly.
 *  settings: of getContext('2d'). view.x, view.y at the center, view.scale units per pixel; w and h in CSS pixels. view.tall: how many times y is stretched against x, 1 if absent. */
export class Plane {
  constructor(canvas, settings) { this.canvas = canvas; this.ctx = canvas.getContext('2d', settings); this.w = this.h = 1; this.view = { x: 0, y: 0, scale: 0.01 }; this.fade = 1; }

  begin(density) {
    this.ctx.setTransform(density, 0, 0, density, 0, 0);
    this.ctx.clearRect(0, 0, this.w, this.h);
    this.fade = 1;
  }

  /** Units of y per pixel. */
  get scaleY() { return this.view.scale / (this.view.tall || 1); }
  px(z) { const v = this.view; return [this.w / 2 + (z[0] - v.x) / v.scale, this.h / 2 - (z[1] - v.y) / this.scaleY]; }
  at(x, y) { const v = this.view; return [v.x + (x - this.w / 2) * v.scale, v.y - (y - this.h / 2) * this.scaleY]; }
  /** Visible rectangle: [x0, x1, y0, y1]. */
  get bounds() { const [x0, y0] = this.at(0, this.h), [x1, y1] = this.at(this.w, 0); return [x0, x1, y0, y1]; }

  /** grid = false: only the axes with numbers, when the subject draws its own grid. */
  axes({ grid = true } = {}) {
    const { ctx, w, h } = this, step = niceStep(this.view.scale), stepY = niceStep(this.scaleY), [x0, x1, y0, y1] = this.bounds, [ox, oy] = this.px([0, 0]);
    const label = (k, by) => (k * by).toFixed(Math.max(0, -Math.floor(Math.log10(by) + 1e-9))).replace('-', '−');
    ctx.lineWidth = 1;
    const rule = (a, b, c, d, zero) => { if (!zero && !grid) return; ctx.strokeStyle = zero ? colors.axis : colors.grid; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); };
    for (let k = Math.ceil(x0 / step); k * step <= x1; k++) { const x = Math.round(this.px([k * step, 0])[0]) + 0.5; rule(x, 0, x, h, k === 0); }
    for (let k = Math.ceil(y0 / stepY); k * stepY <= y1; k++) { const y = Math.round(this.px([0, k * stepY])[1]) + 0.5; rule(0, y, w, y, k === 0); }
    ctx.textBaseline = 'top'; ctx.textAlign = 'center';
    for (let k = Math.ceil(x0 / step); k * step <= x1; k++) if (k) this.write(label(k, step), this.px([k * step, 0])[0], Math.min(h - 20, Math.max(6, oy + 6)));
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    for (let k = Math.ceil(y0 / stepY); k * stepY <= y1; k++) if (k) this.write(label(k, stepY), Math.min(w - 40, Math.max(6, ox + 6)), this.px([0, k * stepY])[1]);
  }

  write(text, x, y, color = colors.label, font = `14px ${FONT}`) {
    const { ctx } = this;
    ctx.globalAlpha = this.fade;
    ctx.font = font; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = colors.paper; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.globalAlpha = 1;
  }
  /** Name next to a point. */
  tag(text, z, dx = 10, dy = -12, color = colors.ink) {
    const [x, y] = this.px(z);
    this.ctx.textAlign = 'left'; this.ctx.textBaseline = 'middle';
    this.write(text, x + dx, y + dy, color, `italic 18px ${FONT}`);
  }

  path(points, closed = false) {
    this.ctx.beginPath();
    let pen = false;
    for (const z of points) {
      if (!z || !Number.isFinite(z[0]) || !Number.isFinite(z[1])) { pen = false; continue; } // a gap in a curve
      const [x, y] = this.px(z).map((v) => Math.max(-1e5, Math.min(1e5, v)));
      if (pen) this.ctx.lineTo(x, y); else this.ctx.moveTo(x, y);
      pen = true;
    }
    if (closed) this.ctx.closePath();
  }
  line(points, { color = colors.ink, width = 2.5, dash = [], closed = false, fill = null, alpha = 1 } = {}) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha * this.fade; ctx.lineJoin = ctx.lineCap = 'round'; ctx.setLineDash(dash);
    this.path(points, closed);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (width) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); }
    ctx.restore();
  }
  arrow(from, to, { color = colors.ink, width = 3, dash = [], alpha = 1 } = {}) {
    const [x0, y0] = this.px(from), [x, y] = this.px(to), len = Math.hypot(x - x0, y - y0);
    if (len < 1) { this.dot(to, 3.5, color, null); return; }
    const size = Math.min(6 + 2.2 * width, len * 0.6), a = Math.atan2(y - y0, x - x0), back = this.at(x - size * 0.8 * Math.cos(a), y - size * 0.8 * Math.sin(a));
    this.line([from, back], { color, width, dash, alpha });
    this.head(from, to, { color, width, alpha });
  }
  /** The triangle at the end of an arrow. */
  head(from, to, { color = colors.ink, width = 3, alpha = 1 } = {}) {
    const [x0, y0] = this.px(from), [x, y] = this.px(to), size = Math.min(6 + 2.2 * width, Math.hypot(x - x0, y - y0) * 0.6), a = Math.atan2(y - y0, x - x0), { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha * this.fade; ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y);
    for (const t of [0.42, -0.42]) ctx.lineTo(x - size * Math.cos(a + t), y - size * Math.sin(a + t));
    ctx.fill(); ctx.restore();
  }
  dot(z, r = 5, fill = colors.ink, stroke = colors.paper, width = 2) {
    const { ctx } = this, [x, y] = this.px(z);
    ctx.globalAlpha = this.fade;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
}
