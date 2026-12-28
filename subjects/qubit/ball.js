// The ball of states and what is drawn beside it. Space is projected as in engine/space.js, but a ball and arrows need no order of faces:
// far halves of the circles go first, the near ones last.
import { T } from '../../engine/i18n.js';
import { flat, toViewer } from '../../engine/space.js';
import { colors } from '../../engine/theme.js';
import { round, show } from '../../engine/values.js';
import { uniform, seedOf, hash } from '../chance/trials.js';
import { box, extra, needed, put } from '../bits/columns.js';
import { H, weight } from '../bits/law.js';
import { axisOf, blend, chance, chi, dot, eigen, gain, S, share, size, stateOf, written } from './states.js';

export const first = () => colors.series[2];
export const second = () => colors.series[3];
/** The plane seen from another origin: the same picture can stand in two places. */
export function shifted(plane, [dx, dy]) {
  const to = (z) => z && [z[0] + dx, z[1] + dy];
  return { line: (points, look) => plane.line(points.map(to), look), arrow: (a, b, look) => plane.arrow(to(a), to(b), look), dot: (z, ...rest) => plane.dot(to(z), ...rest), tag: (text, z, ...rest) => plane.tag(text, to(z), ...rest) };
}

const TURN = Array.from({ length: 73 }, (_, k) => [Math.cos((k * Math.PI) / 36), Math.sin((k * Math.PI) / 36)]);
const CIRCLES = [TURN.map(([a, b]) => [a, b, 0]), TURN.map(([a, b]) => [a, 0, b]), TURN.map(([a, b]) => [0, a, b])];
/** An ellipsoid with half-axes k along x, y, z and the centre c; a sphere if nothing is said. */
export function ball(plane, turn, { k = [1, 1, 1], c = [0, 0, 0], color = colors.axis, fill = null, alpha = 0.12, width = 1.2 } = {}) {
  const at = (u) => u.map((x, i) => k[i] * x + c[i]), eye = toViewer(turn), safe = k.map((x) => (Math.abs(x) < 1e-6 ? 1e-6 : x));
  const across = [[Math.cos(turn.yaw), Math.sin(turn.yaw), 0], [-Math.sin(turn.yaw) * Math.sin(turn.tilt), Math.cos(turn.yaw) * Math.sin(turn.tilt), Math.cos(turn.tilt)]]; // right and up on the screen, as directions in space
  const rim = TURN.map(([a, b]) => { const n = across[0].map((x, i) => k[i] * (a * x + b * across[1][i])), len = size(n) || 1; return flat(turn, at(n.map((x) => x / len))); });
  if (fill) plane.line(rim, { closed: true, fill, width: 0, alpha });
  plane.line(rim, { closed: true, color, width: width * 1.3 });
  for (const circle of CIRCLES) {
    const near = circle.map((u) => u.reduce((s, x, i) => s + (x / safe[i]) * eye[i], 0) >= 0), draw = (want, look) => plane.line(circle.map((u, i) => (near[i] === want || near[i - 1] === want || near[i + 1] === want ? flat(turn, at(u)) : null)), { color, width, ...look });
    draw(false, { alpha: 0.35, dash: [3, 5] }); draw(true, { alpha: 0.8 });
  }
}
const POLES = [['|0⟩', [0, 0, 1], -36, -12], ['|1⟩', [0, 0, -1], -36, 12], ['|+⟩', [1, 0, 0], 12, 0], ['|−⟩', [-1, 0, 0], -40, 0]];
/** crowded: something stands beside the ball and there is no room for the names of |+⟩ and |−⟩. */
export function globe(plane, turn, crowded = false) {
  ball(plane, turn, { fill: colors.label, alpha: 0.05 });
  for (const [name, at, dx, dy] of POLES) { plane.dot(flat(turn, at), 2.5, colors.label, null); if (!crowded || at[2]) plane.tag(name, flat(turn, at.map((x, k) => (k < 2 ? 1.08 : 1) * x)), dx, dy, colors.label); }
}
export function arrow(plane, turn, r, color, { name, width = 3.5 } = {}) {
  const tip = flat(turn, r);
  if (size(r) < 0.02) plane.dot(tip, 6, color); else plane.arrow([0, 0], tip, { color, width });
  if (name) plane.tag(name, tip, 9, -13, color);
}
export function axis(plane, turn, d, color = colors.ink) { plane.line([d.map((x) => -1.12 * x), d.map((x) => 1.12 * x)].map((p) => flat(turn, p)), { color, width: 1.8, dash: [7, 5] }); plane.dot(flat(turn, d.map((x) => 1.12 * x)), 4, color, null); }
/** The name of the state in the row, if the row names it: state(a) is a. */
const nameIn = (item) => /^[a-zA-Z]+\((?:.*,)?\s*([a-zA-Z]'?)\s*\)$/.exec(item?.text?.trim() ?? '')?.[1];

/** On a phone the picture is small, and numbers would lie on top of each other: they are written under the row as well. */
export const small = (plane) => 1 / plane.view.scale < 110;
export const LEFT = 1.27, WIDE = 1; // the place for columns beside the ball
const FLOOR = -0.86;

export const state = { // state(a): an arrow in the ball
  args: 1,
  make([r]) { const a = stateOf(r); return { a, handles: [{ arg: 0, parts: [0, 1, 2], at: a, value: (z) => { const n = Math.max(1, size(z)); return z.map((x) => round(x / n, 2)); } }] }; },
  describe: ({ a }) => [`ρ = ${written(a)}`, T`собственные значения: ${show(eigen(a), 4)}; S = ${show(S(a), 4)}`],
  draw(plane, { a }, { item, turn }) { arrow(plane, turn, a, item.color, { name: nameIn(item) }); },
};

const SHOTS = 100, ACROSS = 5, name = hash('measure');
const shot = (seed, k) => uniform(seed, name, k);
export const counted = (p, seed) => { let yes = 0; for (let k = 0; k < SHOTS; k++) yes += shot(seed, k) < p; return yes; };
export const measure = { // measure(a, d): a hundred qubits in the same state are asked, one after another, whether they point along d
  args: 2, color: first,
  make([a, d]) { return { a: stateOf(a), d: axisOf(d), p: chance(a, d) }; },
  describe: ({ p }, item, scene, options) => [T`вероятности: да ${show(p, 4)}, нет ${show(1 - p, 4)}`, T`из ста опытов «да»: ${counted(p, seedOf(options))}`],
  draw(plane, { a, d, p }, { turn, s, options }) {
    const foot = d.map((x) => x * dot(a, d)), seed = seedOf(options), high = 2 / (SHOTS / ACROSS), side = 0.4 / ACROSS, piles = [0, 0], r = Math.max(1.6, (0.38 * Math.min(side, high)) / plane.view.scale);
    axis(plane, turn, d); plane.line([a, foot].map((x) => flat(turn, x)), { color: first(), width: 1.8, dash: [4, 4] }); arrow(plane, turn, a, first());
    plane.dot(flat(turn, foot), 5, colors.ink); plane.tag(T`да`, flat(turn, d.map((x) => 1.12 * x)), 8, 4);
    [p, 1 - p].forEach((q, k) => {
      const x = LEFT + 0.55 * k, color = k ? extra() : needed();
      box(plane, x, x + 0.4, -1, -1 + 2 * q, { fill: color, alpha: 0.16, color, width: 1.5 });
      put(plane, k ? T`нет` : T`да`, [x + 0.2, -1 - 15 * plane.view.scale], Infinity, colors.label, 15); put(plane, show(q, 3), [x + 0.2, -1 + 2 * q + 13 * plane.view.scale], Infinity, colors.ink, 15);
    });
    for (let k = 0; k < Math.round(s * SHOTS); k++) { const no = +(shot(seed, k) >= p), n = piles[no]++; plane.dot([LEFT + 0.55 * no + side * ((n % ACROSS) + 0.5), -1 + high * (Math.floor(n / ACROSS) + 0.5)], r, no ? extra() : needed(), null); }
  },
};

export const mixture = { // mixture(p, a, b): a with the probability p, otherwise b. Beside the ball stand the eigenvalues as columns: their area is the entropy
  args: 3, color: needed,
  make([p, a, b]) { const r = blend(p, a, b); return { p, a: stateOf(a), b: stateOf(b), r, law: eigen(r) }; },
  describe: ({ r, law, p }) => [`ρ = ${written(r)}`, T`собственные значения: ${show(law, 4)}; S = ${show(S(r), 4)}`, T`монета, которая выбирала состояние: ${show(H(p), 4)} бит`],
  draw(plane, { p, a, b, r, law }, { turn }) {
    if (size(r) > 0.02) axis(plane, turn, axisOf(r), colors.label);
    plane.line([a, b].map((x) => flat(turn, x)), { color: colors.ink, width: 1.8 });
    arrow(plane, turn, a, first()); arrow(plane, turn, b, second()); arrow(plane, turn, r, needed(), { name: 'ρ' });
    const unit = 0.5, level = (h, color, text) => { plane.line([[LEFT, FLOOR + unit * h], [LEFT + WIDE, FLOOR + unit * h]], { color, width: 1.8, dash: [6, 4] }); put(plane, text, [LEFT + WIDE + 12 * plane.view.scale, FLOOR + unit * h], Infinity, color, 15); };
    let x = LEFT; for (const q of law) { if (q < 1e-9) continue; const top = FLOOR + unit * Math.min(3.6, weight(q)); box(plane, x, x + q * WIDE, FLOOR, top, { fill: needed(), alpha: 0.3, color: needed(), width: 2 }); if (!small(plane)) put(plane, show(q, 3), [x + (q * WIDE) / 2, top + 13 * plane.view.scale], Math.max(q, 0.3) / plane.view.scale + 14, colors.ink, 15); x += q * WIDE; }
    level(S(r), needed(), 'S'); if (Math.abs(H(p) - S(r)) > 0.03) level(H(p), extra(), 'H');
  },
};

export const holevo = { // holevo(p, a, b, d): bits put into the choice, the bound on what can be got out, what the measurement along d gets
  args: 4, color: needed,
  make([p, a, b, d]) { share(p); return { p, a: stateOf(a), b: stateOf(b), d: axisOf(d), bars: [H(p), chi(p, a, b), gain(p, a, b, d)] }; },
  describe: ({ bars: [put, most, got] }) => [T`вложено бит: ${show(put, 4)}, граница Холево: ${show(most, 4)}`, T`получено измерением: ${show(got, 4)}`],
  draw(plane, { a, b, d, bars }, { turn }) {
    const looks = [{ color: extra(), fill: extra(), alpha: 0.25 }, { color: needed(), dash: [5, 4] }, { color: needed(), fill: needed(), alpha: 0.4 }], names = [T`вложено`, T`граница`, T`получено`];
    axis(plane, turn, d); arrow(plane, turn, a, first(), { name: 'a' }); arrow(plane, turn, b, second(), { name: 'b' });
    bars.forEach((h, k) => {
      const x = LEFT + 0.35 * k, top = FLOOR + 1.7 * h; box(plane, x, x + 0.29, FLOOR, top, { width: 2, ...looks[k] });
      put(plane, names[k], [x + 0.145, FLOOR - 14 * plane.view.scale], 0.36 / plane.view.scale + 10, colors.label, 13); put(plane, show(h, 3), [x + 0.145, top + 12 * plane.view.scale], 0.36 / plane.view.scale + 12, colors.ink, 15);
    });
  },
};
