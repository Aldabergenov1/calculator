// A scene told in steps: stops with captions and smooth passages between them. No page here, only what is on the screen at a moment.
//
// steps: [{ say, time?, set?, show?, hide?, mark?, view?, s? }], at least two. The first one describes the picture at the start.
//   say    caption; in a lesson a pair ["по-русски", "in English"], site/markdown.mjs leaves the language of the reader
//   set    { row: new right side }: numbers flow to the new ones if the rest of the row is the same, otherwise the row changes halfway
//   show, hide   [rows] that appear or disappear; the ones shown later are absent from the start
//   mark   [rows] highlighted at this step only
//   view   { x, y, size, yaw, tilt }, any of them, the last two turn space; s: position of the motion of the subject, from 0 to 1
//   time   seconds to come here from the previous stop, 1.6 by default
// A row is called by its name or by its number from zero. A step tells only what changes, the rest stays as it was.
//
// A script owns only what its steps mention. Everything else belongs to the reader and survives the playback.
const TIME = 1.6, RETURN = 0.45, BACK = 2; // seconds; going back is twice as fast

export const ease = (u) => u * u * u * (u * (6 * u - 15) + 10); // starts and stops with zero speed and acceleration
const between = (a, b, u) => a + (b - a) * u;
/** Time to read a caption, in seconds, when everything is played in a row. */
const reading = (say) => Math.max(1.2, 0.05 * say.length);

// A name is skipped as a whole (e1 is not a number), a minus belongs to a number only after a bracket, a comma or "=".
const NUMBER = /[\p{L}_][\p{L}\p{N}_]*|((?:^|[(\[,;=])\s*)([-−]?)(\d+(?:\.\d+)?|\.\d+)|(\d+(?:\.\d+)?|\.\d+)/gu;
function split(text) {
  const numbers = [];
  const frame = text.replace(NUMBER, (all, before, minus, signed, bare) => {
    if (signed === undefined && bare === undefined) return all;
    numbers.push(signed === undefined ? +bare : minus ? -signed : +signed);
    return `${before ?? ''}\u0000`;
  });
  return { numbers, frame, bare: frame.replace(/\s/g, '') };
}

/** Text on the way from a to b. */
export function mixText(a, b, u) {
  if (u <= 0 || a === b) return a;
  if (u >= 1) return b;
  const from = split(a), to = split(b);
  if (from.bare !== to.bare) return u < 0.5 ? a : b;
  let k = 0;
  return to.frame.replace(/\u0000/g, () => { const x = between(from.numbers[k], to.numbers[k], u); k++; return String(+x.toFixed(3) + 0); });
}

const mixAll = (a, b, f, missing) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, f(a[k] ?? missing, b[k] ?? missing)]));
/** Moments are { rows: { number: text }, shown: { number: 0..1 }, mark: { number: 0..1 }, view, s }; view and s are null if the script does not touch them. */
function mix(a, b, u) {
  if (u <= 0) return a;
  if (u >= 1) return b;
  const number = (x, y) => between(x, y, u);
  return {
    rows: mixAll(a.rows, b.rows, (x, y) => mixText(x, y, u)), shown: mixAll(a.shown, b.shown, number), mark: mixAll(a.mark, b.mark, number, 0),
    view: b.view && { ...Object.fromEntries(Object.keys(b.view).map((k) => [k, number(a.view[k], b.view[k])])), size: a.view.size * (b.view.size / a.view.size) ** u },
    s: b.s === null ? null : number(a.s, b.s),
  };
}
const alike = (a, b) => JSON.stringify([a.rows, a.shown, a.view, a.s]) === JSON.stringify([b.rows, b.shown, b.view, b.s]);

const LOOK = ['x', 'y', 'size', 'yaw', 'tilt'];
const HEAD = /^\s*([\p{L}_][\p{L}\p{N}_]*)(?:\([^()]*\))?\s*=\s*/u;

/** Steps as they are written -> stops, each with the whole state. rows: texts; hide: numbers of the hidden rows; view, s: of the scene. */
function readStops(steps, { rows, hide, view, s }) {
  if (!Array.isArray(steps) || steps.length < 2) throw new Error('A script needs at least two steps');
  const names = rows.map((r) => HEAD.exec(r)?.[1]);
  const find = (key) => {
    const k = /^\d+$/.test(key) ? +key : names.indexOf(key);
    if (k < 0 || k >= rows.length) throw new Error(`The script calls an unknown row: ${key}`);
    return k;
  };
  const all = (field) => steps.flatMap((step) => step[field] || []).map(find);
  const now = { rows: {}, shown: {}, view: steps.some((step) => step.view) ? Object.fromEntries(LOOK.filter((k) => view[k] !== undefined).map((k) => [k, view[k]])) : null, s: steps.some((step) => step.s !== undefined) ? s : null };
  for (const step of steps) for (const key of Object.keys(step.set || {})) now.rows[find(key)] = rows[find(key)];
  for (const k of [...all('show'), ...all('hide')]) {
    const first = steps.find((step) => [...(step.show || []), ...(step.hide || [])].some((key) => find(key) === k));
    now.shown[k] = +(hide.includes(k) ? false : !(first.show || []).some((key) => find(key) === k));
  }
  const stops = [];
  for (const step of steps) {
    for (const [key, value] of Object.entries(step.set || {})) { const k = find(key), text = String(value); now.rows[k] = text.includes('=') ? text : (HEAD.exec(rows[k])?.[0] ?? '') + text; }
    for (const key of step.show || []) now.shown[find(key)] = 1;
    for (const key of step.hide || []) now.shown[find(key)] = 0;
    for (const key of LOOK) if (step.view?.[key] !== undefined && key in now.view) now.view[key] = +step.view[key];
    if (step.s !== undefined) now.s = Math.max(0, Math.min(1, +step.s));
    const stop = { rows: { ...now.rows }, shown: { ...now.shown }, mark: Object.fromEntries((step.mark || []).map((key) => [find(key), 1])), view: now.view && { ...now.view }, s: now.s };
    if (stop.view && !(Object.values(stop.view).every(Number.isFinite) && stop.view.size > 0)) throw new Error('A view of the script is wrong');
    const same = stops.length > 0 && alike(stops.at(-1), stop); // only the caption changes: nothing to wait for
    stops.push({ ...stop, say: String(step.say ?? ''), time: same ? 0 : Math.max(0.2, Math.min(20, +step.time || TIME)) });
  }
  return stops;
}

/**
 * Player of a script. The position t runs from 0 to stops - 1, whole numbers are stops.
 * next, back and play take the state that is on the screen, a moment like the ones the player gives. If the reader has changed
 * something the script owns, the picture first returns smoothly to the script and then goes on.
 */
export function createPlayer(steps, scene, at = 0) {
  const stops = readStops(steps, scene), end = stops.length - 1, place = (t) => Math.max(0, Math.min(end, +t || 0));
  const momentAt = (t) => { const k = Math.min(Math.floor(t), end - 1); return mix(stops[k], stops[k + 1], ease(t - k)); };
  let t = place(at), moment = momentAt(t), run = null; // run: { goal, onward, rest, from, returned }

  function start(goal, actual, { onward = false, rest = 0 } = {}) {
    if (goal === t && alike(actual, moment)) return;
    run = { goal, onward, rest, from: { ...actual, mark: moment.mark }, returned: alike(actual, moment) ? 1 : 0 };
  }

  return {
    end,
    get t() { return t; },
    get moment() { return moment; },
    get running() { return Boolean(run); },
    /** The step told now: on the way it is the one ahead. */
    get step() { return Math.ceil(t - 1e-9); },
    get say() { return stops[this.step].say; },

    next(actual) { start(Math.min(end, Math.floor(t + 1e-9) + 1), actual); },
    back(actual) { start(Math.max(0, Math.ceil(t - 1e-9) - 1), actual); },
    /** Everything to the end with pauses for reading; from the end it starts over. */
    play(actual) {
      const over = t >= end;
      if (over) this.seek(0);
      start(end, over ? moment : actual, { onward: true, rest: over ? reading(stops[0].say) : 0 });
    },
    stop() { run = null; },
    seek(to) { run = null; t = place(to); moment = momentAt(t); },

    /** dt seconds later; calm: without motion, stop after stop. Returns the new moment. */
    tick(dt, calm = false) {
      if (!run) return moment;
      if (run.returned < 1) {
        run.returned = calm ? 1 : Math.min(1, run.returned + dt / RETURN);
        if (run.returned < 1) return mix(run.from, moment, ease(run.returned));
      } else if (run.rest > 0) run.rest -= dt;
      else if (run.goal !== t) {
        const ahead = run.goal > t, k = ahead ? Math.floor(t + 1e-9) : Math.ceil(t - 1e-9) - 1, { time } = stops[k + 1];
        const by = calm || !time ? 1 : (dt / time) * (ahead ? 1 : BACK);
        t = ahead ? t + by : t - by;
        if (ahead ? t > k + 1 - 1e-6 : t < k + 1e-6) t = ahead ? k + 1 : k; // exactly on the stop: a sum of small steps misses it
        moment = momentAt(t);
        if (run.onward && Number.isInteger(t)) run.rest = reading(stops[t].say);
      }
      if (run.goal === t) run = null;
      return moment;
    },

    /** Steps that give the same script again. rename(number) gives the present number of a row, -1 if it is gone. */
    steps(rename = (k) => k) {
      const keep = (map, f = () => true) => Object.keys(map).filter((k) => f(map[k]) && rename(+k) >= 0).map((k) => rename(+k));
      return stops.map((stop) => ({
        say: stop.say, time: stop.time || undefined, set: Object.fromEntries(Object.entries(stop.rows).filter(([k]) => rename(+k) >= 0).map(([k, text]) => [rename(+k), text])),
        show: keep(stop.shown, Boolean), hide: keep(stop.shown, (x) => !x), mark: keep(stop.mark), view: stop.view || undefined, s: stop.s ?? undefined,
      }));
    },
  };
}
