// Pictures of a land f(x, y): the map with tints and level lines, a piece of it under a glass, the surface.
// Height is a shade of blue. Both pictures use the same levels.
import { blend, colors, css } from '../../engine/theme.js';
import { Plane } from '../../engine/plane.js';
import { isNumber, show } from '../../engine/values.js';
import { levelLine, levelStep, mainRange, sample } from './terrain.js';
import { paintSurface } from './surface.js';

/** f(x, y) with a number for a value; a map, a field or a surface r(u, v) gives several. */
export const isLand = (it) => it.kind === 'func' && it.vars.length === 2 && (it.land ??= (() => { try { return isNumber(it.fn(0.37, 0.61)); } catch { return true; } })());
/** The row that is the land: the first f(x, y) that is not just the condition of a region. */
export const landRow = (items) => items.find((it) => isLand(it) && !items.some((one) => one.shape?.type === 'region' && one.shape.G === it.fn));
export const landOf = (items) => landRow(items)?.fn;

const flooded = () => blend(colors.paper, colors.label, 0.45);
const shade = (t) => blend(colors.paper, colors.series[1], 0.05 + 0.62 * Math.max(0, Math.min(1, t)));

// The land is dear to draw and stays the same while a point is dragged, so a ready picture of it is kept. The rows are compiled anew
// at every move, and a function is recognized by its values at a few points in general position.
const PROBES = Array.from({ length: 14 }, (_, k) => [(0.137 + 0.618034 * k) % 1, (0.291 + 0.754878 * k) % 1]);
export const fingerprint = (f, [x0, x1, y0, y1]) => PROBES.map(([a, b]) => String(f(x0 + a * (x1 - x0), y0 + b * (y1 - y0))));
const kept = {}; // name -> { plane, key, result }
const SMALL_PATHS = { willReadFrequently: true }; // keeps the canvas off the GPU: a thousand small faces are painted there twice as slowly
/** Draws a layer or takes the ready one; key: everything it depends on besides the plane and the theme. Returns what paint has returned. */
export function layer(name, plane, key, paint) {
  const old = kept[name] ??= { plane: new Plane(document.createElement('canvas'), SMALL_PATHS), key: '' }, { width, height } = plane.canvas;
  const full = JSON.stringify([key, Boolean(plane.rough), width, height, plane.view, colors.paper, document.fonts.check('14px "CMU Serif"')]);
  if (old.key !== full) {
    Object.assign(old.plane.canvas, { width, height });
    Object.assign(old.plane, { w: plane.w, h: plane.h, view: { ...plane.view }, rough: plane.rough });
    old.plane.begin(width / plane.w);
    old.result = paint(old.plane);
    old.key = full;
  }
  plane.ctx.drawImage(old.plane.canvas, 0, 0, plane.w, plane.h);
  return old.result;
}

/** Heights over the visible part of the plane and the levels to be drawn. */
function survey(plane, f) {
  const cell = plane.rough ? 12 : 8, grid = sample(f, plane.bounds, Math.ceil(plane.w / cell), Math.ceil(plane.h / cell)), range = mainRange(grid.z);
  return { grid, low: range[0], high: range[1] > range[0] ? range[1] : range[0] + 1, step: levelStep(range) };
}

let sheet = null; // small canvas for the tints
/** Every band between two levels has its own flat shade. Between the nodes the height is taken from the four around it. */
function tint(plane, { grid: { nx, ny, z }, low, high, step }, water = -Infinity) {
  sheet ??= document.createElement('canvas');
  const dot = plane.rough ? 3 : 1.5, w = sheet.width = Math.ceil(plane.w / dot), h = sheet.height = Math.ceil(plane.h / dot), ctx = sheet.getContext('2d'), image = ctx.createImageData(w, h);
  const pixels = new Uint32Array(image.data.buffer), shades = new Map(), wet = 'water', across = new Float64Array(nx + 1); // heights over the current line of pixels
  const shadeOf = (k) => { // four bytes of a pixel as one number
    if (!shades.has(k)) shades.set(k, new Uint32Array(new Uint8ClampedArray([...(k === wet ? flooded() : shade(((k + 0.5) * step - low) / (high - low))), 255]).buffer)[0]);
    return shades.get(k);
  };
  for (let row = 0, at = 0; row < h; row++) {
    const v = ((h - row - 0.5) / h) * ny, j = Math.min(ny - 1, Math.floor(v)), b = v - j, n = j * (nx + 1);
    for (let i = 0; i <= nx; i++) across[i] = (1 - b) * z[n + i] + b * z[n + i + nx + 1];
    for (let col = 0, last = null, color = 0; col < w; col++, at++) {
      const u = ((col + 0.5) / w) * nx, i = Math.min(nx - 1, Math.floor(u)), height = across[i] + (u - i) * (across[i + 1] - across[i]);
      if (height !== height) continue; // NaN: there is no land here
      const k = height < water ? wet : Math.floor(height / step);
      if (k !== last) { last = k; color = shadeOf(k); }
      pixels[at] = color;
    }
  }
  ctx.putImageData(image, 0, 0);
  plane.ctx.drawImage(sheet, 0, 0, plane.w, plane.h);
}

/** Many separate pieces of a line as one path: a level line has hundreds of them, and a stroke for each is dear. */
export const strokes = (plane, pieces, style) => { if (pieces.length) plane.line(pieces.flatMap((piece) => [...piece, null]), style); };

function drawLevels(plane, { grid, low, high, step }, numbers = true) {
  const margin = 0.5 * (high - low), digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const off = ([x, y]) => Math.abs((y - plane.h / 2) * 1.6 - (x - plane.w / 2)); // from the ray that goes from the center to the lower right: the numbers stand along it
  for (let k = Math.ceil((low - margin) / step); k * step <= high + margin; k++) {
    const pieces = levelLine(grid, k * step);
    strokes(plane, pieces, { color: colors.label, width: 1.1, alpha: 0.75 });
    if (!numbers || k % 2) continue;
    const near = pieces.map(([a]) => plane.px(a)).filter(([x, y]) => x > plane.w / 2 && y > plane.h / 2 && x < plane.w - 24 && y < plane.h - 60);
    if (!near.length) continue;
    const [x, y] = near.reduce((p, q) => (off(q) < off(p) ? q : p));
    plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle';
    plane.write((k * step).toFixed(digits).replace('-', '−'), x, y, colors.series[1]);
  }
}

const levels = new WeakMap(); // plane -> distance between the level lines on it
/** Distance between the level lines of the map on a plane; 1 if there is no map. */
export const levelStepOn = (plane) => levels.get(plane) ?? 1;

/** The map of f over the whole plane, or no map if there is no f. */
export function drawMap(plane, f, { tint: tinted, water }) {
  if (!f) { levels.delete(plane); return; }
  levels.set(plane, layer('map', plane, [fingerprint(f, plane.bounds), tinted, water ?? null], (below) => {
    const info = survey(below, f);
    if (tinted) tint(below, info, water);
    drawLevels(below, info);
    return info.step;
  }));
}

/** The surface of f over a square region; look: camera() of surface.js; info: { low, high, step, water }; key: what the look depends on. */
export function drawSurface(plane, f, region, look, info, key) {
  layer('surface', plane, [fingerprint(f, region), region, info, key], (below) => paintSurface(f, region, look, { ...info, rough: below.rough }, {
    face(points, t, light) { const color = t === null ? css(flooded()) : css(shade(t), 0.72 + 0.28 * light); below.line(points, { closed: true, fill: color, color, width: 1 }); },
    lines(pieces) { strokes(below, pieces, { color: colors.label, width: 1, alpha: 0.7 }); },
  }));
}

/** A round glass over the point `at` of the plane that magnifies m times; paint(glass) draws what is seen in it, on a plane of its own. */
export function drawGlass(plane, at, m, paint) {
  const { ctx, w, h, view } = plane, r = Math.max(48, Math.min(120, 0.27 * Math.min(w, h))), eye = plane.px(at), small = Math.max(4, r / m);
  const place = [eye[0] > w / 2 ? r + 14 : w - r - 14, eye[1] > h / 2 ? r + 54 : h - r - 60], [dx, dy] = [place[0] - eye[0], place[1] - eye[1]], far = Math.hypot(dx, dy) || 1, side = [-dy / far, dx / far];
  for (const k of [-1, 1]) plane.line([plane.at(eye[0] + k * small * side[0], eye[1] + k * small * side[1]), plane.at(place[0] + k * r * side[0], place[1] + k * r * side[1])], { color: colors.ink, width: 1.2, alpha: 0.6 });
  const glass = new Plane(document.createElement('canvas')), density = ctx.getTransform().a;
  Object.assign(glass.canvas, { width: Math.ceil(2 * r * density), height: Math.ceil(2 * r * density) });
  Object.assign(glass, { w: 2 * r, h: 2 * r, view: { x: at[0], y: at[1], scale: view.scale / m } });
  glass.begin(density);
  paint(glass);
  const ring = (c, radius) => { ctx.beginPath(); ctx.arc(c[0], c[1], radius, 0, 2 * Math.PI); };
  ctx.save(); ring(place, r); ctx.fillStyle = colors.paper; ctx.fill(); ctx.clip(); ctx.drawImage(glass.canvas, place[0] - r, place[1] - r, 2 * r, 2 * r); ctx.restore();
  ctx.strokeStyle = colors.ink; ctx.lineWidth = 2; ring(place, r); ctx.stroke(); ring(eye, small); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  plane.write(`×${show(m, 2)}`, place[0], place[1] + r - 14, colors.ink);
}
/** The land under a glass; its level lines are finer than those of the map. */
export function drawLandNear(glass, f, { tint: tinted }) { const info = survey(glass, f); if (tinted) tint(glass, info); drawLevels(glass, info, false); }
