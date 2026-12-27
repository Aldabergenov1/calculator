// u_t = … and u_tt = …: a profile u(x) that lives in time. On the main plane x goes to the right and u upwards; the panel "Strip" shows the plane (x, t).
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { blend, colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { between, body, only, rate, whole } from './base.js';
import { chain, characteristics, diffuse, sineSeries, vibrate } from './pde.js';

const length = (v) => { const L = number(v); if (!(L > 0)) throw new Error(T`Длина должна быть больше нуля`); return L; };
const longer = (v) => { const t = number(v); if (!(t > 0)) throw new Error(T`Время должно быть больше нуля`); return t; };

/** Blue is above zero, violet is below; v from -1 to 1. */
export const tint = (v) => blend(colors.paper, v < 0 ? colors.series[2] : colors.series[1], Math.min(1, Math.abs(v)) ** 0.8 * 0.92);
/** A picture made of n by m values: value(i, j), j grows upwards. It is made once, until the theme or the key changes. */
export function sheetOf(store, key, n, m, value) {
  const mark = `${colors.paper} ${key}`;
  if (store.mark !== mark) {
    const paints = Array.from({ length: 401 }, (_, k) => tint(k / 200 - 1)); // a hundred thousand cells take their colors from here
    const canvas = document.createElement('canvas'); canvas.width = n; canvas.height = m; const ctx = canvas.getContext('2d'), image = ctx.createImageData(n, m);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const c = paints[Math.round(200 * Math.max(-1, Math.min(1, value(i, j))) + 200)], k = 4 * ((m - 1 - j) * n + i); image.data[k] = c[0]; image.data[k + 1] = c[1]; image.data[k + 2] = c[2]; image.data[k + 3] = 255; }
    ctx.putImageData(image, 0, 0); Object.assign(store, { mark, canvas });
  }
  return store.canvas;
}
export function lay(plane, canvas, [x0, x1, y0, y1]) { const { ctx } = plane, [a, b] = plane.px([x0, y1]), [c, d] = plane.px([x1, y0]); ctx.save(); ctx.globalAlpha = plane.fade; ctx.drawImage(canvas, a, b, c - a, d - b); ctx.restore(); }

/** Arrows that show where the points of the profile go. scale: the speed that is drawn as half of the longest arrow. */
function speeds(plane, points, scale) {
  for (const [x, u, v] of points) { const [i, j] = plane.px([x, u]), k = (42 * v) / (Math.abs(v) + scale); if (Math.abs(k) > 2.5) plane.arrow([x, u], plane.at(i, j - k), { color: rate(), width: 2, alpha: 0.85 }); }
}
const walls = (plane, L, ends) => { if (ends === 'ring') return; const [, , a, b] = plane.bounds; for (const x of [0, L]) plane.line([[x, a], [x, b]], { color: colors.axis, width: 1.4, dash: [3, 6] }); };

const short = (end) => T`посчитано только до t = ${show(end, 3)}: дальше слишком много шагов`;
/** A figure that solves the equation on 0 < x < L with the given ends. */
const profile = (ends, struck = false) => only(struck ? 'waving' : ['flowing', 'waving'], { // struck: f is the first velocity of a straight string
  args: 3, bind: ['x'], color: body,
  make([f, L, time], { kind, F }) {
    const long = length(L), T0 = longer(time), wave = kind === 'waving', still = () => 0;
    const film = wave ? vibrate(F, struck ? still : f, struck ? f : still, long, T0, ends) : diffuse(F, f, long, T0, ends);
    const { us, end, value, total } = film, high = Math.max(1e-9, ...us.map((u) => u.reduce((a, v) => Math.max(a, Math.abs(v)), 0))), along = (list) => (t) => { const z = Math.max(0, Math.min(us.length - 1, t / film.dt)), k = Math.min(us.length - 2, Math.floor(z)); return list[k] + (z - k) * (list[k + 1] - list[k]); }, tops = wave ? [] : us.map((u) => u.reduce((a, v) => Math.max(a, v), -Infinity)), sums = wave ? [] : us.map((_, k) => total(k * film.dt)), early = Math.max(1e-9, ...film.rate(0.1 * end).map(Math.abs));
    const lines = wave ? [{ at: (t) => value(long / 4, t), color: body(), name: 'u(L/4)' }] : [{ at: along(sums), color: colors.ink, name: '∫u' }, { at: along(tops), color: body(), name: 'max u' }];
    return { film, high, early, wave, ends, runs: true, time: { T: end, lines }, strip: { store: {}, x: [0, long], t: end } };
  },
  describe({ film: { total, extra, burst, cut, end }, wave, ends }) {
    const out = []; if (burst) out.push(T`к моменту t = ${show(end, 3)} решение выросло больше миллиона, дальше не считаем`);
    else if (!wave) out.push(ends === 'fixed' ? T`площадь под профилем: сначала ${show(total(0), 4)}, в конце ${show(total(end), 4)}` : T`площадь под профилем не меняется, если ничего не добавлять: ${show(total(0), 4)}, в конце ${show(total(end), 4)}`);
    if (cut) out.push(short(end)); if (extra > 1e-4) out.push(T`сетка добавила вязкость ${show(extra, 2)}`);
    return out;
  },
  draw(plane, { film, early, ends }, { s }) {
    const { us, dx, L, end } = film, t = end * s, curve = (u) => { const line = Array.from(u, (v, i) => [i * dx, v]); if (ends === 'ring') line.push([L, u[0]]); return line; }, now = film.at(t), v = film.rate(t), n = now.length;
    walls(plane, L, ends); if (s > 0) plane.line(curve(us[0]), { color: body(), width: 1.4, alpha: 0.35 });
    const gap = Math.max(6, Math.round((34 * plane.view.scale) / dx)); if (s < 1) speeds(plane, Array.from({ length: Math.floor((n - 1) / gap) }, (_, k) => (k + 1) * gap).map((i) => [i * dx, now[i], v[i]]), early); else speeds(plane, Array.from({ length: Math.floor((n - 1) / gap) }, (_, k) => (k + 1) * gap).map((i) => [i * dx, now[i], v[i]]), early);
    plane.line(curve(now), { color: body(), width: 3 });
    if (ends === 'fixed') for (const p of [[0, now[0]], [L, now[n - 1]]]) plane.dot(p, 5, colors.ink);
  },
});

/** How much the sine number n is multiplied by in the time t. Only for equations with constant coefficients in u and u_xx. */
function fading({ kind, F }, L) {
  const wave = kind === 'waving', near = (a, b) => Math.abs(a - b) < 1e-7, c = F(1, 0, 0, 0, 0, 0), k = F(0, 0, 1, 0, 0, 0);
  if (!near(F(0, 0, 0, 0.7, 0.3, 0), 0) || !near(F(0.6, 0.8, -1.7, 0.9, 0.4, 0.5), 0.6 * c - 1.7 * k)) throw new Error(T`Синусы тают по отдельности, только если справа стоят u и u_xx с постоянными коэффициентами`);
  return (n, t) => { const l = c - k * ((n * Math.PI) / L) ** 2; if (!wave) return Math.exp(Math.min(600, l * t)); return l < 0 ? Math.cos(Math.sqrt(-l) * t) : Math.cosh(Math.min(600, Math.sqrt(l) * t)); };
}

export const RODS = {
  functions: {
    hat: { args: 3, f: (x, c, w) => Math.max(0, 1 - Math.abs(x - c) / w) }, // a triangle of the height 1
    box: { args: 3, f: (x, a, b) => (x > a && x < b ? 1 : 0) },
    coef: { args: 3, bind: ['x'], f: (f, L, n) => +sineSeries(f, length(L), whole(n, 200, 1)).at(-1).toFixed(9) },
  },
  shapes: {
    fixed: profile('fixed'), free: profile('free'), ring: profile('ring'), struck: profile('fixed', true),
    carry: only('flowing', { // every point of the profile goes along its own line, so the profile may even fold
      args: 4, bind: ['x'], color: body,
      make([f, a, b, time], { F }) { const from = number(a), to = number(b); if (!(to > from)) throw new Error(T`Длина должна быть больше нуля`); const way = characteristics(F, f, from, to, longer(time)), long = way.end; return { way, long, runs: true, strip: { x: [from, to], t: long, lines: way } }; },
      describe: ({ way }) => [way.fold === null ? T`линии не пересекаются` : T`первая складка при t = ${show(way.fold, 4)}`, ...(way.cut ? [short(way.end)] : [])],
      draw(plane, { way, long }, { s }) {
        const now = way.at(long * s), first = way.frames[0]; if (s > 0) plane.line(first, { color: body(), width: 1.4, alpha: 0.35 });
        for (let i = 20; i < now.length - 1; i += 40) { if (s > 0) plane.line(way.frames.slice(0, Math.ceil(s * (way.frames.length - 1)) + 1).map((z) => z[i]), { color: rate(), width: 1.4, alpha: 0.7 }); plane.dot(now[i], 4, rate()); }
        plane.line(now, { color: body(), width: 3 });
      },
    }),
    sines: { // the sum of the first N sines; with a time each of them goes its own way
      args: [3, 4], bind: ['x'], field: true, color: body,
      make([f, L, N, time], system) {
        const long = length(L), n = whole(N, 60, 1), all = sineSeries(f, long, n), T0 = time === undefined ? 0 : longer(time), pace = T0 ? fading(system?.F ? system : { kind: '', F: () => NaN }, long) : () => 1;
        const now = (t) => all.map((b, k) => b * pace(k + 1, t)), sum = (x, t) => now(t).reduce((s, b, k) => s + b * Math.sin(((k + 1) * Math.PI * x) / long), 0);
        return { f, L: long, all, now, sum, T0, runs: T0 > 0 };
      },
      describe: ({ all }) => T`коэффициенты: ${all.slice(0, 4).map((b) => show(+b.toFixed(6), 3)).join(', ')}${all.length > 4 ? ', …' : ''}`,
      draw(plane, { f, L, now, T0 }, { s }) {
        const xs = between(0, L, 300), list = now(T0 * s), big = Math.max(...list.map(Math.abs)), wave = (k) => xs.map((x) => [x, list[k] * Math.sin(((k + 1) * Math.PI * x) / L)]);
        walls(plane, L, 'fixed'); plane.line(xs.map((x) => [x, f(x)]), { color: colors.ink, width: 1.5, dash: [5, 5], alpha: 0.7 });
        list.forEach((b, k) => { if (k < 12 && Math.abs(b) > 0.02 * big) plane.line(wave(k), { color: colors.series[2 + (k % 5)], width: 1.4, alpha: 0.6 }); });
        plane.line(xs.map((x) => [x, list.reduce((s, b, k) => s + b * Math.sin(((k + 1) * Math.PI * x) / L), 0)]), { color: body(), width: 3 });
      },
    },
    beads: grid(true), implicit: grid(false),
  },
};

/** A rod made of n beads and steps of the length h, which the reader chooses. */
function grid(explicit) {
  return only('flowing', {
    args: 5, bind: ['x'], color: body,
    make([f, L, n, h, time], { F }) {
      const long = length(L), count = whole(n, 80, 1), row = chain(F, f, long, count, longer(h), longer(time), explicit), at = (t) => row.us[Math.min(row.us.length - 1, Math.round(t / row.h))], half = (count + 1) >> 1;
      return { row, L: long, n: count, at, explicit, runs: true, time: { T: row.end, lines: [{ at: (t) => Math.max(-1e3, Math.min(1e3, at(t)[half])), color: body(), name: 'u', width: 2 }] } };
    },
    describe: ({ row, explicit }) => [explicit ? (row.number > 0.5 + 1e-9 ? T`kh/Δx² = ${show(row.number, 3)}, больше 1/2: ошибка растёт` : T`kh/Δx² = ${show(row.number, 3)}, не больше 1/2: счёт устойчив`) : T`kh/Δx² = ${show(row.number, 3)}, неявный шаг устойчив при любом`, ...(row.cut ? [short(row.end)] : [])],
    draw(plane, { row, L, at }, { s }) {
      const u = at(row.end * s), points = Array.from(u, (v, i) => [i * row.dx, v]), next = row.us[Math.min(row.us.length - 1, Math.round(s * (row.us.length - 1)) + 1)];
      walls(plane, L, 'fixed'); for (const [x, v] of points) plane.line([[x, 0], [x, v]], { color: colors.axis, width: 1.2 });
      plane.line(points, { color: body(), width: 1.8, alpha: 0.6 });
      points.forEach((p, i) => { const edge = i === 0 || i === points.length - 1; if (!edge && Math.abs(next[i] - p[1]) > 1e-3) plane.line([p, [p[0], next[i]]], { color: rate(), width: 3 }); plane.dot(p, edge ? 5 : 6.5, edge ? colors.ink : body()); });
    },
  });
}

const system = (kind, names) => ({
  vars: names,
  build(rates) {
    const [f] = Object.values(rates), F = kind === 'waving' ? (u, p, q, x, t, v = 0) => f(u, p, q, v, x, t) : (u, p, q, x, t) => f(u, p, q, 0, x, 0, t);
    return { kind, F, plate: kind === 'flowing' ? (u, p, q, r, x, y, t) => f(u, p, q, r, x, y, t) : null, figures: {}, draw: (plane, now) => { plane.axes({ grid: !ofType(now.items, 'plate').length }); plane.tag(ofType(now.items, 'plate').length ? 'y' : 'u', plane.at(plane.px([0, 0])[0], 16), 8, 4); plane.tag('x', plane.at(plane.w - 22, plane.px([0, 0])[1]), 0, -12); } };
  },
});
export const flowing = system('flowing', ['u', 'u_x', 'u_xx', 'u_yy', 'x', 'y', 't']);
export const waving = system('waving', ['u', 'u_x', 'u_xx', 'u_t', 'x', 't']);

const strips = (items) => items.map((it) => it.shape).filter((shape) => shape?.strip);
export const stripPanel = {
  label: 'Полоса x, t', title: 'Вся история сразу: вправо x, вверх время', when: (items) => strips(items).length > 0,
  draw(plane, { items, s, main }) {
    const [shape] = strips(items); if (!shape) return { empty: T`Напиши уравнение u_t = u_xx и строку fixed(sin(x), π, 2), и здесь появится вся история сразу.` };
    const { x: [a, b], t: long, store, lines } = shape.strip, [x0, x1] = [main.bounds[0], main.bounds[1]], scale = (x1 - x0) / plane.w, low = -0.06 * long, high = 1.06 * long;
    plane.view = { x: (x0 + x1) / 2, y: (low + high) / 2, scale, tall: (plane.h * scale) / (high - low) };
    if (lines) { plane.axes(); for (let i = 0; i < lines.frames[0].length; i += 10) plane.line(lines.frames.map((z, k) => [z[i][0], k * lines.h]), { color: i % 40 === 20 ? rate() : body(), width: i % 40 === 20 ? 2 : 1.2, alpha: 0.8 }); if (lines.fold !== null) plane.line([[x0, lines.fold], [x1, lines.fold]], { color: colors.ink, width: 1.4, dash: [3, 5] }); }
    else { const { us } = shape.film, n = us[0].length + (shape.ends === 'ring' ? 1 : 0); lay(plane, sheetOf(store, '', n, us.length, (i, j) => us[j][i % us[0].length] / shape.high), [a, b, 0, long]); plane.axes({ grid: false }); }
    plane.line([[x0, long * s], [x1, long * s]], { color: colors.ink, width: 1.8 });
    return { title: lines ? T`Линии, по которым едут точки профиля; t = ${show(long * s, 3)}` : T`Синее: u больше нуля, фиолетовое: меньше; t = ${show(long * s, 3)}` };
  },
};
export const sinesPanel = {
  label: 'Синусы', title: 'Сколько каждого синуса в профиле', when: (items) => ofType(items, 'sines').length > 0,
  draw(plane, { items, s }) {
    const [shape] = ofType(items, 'sines'); if (!shape) return { empty: T`Напиши sines(f, π, 8), и здесь появятся коэффициенты.` };
    const { all, now, T0 } = shape, list = now(T0 * s), n = all.length, high = 1.15 * Math.max(...all.map(Math.abs), 1e-9), low = Math.min(0, ...all, ...list) < -1e-9 ? -high : -0.12 * high, scale = (n + 1.2) / plane.w, wide = Math.min(0.36, 14 * scale);
    plane.view = { x: (n + 1) / 2, y: (low + high) / 2, scale, tall: (plane.h * scale) / (high - low) }; plane.axes();
    all.forEach((b, k) => { const box = (v) => [[k + 1 - wide, 0], [k + 1 - wide, v], [k + 1 + wide, v], [k + 1 + wide, 0]]; if (Math.abs(b) < 1e-9) return; plane.line(box(b), { color: colors.axis, width: 1.4 }); plane.line(box(list[k]), { width: 0, fill: colors.series[2 + (k % 5)], closed: true, alpha: 0.85 }); });
    return { title: T0 ? T`Вправо номер синуса, вверх его высота при t = ${show(T0 * s, 3)}` : T`Вправо номер синуса, вверх его высота` };
  },
};
