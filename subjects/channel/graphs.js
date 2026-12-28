// Codes with sparse checks on a channel that loses bits: a lost bit is found from a check where everything else is known.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { show } from '../../engine/values.js';
import { seedOf } from '../chance/trials.js';
import { box, extra, needed, put } from '../bits/columns.js';
import { GROUPS, decode, encode, guilty, syndrome } from './codes.js';
import { memo, randoms } from './noise.js';
import { CAT, N, noiseOf, pane } from './picture.js';

/** n bits, each in 3 checks, 6 bits in every check: [[bits of a check], …]. No bit is twice in a check. */
export const sparse = memo((n, seed) => {
  const u = randoms(seed, `sparse ${n}`, 3 * n), sockets = Array.from({ length: 3 * n }, (_, k) => k % n), size = 6;
  for (let k = sockets.length - 1; k > 0; k--) { const j = Math.floor(u[k] * (k + 1)); [sockets[k], sockets[j]] = [sockets[j], sockets[k]]; }
  for (let pass = 0; pass < 20; pass++) { let clash = false; for (let k = 0; k < sockets.length; k++) { const from = k - (k % size); if (sockets.slice(from, k).includes(sockets[k])) { clash = true; const j = (k * 7919 + pass * 104729 + 13) % sockets.length; [sockets[k], sockets[j]] = [sockets[j], sockets[k]]; } } if (!clash) break; }
  return Array.from({ length: n / 2 }, (_, c) => sockets.slice(c * size, (c + 1) * size));
});
/** Rounds of finding lost bits: lost[k] says whether the bit k is lost. Returns the lost ones before every round, the last list does not change any more; how: bit -> check that has found it. */
export function peel(checks, lost) {
  let now = Uint8Array.from(lost); const rounds = [now], how = new Map();
  for (;;) {
    const next = Uint8Array.from(now); let found = 0;
    checks.forEach((c, j) => { let gaps = 0, last = -1; for (const b of c) if (now[b]) { gaps++; last = b; } if (gaps === 1 && next[last]) { next[last] = 0; how.set(last, j); found++; } });
    if (!found) return { rounds, how };
    rounds.push(now = next);
  }
}
const lostOf = (n, e, seed) => { const u = randoms(seed, `lost ${n}`, n); return Uint8Array.from({ length: n }, (_, k) => +(u[k] < e)); };

const SMALL = 16;
const small = memo((e, seed) => { const checks = sparse(SMALL, 1); return { checks, ...peel(checks, lostOf(SMALL, e, seed)) }; });
export const checks = { // checks(e): sixteen bits above, eight checks below, a share e of the bits is lost; every round finds the bits that are alone in some check
  args: 1, color: needed, make: ([e]) => ({ e: noiseOf(e) }),
  describe: ({ e }, item, scene, options) => { const { rounds } = small(e, seedOf(options)), count = (r) => r.reduce((a, b) => a + b, 0); return T`потеряно бит: ${count(rounds[0])}, кругов: ${rounds.length - 1}, осталось: ${count(rounds.at(-1))}`; },
  draw(plane, { e }, { options, s }) {
    const { checks: list, rounds, how } = small(e, seedOf(options)), k = Math.min(rounds.length - 1, Math.floor(s * rounds.length)), now = rounds[k], before = rounds[Math.max(0, k - 1)], bit = (b) => [(b + 0.5) / SMALL, 1], check = (c) => [(c + 0.5) / list.length, 0.2], r = Math.min(13, 0.34 / SMALL / plane.view.scale), size = 9 * plane.view.scale, sizeY = 9 * plane.scaleY;
    list.forEach((c, j) => c.forEach((b) => { const fresh = k > 0 && before[b] && !now[b] && how.get(b) === j; plane.line([bit(b), check(j)], { color: fresh ? needed() : now[b] ? extra() : colors.grid, width: fresh ? 3.5 : now[b] ? 1.5 : 1, alpha: now[b] ? 0.7 : 1 }); }));
    list.forEach((c, j) => { const [x, y] = check(j), gaps = c.filter((b) => now[b]).length; box(plane, x - size, x + size, y - sizeY, y + sizeY, { fill: gaps === 1 ? needed() : gaps ? extra() : colors.paper, color: colors.ink, width: 1.5 }); put(plane, String(gaps), [x, y - 22 * plane.scaleY], Infinity, colors.label, 14); });
    rounds[0].forEach((was, b) => plane.dot(bit(b), r, now[b] ? colors.paper : was ? needed() : colors.ink, now[b] ? extra() : colors.ink, now[b] ? 3 : 1.5));
  },
};

const mended = memo((e, seed) => peel(sparse(N * N, 1), lostOf(N * N, e, seed)), 6);
export const mend = { // mend(e): a share e of the dots is lost, but the sums of 2048 groups of six dots are known
  args: 1, color: needed, make: ([e]) => ({ e: noiseOf(e) }),
  describe: ({ e }, item, scene, options) => { const { rounds } = mended(e, seedOf(options)), left = rounds.at(-1).reduce((a, b) => a + b, 0); return [T`кругов: ${rounds.length - 1}`, T`осталось неизвестных точек: ${show((100 * left) / (N * N), 3)} %`]; },
  draw(plane, { e }, { options, s }) { const { rounds } = mended(e, seedOf(options)), k = Math.min(rounds.length - 1, Math.floor(s * rounds.length)); pane(plane, CAT, 0, 1, rounds[0]); pane(plane, CAT, 1.12, 1, rounds[k]); for (const [x, text] of [[0, T`принято`], [1.12, T`после круга ${k}`]]) put(plane, text, [x + 0.5, -14 * plane.view.scale], 1 / plane.view.scale + 40, colors.label, 15); },
};

export const stairs = { // stairs(e): the share of lost bits from round to round in a very long code; if the curve touches the diagonal, the search stops there
  args: 1, color: needed, make: ([e]) => ({ e: noiseOf(e) }),
  describe: ({ e }) => { let x = e, n = 0; while (x > 1e-6 && n < 5000) { const y = e * (1 - (1 - x) ** 5) ** 2; if (x - y < 1e-9) break; x = y; n++; } return x > 1e-6 ? T`поиск застревает, когда неизвестна доля ${show(x, 3)}` : T`все биты находятся, кругов: ${n}`; },
  draw(plane, { e }, { s }) {
    const f = (x) => e * (1 - (1 - x) ** 5) ** 2, line = [[e, e]]; let x = e;
    plane.line([[0, 0], [1, 1]], { color: colors.axis, width: 1.5 }); plane.line(Array.from({ length: 201 }, (_, k) => [k / 200, f(k / 200)]), { color: needed(), width: 3 });
    for (let k = 0; k < 60; k++) { const y = f(x); line.push([x, y], [y, y]); if (x - y < 1e-4) break; x = y; }
    plane.line(line.slice(0, 1 + Math.round((line.length - 1) * s)), { color: extra(), width: 2 });
  },
};

const CENTERS = [[-0.42, 0.26], [0.42, 0.26], [0, -0.42]], SPOTS = [[0, 0.52], [0.36, -0.12], [0, 0.02], [-0.36, -0.12], [-0.72, 0.5], [0.72, 0.5], [0, -0.8]], ROUND = 0.72; // circles are the groups of codes.js in the order of its places
const PLACE = [0, 1, 2, 3, 4, 5, 6].map((k) => { const mine = GROUPS.map((g) => g.includes(k)); return SPOTS[mine[0] && mine[1] && mine[2] ? 2 : mine[0] && mine[1] ? 0 : mine[1] && mine[2] ? 1 : mine[0] && mine[2] ? 3 : mine[0] ? 4 : mine[1] ? 5 : 6]; });
export const circles = { // circles(d, e): four bits of a message and three checks in three circles, the place e (0 is none) has been flipped; more places may follow
  args: [2, 4], color: needed,
  make([d, ...places]) {
    if (!Array.isArray(d) || d.length !== 4 || d.some((x) => x !== 0 && x !== 1)) throw new Error(T`Нужны четыре бита: (1, 0, 1, 1)`);
    if (places.some((e) => !Number.isInteger(e) || e < 0 || e > 7)) throw new Error(T`Место бита — целое число от 0 до 7, ноль — без ошибки`);
    const sent = encode(d), got = [...sent]; for (const e of places) if (e) got[e - 1] ^= 1;
    return { sent, got, bad: syndrome(got), blame: guilty(got), out: decode(got) };
  },
  describe: ({ sent, got, blame, out }) => [T`послано ${sent.join('')}, принято ${got.join('')}`, blame < 0 ? T`все проверки сошлись` : T`виноват бит ${blame + 1}, исправлено: ${out.join('')}`, ...(out.join() === sent.join() ? [] : [T`исправлено неверно`])],
  draw(plane, { sent, got, bad, blame }) {
    const ring = ([x, y]) => Array.from({ length: 73 }, (_, k) => [x + ROUND * Math.cos((k * Math.PI) / 36), y + ROUND * Math.sin((k * Math.PI) / 36)]), order = [0, 1, 2];
    order.forEach((j) => { plane.line(ring(CENTERS[j]), { fill: bad[j] ? extra() : needed(), alpha: bad[j] ? 0.22 : 0.12, width: 0 }); plane.line(ring(CENTERS[j]), { color: bad[j] ? extra() : needed(), width: 3 }); });
    const r = Math.min(19, 0.165 / plane.view.scale); // on a phone the circles are small, and the places in the middle must not touch
    PLACE.forEach((z, k) => { const wrong = sent[k] !== got[k]; plane.dot(z, r, k === blame ? colors.ink : colors.paper, wrong ? extra() : colors.axis, wrong ? 4 : 1.5); put(plane, String(got[k]), z, Infinity, k === blame ? colors.paper : colors.ink, 1.1 * r); put(plane, String(k + 1), [z[0] + 1.32 * r * plane.view.scale, z[1] - 0.9 * r * plane.scaleY], Infinity, colors.label, 13); });
  },
};
