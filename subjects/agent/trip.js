// Trips through the world: a way laid by the hand, an episode of a policy, and the sum of their rewards step by step and for every γ.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { show } from '../../engine/values.js';
import { brief, cellHandles, centered, orange } from './grid.js';
import { cellOf, isEnd, outcomes, placeIn, policyOf, share, total, travel, whole, worldOf } from './world.js';

/** Random numbers that are the same in every browser: mulberry32. */
export function dice(seed) { let t = seed * 7919 + 17; return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
const LONGEST = 200; // steps of an episode that never meets an end
const DASHES = [[], [9, 7], [2, 7]];

/** One episode of a policy; seed: which one. */
function live(P, z, seed) {
  const { world: w, p } = policyOf(P), u = dice(whole(seed, 1, 100000)), cells = [placeIn(w, z)], rewards = [];
  const pick = (list, chance) => { let x = u(); return list.find((it) => (x -= chance(it)) < 0) ?? list.at(-1); };
  let ended = isEnd(w, cells[0]);
  while (!ended && rewards.length < LONGEST) { const k = cells.at(-1), a = pick([0, 1, 2, 3].filter((b) => p[k][b]), (b) => p[k][b]), o = pick(outcomes(w, k, a), (x) => x.p); cells.push(o.to); rewards.push(o.r); ended = o.end; }
  return { w, cells, rewards, ended };
}

/** The line of a trip up to the moment s, and the agent at its end. */
function drawTrip(plane, { w, cells }, { s, nth }) {
  const went = s * (cells.length - 1), done = Math.floor(went + 1e-9), side = 1 / plane.view.scale, off = nth * 0.12, at = (k) => { const [x, y] = cellOf(w, cells[k]); return [x + off, y - 0.28 + off]; };
  const line = cells.slice(0, done + 1).map((_, k) => at(k)), part = went - done;
  if (part > 1e-9) { const [a, b] = [at(done), at(done + 1)]; line.push([a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]); }
  if (line.length > 1) plane.line(line, { color: orange(), width: 3.4, dash: DASHES[nth % 3] });
  cells.slice(1, done + 1).forEach((_, k) => plane.dot(at(k + 1), 3.2, orange(), null));
  plane.dot(at(0), 4.5, colors.paper, orange(), 2);
  plane.dot(line.at(-1), Math.max(6, Math.min(11, side * 0.16)), colors.ink);
}
const told = ({ rewards, ended, gamma }) => [`${T`шагов ${rewards.length}`}${ended ? '' : `, ${T`до конца не дошла`}`}`, T`итог ${show(total(rewards, gamma), 4)}`];

export const TRIP_SHAPES = {
  trip: { // through the given cells by the shortest ways between them
    args: [4, 8], fixed: true, color: orange,
    make([W, gamma, ...points]) { const w = worldOf(W); return { w, gamma: share(gamma), ...travel(W, points), handles: cellHandles(w, isEnd(w, placeIn(w, points.at(-1))) ? points.slice(0, -1) : points, 2) }; }, // a goal is moved by grid(W, g): here its handle would hide the reward
    describe: told, over: drawTrip,
  },
  walk: { // the episode number seed of a policy
    args: 4, fixed: true, color: orange,
    make([P, gamma, z, seed]) { return { gamma: share(gamma), ...live(P, z, seed), handles: cellHandles(policyOf(P).world, [z], 2) }; },
    describe: told, over: drawTrip,
  },
};
const tripsOf = (items) => ofType(items, 'trip', 'walk');

/** Room for x from a to b and y from c to d in a panel that has its own axes, with a strip for numbers above and below. */
export function fit(plane, a, b, c, d) {
  const scale = (b - a) / (plane.w - 24), below = c < 0 ? 46 : 28, high = Math.max(d - c, 1e-6) / Math.max(20, plane.h - 26 - below);
  plane.view = { x: (a + b) / 2, y: c + (plane.h / 2 - below) * high, scale, tall: scale / high };
}

export const sumPanel = {
  label: 'Итог', title: 'Награда каждого шага и сколько от неё остаётся после умножения на γ', when: (items) => tripsOf(items).length > 0,
  draw(plane, { items, s }) {
    const trips = tripsOf(items);
    if (!trips.length) return { empty: T`Напиши trip(W, 0.9, (1, 1), (6, 4)), и здесь сложатся награды по дороге.` };
    const long = Math.max(4, ...trips.map((t) => t.rewards.length)), all = trips.flatMap((t) => t.rewards), low = Math.min(0, ...all), high = Math.max(0, ...all, low === 0 ? 1 : 0), wide = 0.8 / trips.length;
    fit(plane, 0.3, long + 0.7, low, high);
    const read = long <= 14; // every bar has its number, and steps are numbered below; a long trip has a scale instead
    if (read) for (let k = 1; k <= long; k++) centered(plane, String(k), plane.px([k, 0])[0], plane.h - 11, colors.label, 13); else plane.axes({ grid: false });
    plane.line([[0, 0], [long + 1, 0]], { color: colors.axis, width: 1 });
    trips.forEach(({ rewards, gamma }, n) => rewards.forEach((r, k) => {
      const seen = s * rewards.length >= k + 1 - 1e-9, x = k + 1 + (n - (trips.length - 1) / 2) * wide, bar = (y) => [[x - wide * 0.44, 0], [x + wide * 0.44, 0], [x + wide * 0.44, y], [x - wide * 0.44, y]], left = r * gamma ** k;
      if (!r || !seen) return;
      plane.line(bar(r), { color: orange(), width: 1.4, closed: true, dash: DASHES[n % 3].length ? [5, 4] : [] });
      plane.line(bar(left), { width: 0, closed: true, fill: orange(), alpha: n ? 0.45 : 0.8 });
      if (read && wide / plane.view.scale > 30) { const [a, b] = plane.px([x, r]); centered(plane, brief(left), a, b + (r > 0 ? -11 : 11), orange(), 14); }
    }));
    const seen = trips.map(({ rewards, gamma }) => brief(total(rewards.slice(0, Math.floor(s * rewards.length + 1e-9)), gamma)));
    return { title: trips.length > 1 ? T`Итоги: ${seen.join(T` и `)}` : T`Итог ${seen[0]}: закрашено то, что осталось от наград` };
  },
};

export const patiencePanel = {
  label: 'По γ', title: 'Итог каждой дороги при любом γ от 0 до 1', when: (items) => tripsOf(items).length > 0,
  draw(plane, { items }) {
    const trips = tripsOf(items);
    if (!trips.length) return { empty: T`Напиши trip(W, 0.9, (1, 1), (6, 4)), и здесь появится её итог при каждом γ.` };
    const lines = trips.map((t) => Array.from({ length: 101 }, (_, k) => [k / 100, total(t.rewards, k / 100)])), all = lines.flat().map((z) => z[1]), low = Math.min(0, ...all), high = Math.max(1, ...all);
    fit(plane, -0.04, 1.04, low, high);
    plane.axes();
    lines.forEach((l, n) => plane.line(l, { color: orange(), width: 3, dash: DASHES[n % 3] }));
    const now = [...new Set(trips.map((t) => t.gamma))];
    for (const g of now) plane.line([[g, low - high], [g, 2 * high - low]], { color: colors.ink, width: 1.2, dash: [3, 5] });
    trips.forEach((t) => plane.dot([t.gamma, total(t.rewards, t.gamma)], 5.5, orange()));
    return { title: T`По горизонтали γ, по высоте итог дороги` };
  },
};
