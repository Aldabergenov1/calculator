// The calculator without a subject: it keeps the open scene and connects its parts. Data flows one way: rows -> scene -> drawing.
//   scene.js     what the rows mean                 rows.js      the list of rows on the page
//   plane.js     how to draw on a canvas            gestures.js  mouse and fingers on the plane
//   script.js    a scene told in steps              story.js     its bar under the plane
//   link.js      a scene as text                    history.js   undo
// What to compute and draw is told by a subject, see start().
import { buildScene, grips, moved } from './scene.js';
import { changedRows, createChecker } from './answers.js';
import { Plane } from './plane.js';
import { blame, explain } from './faults.js';
import { PATIENCE, within } from './patience.js';
import { createHistory } from './history.js';
import { createPlayer } from './script.js';
import { createStoryBar } from './story.js';
import { createRows } from './rows.js';
import { clampSize, createGestures, turnable } from './gestures.js';
import { decode, encode } from './link.js';
import { flat } from './space.js';
import { exact, isNumber, show } from './values.js';
import { T, getLang, setLang, tr, translatePage } from './i18n.js';
import { applyTheme, colors, systemTheme } from './theme.js';
import { $, el, radio } from './dom.js';

const page = document.documentElement;
const MOTION = 2500; // ms, the length of a motion along s
const PLAIN = { min: -5, max: 5, step: 0 }; // slider of a new row

/**
 * Starts the calculator. subjects: the modes of the switch in the header, each one a language with its own way of drawing.
 *   id, label, title         name of the mode in links and in the browser storage; what the button says
 *   layout                   where the second plane is: 'beside', 'under' (the same x as above) or 'equal' (beside, of the same size)
 *   language                 { functions, constants, shapes, equations } for buildScene, see scene.js. A shape may also tell how it looks:
 *                              color()                       own color, if the color has a meaning; without it rows take the colors of the theme in turn
 *                              describe(shape, item, scene)  a line under the row or a list of lines
 *   guide                    { rows: [[[formulas], meaning]], note }: "What you can write"
 *   examples                 [{ title, hint, …scene }], the first one is shown to a newcomer
 *   keys                     [[label, text to insert, title]], buttons under the rows; instead of the text there may be
 *                            (texts of the rows) => texts of new rows: they go to the end, or replace a scene where nothing is written
 *   sample                   a formula to begin with, shown in gray in an empty row
 *   reservedColors           how many first colors of the theme never go to rows; a number or a function of the options
 *   solid?(options)          is the main plane showing space now (space.js)? Then dragging turns it, and points have three coordinates
 *   turn?                    { yaw, tilt } of a scene that does not say it itself
 *   options                  [{ key, label, title, value, choices?: [[value, label]], when?(items) }], switches over the plane; without choices
 *                            it is on/off, with next: true each press adds one to the value and plays the motion again; `when` hides a switch that has nothing to do in this scene
 *   draw(plane, now)         paints the main plane, its axes too: plane.axes()
 *   panels                   { name: { label, title, turns?, when?(items), draw(plane, now) } }, tabs of the second plane; {} if one plane is enough.
 *                            `when` hides a tab that has nothing to show, unless it is open. turns: a body rotated by dragging, see now.turn
 *   draws?(item, options)    false for a row that is never seen on the plane: it takes no color and has no switch
 *   colorOf?(item), describe?(item, scene, options)   the same as in a shape, for rows that are not shapes; undefined means the usual way
 *   readout?(z, now)         text in the corner for the point under the mouse
 *   hasten?(on)              a hand moves a heavy scene: until hasten(false) answers may be rougher and faster. The scene is computed anew after that
 * now: { scene, items, options, s, running, turn, view, main, panel }
 *   items: visible items without errors, each with a color; s: from 0 to 1, position of the slider under the plane;
 *   main: the main plane, already drawn, for a panel that shares its scale; panel: name of the open tab, null if there is no second plane.
 *   In a scene with steps an item also has fade, from 0 to 1 while its row appears or disappears, and mark, from 0 to 1 while it is
 *   highlighted; both are optional to draw: set plane.fade = it.fade before the figure. Without steps they are 1 and 0.
 * draw returns { runs, title, empty }: runs is the name of the motion along s (no name, no slider), title and empty are texts
 * of a panel, empty is shown instead of a picture.
 * Labels and titles are given in Russian, they are keys of the dictionary.
 *
 * home: id of the mode for scenes that do not name one, by default the first; a page of lessons has its own.
 */
export function start(subjects, home = subjects[0].id) {
  const plotter = subjects.find((s) => s.language.graph?.of.length === 1), solver = subjects.find((s) => s.language.equations);
  const modes = new Map(subjects.map((subject) => [subject.id, {
    ...subject, panels: subject.panels || {}, options: subject.options || [], turn: { yaw: -0.5, tilt: 0.35, ...subject.turn },
    language: { ...subject.language, foreign: (name) => { const other = subjects.find((s) => s !== subject && (name in (s.language.functions || {}) || name in (s.language.shapes || {}))); return other && tr(other.label); }, get plotter() { return plotter && tr(plotter.label); }, get solver() { return solver && tr(solver.label); } },
  }]));
  let mode = modes.get(home); // the subject of the open scene
  const lessons = createChecker(mode.language); // for typed answers; a task on the plane is checked in the mode of its scene

  let nextId = 1;
  const makeRow = (text = '', { min, max, step } = PLAIN) => ({ id: nextId++, text, min, max, step }); // step 0: chosen automatically
  const state = { rows: [], off: new Set(), view: { x: 0, y: 0, size: 4, tall: 1 }, options: {}, panel: null, s: 1, hint: '' };
  const turn = { ...mode.turn };
  let first = null;    // the view the scene was opened with
  let scene = null, handles = [];
  let motion = '';     // name of the motion along s, empty if nothing moves
  let playing = 0;     // the frame asked by a motion or a script, 0 if everything stands
  let script = null;   // { player, ids }: a scene told in steps; ids are the rows it was written for, in their first order
  let asleep = false;  // folded on a phone: nothing is drawn or animated
  let lesson = false;  // a scene of a lesson: it does not overwrite the reader's own one
  let exporting = 0;   // density of the picture being saved, 0 on the screen
  let loads = 0;
  const plane = new Plane($('over')), side = new Plane($('side'));
  const solid = () => Boolean(mode.solid?.(state.options));

  // ---------- scene ----------

  const ruleOf = (it) => mode.language.shapes?.[it.shape?.type];
  const ownColor = (it) => mode.colorOf?.(it) ?? ruleOf(it)?.color?.();
  const drawable = (it) => it.series !== undefined;

  /** quiet: the script moves the rows, not the reader, so there is nothing to undo or save. */
  function recompute(quiet = false) {
    stale = false;
    const from = performance.now(), quick = Boolean(mode.hasten) && hasty && toil > LONG;
    mode.hasten?.(quick);
    scene = buildScene(state.rows, mode.language, quick === drawnQuick ? scene : null); // rough values are not kept for the exact scene
    drawnQuick = quick;
    faults.clear();
    const nth = {};
    handles = grips(scene, solid() ? 3 : 2).map((g) => { nth[g.id] = (nth[g.id] ?? -1) + 1; return { ...g, key: `${g.id}/${nth[g.id]}` }; });
    let k = 0;
    for (const it of scene.items) if (!it.error && it.kind !== 'empty' && (it.kind === 'func' || !isNumber(it.value)) && (mode.draws?.(it, state.options) ?? true)) it.series = ownColor(it) ? k : k++;
    updateRows();
    const spent = performance.now() - from;
    heavy = spent > 60;
    if (!quick) toil = spent;
    requestDraw();
    if (quiet) return;
    save();
    noteChange();
  }
  const itemOf = (id) => scene.items.find((it) => it.id === id);
  function colorOf(it) {
    const { reservedColors: kept = 0 } = mode, from = typeof kept === 'function' ? kept(state.options) : kept;
    return ownColor(it) ?? colors.series[from + (it.series % (colors.series.length - from))];
  }
  function now() {
    const items = scene.items.filter((it) => drawable(it) && !state.off.has(it.id) && !faults.has(it.id));
    for (const it of items) { it.color = colorOf(it); it.fade = shownNow(it.id) ?? 1; it.mark = markNow(it.id); }
    return { scene, items, options: state.options, s: state.s, running: Boolean(playing), turn, view: state.view, panel: page.classList.contains('no-panel') ? null : state.panel };
  }

  // ---------- drawing ----------

  const faults = new Map(); // id of a row -> why it could not be drawn; such a row is left out until the scene is computed anew
  let queued = false, stale = false; // stale: the rows have changed, and the scene waits for the next frame
  function requestDraw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { try { if (stale) recompute(); } finally { queued = false; } draw(); });
  }
  /** For a hand that moves: a mouse tells of itself several times in a frame, and one scene for a frame is enough. */
  let heavy = false, typing = 0; // heavy: the rows take so long to compute that the scene waits for a pause between the keys
  function recomputeTyped() {
    clearTimeout(typing);
    if (!heavy) { recompute(); return; }
    stale = true;
    typing = setTimeout(requestDraw, 220);
  }
  function recomputeSoon() { stale = true; hurry(); requestDraw(); }

  const LONG = 12; // ms; a picture that takes longer is drawn roughly until the hand stops
  let hasty = false, rest = 0, cost = 0, drawnRough = false;
  let toil = 0, drawnQuick = false; // time of the last full computing of the rows; have they been computed roughly since then
  function hurry() {
    hasty = true;
    clearTimeout(rest);
    rest = setTimeout(() => { hasty = false; if (drawnQuick) stale = true; if (drawnRough || drawnQuick) requestDraw(); }, 140);
  }
  function fit(target) {
    const { canvas } = target, box = canvas.getBoundingClientRect(), density = exporting || Math.min(2, window.devicePixelRatio || 1); // beyond 2 the eye sees no gain
    const w = Math.max(1, Math.round(box.width * density)), h = Math.max(1, Math.round(box.height * density));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    target.w = box.width; target.h = box.height;
    target.begin(density);
  }

  function draw() {
    if (asleep || !$('plane').clientWidth || $('plane').clientHeight < 20) return;
    const from = performance.now();
    plane.rough = side.rough = drawnRough = hasty && !exporting && cost > LONG;
    fit(plane);
    plane.view = { x: state.view.x, y: state.view.y, scale: (2 * state.view.size) / Math.min(plane.w, plane.h), tall: state.view.tall };
    const moment = { ...now(), main: plane };
    const twoPlanes = state.panel && $('side').parentElement.clientWidth, both = (now) => within(PATIENCE, () => { const main = mode.draw(plane, now); if (!twoPlanes) return [main]; fit(side); return [main, mode.panels[state.panel].draw(side, now)]; });
    let drawn;
    try { drawn = both(moment); } catch (e) { fail(e, moment, both); return; }
    motion = drawn[0]?.runs || '';
    if (!script?.player.running) drawHandles();
    if (twoPlanes) {
      const { runs, title = '', empty = '' } = drawn[1] || {};
      motion ||= runs || '';
      $('side-title').textContent = title;
      $('side').setAttribute('aria-label', title || tr(mode.panels[state.panel].title || mode.panels[state.panel].label));
      $('side-empty').textContent = empty;
      $('save-side').hidden = Boolean(empty);
    }
    $('controls').hidden = Boolean(script) || !motion;
    labelPlay();
    if (!drawnRough) cost = performance.now() - from;
  }
  /** The picture has broken: the rows to blame say so and are left out, the rest is drawn in the next frame. */
  function fail(error, moment, both) {
    console.error(error);
    const guilty = blame(moment.items, (items) => both({ ...moment, items }));
    if (!guilty.length) guilty.push(...moment.items); // it broke once and not again
    for (const { canvas } of [plane, side]) canvas.width = 0; // forgets what the painter has left unfinished: clips, transparency
    for (const it of guilty) faults.set(it.id, explain(error));
    updateRows();
    if (moment.items.length) requestDraw(); // each time there are fewer rows
  }
  const visibleHandles = () => handles.filter((g) => !state.off.has(g.of ?? g.id));
  function drawHandles() {
    const inSpace = solid(), spot = (at) => (inSpace ? flat(turn, at) : at);
    for (const g of visibleHandles()) {
      if (itemOf(g.of ?? g.id).fade !== 1) continue;
      if (inSpace) for (const way of gestures.upright(g.key) ? [[0, 0, 1]] : [[1, 0, 0], [0, 1, 0]]) plane.line([-17, 17].map((r) => spot(g.at.map((x, k) => x + r * plane.view.scale * way[k]))), { width: 2 }); // where it can go
      plane.dot(spot(g.at), 6.5, colors.paper, colors.ink, 2.5);
      if (g.label && !inSpace) plane.tag(g.label, g.at);
    }
  }

  // ---------- rows ----------

  const rows = createRows($('rows'), {
    type(row, text) { hold(); row.text = text; recomputeTyped(); },
    slide(row, value) { hold(); row.text = `${row.text.slice(0, itemOf(row.id).start)} ${value}`; recomputeSoon(); },
    bound(row, name, value) { if (Number.isFinite(value)) row[name] = value; recompute(); },
    toggle(row) { if (!drawable(itemOf(row.id))) return; hold(); if (!state.off.delete(row.id)) state.off.add(row.id); recompute(); },
    insert,
    get sample() { return mode.sample || ''; },
    remove(row) {
      const k = state.rows.indexOf(row);
      state.rows.splice(k, 1);
      if (!state.rows.length) state.rows.push(makeRow());
      rows.render(state.rows); recompute(); rows.focus(state.rows[Math.max(0, k - 1)]);
    },
  });
  function insert(place) { const row = makeRow(); state.rows.splice(place, 0, row); rows.render(state.rows); recompute(); rows.focus(row); }
  $('add').onclick = () => insert(state.rows.length);
  /** Adds the rows of a key at once: one step for undo. */
  function addRows(make) {
    const added = make(state.rows.map((r) => r.text)).map((text) => makeRow(text));
    if (!added.length) return;
    stop(); noteNow();
    state.rows = state.rows.some((r) => r.text.trim()) ? [...state.rows, ...added] : added;
    rows.render(state.rows); recompute(); rows.focus(added.at(-1)); noteNow(); save();
  }

  /** What a screen reader says instead of the picture: the formulas it is drawn from. */
  function describePlane() {
    const drawn = scene.items.filter((it) => !it.error && it.kind !== 'empty').map((it) => it.text.trim()).join('; ');
    const label = `${T`Чертёж`}. ${drawn}.${handles.length ? ` ${T`Точки двигают и клавиатурой: меняй числа в строках.`}` : ''}`;
    if ($('over').getAttribute('aria-label') !== label) $('over').setAttribute('aria-label', label);
  }
  function updateRows() {
    showUseful();
    describePlane();
    rows.update((row, k) => {
      const it = scene.items[k];
      let bad = it.error || faults.get(row.id) || null, lines = [];
      if (!it.error) try { lines = within(PATIENCE, () => describe(it)); } catch (e) { console.error(e); bad = explain(e); }
      return {
        kind: it.kind, color: drawable(it) ? colorOf(it) : null, off: state.off.has(row.id), marked: markNow(row.id) > 0.5, hidden: shownNow(row.id) === 0, // a row that has not appeared yet
        slider: it.kind === 'slider' && !it.error ? it.value : null, bad, lines,
      };
    });
  }
  function describe(it) {
    const said = mode.describe?.(it, scene, state.options) ?? (it.shape && (ruleOf(it).describe?.(it.shape, it, scene) ?? []));
    if (said) return [said].flat();
    if (it.kind !== 'value') return [];
    const simple = exact(it.value);
    return [simple ? `= ${simple} ≈ ${show(it.value)}` : `= ${show(it.value)}`];
  }

  // ---------- the hand on the plane ----------

  const redraw = () => { hurry(); requestDraw(); };
  const gestures = createGestures(plane, turn, {
    get view() { return state.view; }, set view(view) { state.view = view; },
    get solid() { return solid(); },
    get grips() { return visibleHandles(); },
    grab(grip) {
      const row = state.rows.find((r) => r.id === grip.id), { text } = row, slider = itemOf(row.id).kind === 'slider';
      const keep = (x) => (slider ? Math.max(row.min, Math.min(row.max, x)) : x); // dragging respects the bounds of the slider
      return (to, digits) => { row.text = moved(text, { edits: (z) => grip.edits(z).map(([a, b, x]) => [a, b, keep(x)]) }, to, digits); recomputeSoon(); };
    },
    press() { hold(); toggleTools(false); },
    read(z, digits) { $('readout').textContent = !z ? '' : mode.readout && !solid() ? mode.readout(z, now()) : show(z.map((v) => +v.toFixed(digits)), 4); },
    changed: redraw,
    done: () => save(),
  });
  turnable($('side'), turn, { enabled: () => mode.panels[state.panel]?.turns, press: () => hold(), changed: redraw });

  // ---------- switches ----------

  const button = (label, title, onclick) => el('button', { type: 'button', textContent: tr(label), title: tr(title || label), onclick });
  function toggleTools(open) { page.classList.toggle('tools-open', open); $('more').setAttribute('aria-expanded', open); }
  $('more').onclick = () => toggleTools(!page.classList.contains('tools-open'));

  function renderOptions() {
    $('options').replaceChildren(...mode.options.map(({ key, label, title, choices, next }) => {
      const set = (value) => { state.options[key] = value; renderOptions(); recompute(); };
      if (next) return el('div', { className: 'tools' }, button(label, title, () => { set((+state.options[key] || 0) + 1); if (motion) { stop(); setS(0); play(); } }));
      if (!choices) {
        const b = button(label, title, () => set(!state.options[key]));
        b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', Boolean(state.options[key]));
        return el('div', { className: 'tools' }, b);
      }
      const box = el('div', { className: 'tools', title: tr(title || label) }, ...choices.map(([value, text]) => radio(button(text, '', () => set(value)), state.options[key] === value)));
      box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', tr(label));
      return box;
    }));
  }
  function renderPanels() {
    const own = button('Формулы', '', () => { showRows(true); requestDraw(); });
    own.id = 'rows-tab';
    $('panels').replaceChildren(own, ...Object.entries(mode.panels).map(([name, { label, title }]) => {
      const b = radio(button(label, title, () => { setPanel(name); showUseful(); showRows(false); requestDraw(); save(); }), name === state.panel);
      b.dataset.panel = name;
      return b;
    }));
    radio(own, page.classList.contains('formulas'));
  }
  /** Hides switches and tabs that have nothing to do in this scene. */
  function showUseful() {
    const useful = (when) => !when || when(scene.items);
    const shown = mode.options.map(({ when }) => useful(when));
    shown.forEach((on, k) => { $('options').children[k].hidden = !on; });
    $('more').hidden = !shown.includes(true);
    for (const b of $('panels').children) { const { panel } = b.dataset; if (panel) b.hidden = panel !== state.panel && !useful(mode.panels[panel].when); }
  }
  /** The open tab of the second plane may be beyond the edge of a phone. */
  function showOpenTab() {
    const strip = $('panels'), on = strip.querySelector('[aria-checked=true]');
    if (on && strip.scrollWidth > strip.clientWidth) strip.scrollLeft += on.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - on.clientWidth) / 2;
  }
  function setPanel(name) { state.panel = name; $('side').classList.toggle('turns', Boolean(mode.panels[name]?.turns)); renderPanels(); }
  /** On a phone the rows and the second plane share one place, and the tabs switch between them. */
  function showRows(on) { page.classList.toggle('formulas', on); radio($('rows-tab'), on); }

  /** Everything around the scene that a mode brings with it. */
  function renderMode() {
    page.dataset.layout = mode.layout || 'beside';
    page.classList.toggle('one-plane', !Object.keys(mode.panels).length);
    $('modes').hidden = subjects.length < 2;
    $('modes').replaceChildren(...subjects.map(({ id, label, title }) => radio(button(label, title, () => { if (mode.id !== id) open(id); }), id === mode.id)));
    $('keys').replaceChildren(...(mode.keys || []).map(([label, symbol, title = typeof symbol === 'string' ? symbol : '']) => el('button', { type: 'button', textContent: tr(label), title: tr(title), onpointerdown: (e) => e.preventDefault(), onclick: () => (typeof symbol === 'string' ? rows.write(symbol) : addRows(symbol)) })));
    $('examples').replaceChildren(el('option', { value: '', textContent: T`Примеры` }), el('option', { value: 'new', textContent: T`Пустая сцена` }), ...mode.examples.map((e, k) => el('option', { value: k, textContent: tr(e.title) })));
    const { rows: lines = [], note = '' } = mode.guide || {};
    $('guide').replaceChildren(el('table', {}, ...lines.map(([formulas, meaning]) => el('tr', {}, el('td', {}, ...formulas.flatMap((f, k) => [k ? ', ' : '', el('code', { textContent: f })])), el('td', { textContent: tr(meaning) })))), el('p', { textContent: tr(note) }));
  }
  $('examples').onchange = () => {
    const { value } = $('examples');
    if (value === 'new') load({ mode: mode.id, rows: [''] }); else if (value !== '') load({ ...mode.examples[+value], mode: mode.id });
    $('examples').value = '';
  };

  // ---------- motion along s ----------

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const setS = (s) => { state.s = s; $('s').value = s; };
  function labelPlay() { $('play').textContent = playing ? T`Пауза` : motion; }
  function stop() {
    cancelAnimationFrame(playing); playing = 0; labelPlay();
    if (script?.player.running) { script.player.stop(); settle(); }
  }
  function play() {
    if (calm.matches) { setS(state.s >= 1 ? 0 : 1); requestDraw(); return; } // both ends, no motion between them
    if (state.s >= 1) setS(0);
    let last = performance.now();
    const tick = (time) => {
      setS(Math.min(1, state.s + (time - last) / MOTION));
      last = time;
      if (state.s >= 1 || !motion) stop(); else playing = requestAnimationFrame(tick);
      requestDraw();
    };
    playing = requestAnimationFrame(tick);
    labelPlay();
  }
  $('play').onclick = () => { if (playing) stop(); else play(); };
  $('s').oninput = () => { stop(); state.s = +$('s').value; requestDraw(); };
  $('home').onclick = () => { look({ ...first, ...script?.player.moment.view }); requestDraw(); save(); };

  // ---------- a scene told in steps ----------
  // The player in script.js calls rows by their numbers in the scene as it was written; the reader may have added and removed some.

  const bar = createStoryBar($('plane'), {
    next: () => run('next'),
    back: () => run('back'),
    toggle: () => { if (script.player.running) stop(); else run('play'); },
    seek(t) { stop(); noteNow(); script.player.seek(t); put(script.player.moment); settle(); },
  });
  const showBar = () => bar.show(script?.player);
  /** Opacity of a row, undefined if the script does not touch it. */
  const shownNow = (id) => script?.player.moment.shown[script.ids.indexOf(id)];
  const markNow = (id) => script?.player.moment.mark[script.ids.indexOf(id)] ?? 0;

  /** What is on the screen now, in the terms of the script: the reader may have changed it. */
  function onScreen() {
    const { ids, player: { moment } } = script, texts = new Map(state.rows.map((r) => [r.id, r.text])), look = { ...state.view, ...turn };
    return {
      rows: Object.fromEntries(Object.entries(moment.rows).map(([k, text]) => [k, texts.get(ids[k]) ?? text])),
      shown: Object.fromEntries(Object.entries(moment.shown).map(([k, x]) => [k, state.off.has(ids[k]) ? 0 : x || 1])),
      mark: moment.mark, view: moment.view && Object.fromEntries(Object.keys(moment.view).map((k) => [k, look[k]])), s: moment.s,
    };
  }
  function put(moment) {
    const { ids } = script, live = new Map(state.rows.map((r) => [r.id, r]));
    for (const [k, text] of Object.entries(moment.rows)) if (live.has(ids[k])) live.get(ids[k]).text = text;
    for (const [k, x] of Object.entries(moment.shown)) if (x > 0) state.off.delete(ids[k]); else state.off.add(ids[k]);
    if (moment.view) look(moment.view);
    if (moment.s !== null) state.s = moment.s;
    recompute(true);
    showBar();
  }
  /** The script has stopped: undo of the next action comes back to this place. */
  function settle() { past.amend(entry()); showUndo(); save(); showBar(); }
  /** A hand on the scene stops the script. */
  function hold() { if (script) stop(); }

  function run(command) {
    stop();
    noteNow(); // what the reader did just before is an action of its own
    const { player } = script;
    player[command](onScreen());
    let last = performance.now();
    const tick = (time) => {
      playing = 0;
      const moment = player.tick(Math.min(0.1, Math.max(0, time - last) / 1000), calm.matches); // after a pause of the browser no jump
      last = time;
      put(moment);
      if (player.running) playing = requestAnimationFrame(tick); else settle();
    };
    if (player.running) playing = requestAnimationFrame(tick);
    showBar();
  }

  // ---------- opening and saving ----------

  /** Sets the view and the turn of space, whichever is given. */
  function look({ yaw = turn.yaw, tilt = turn.tilt, ...view }) { state.view = { ...state.view, ...view }; Object.assign(turn, { yaw, tilt }); }

  /**
   * Opens a scene. Lessons, examples and links give the same thing; a link may be damaged, so every number is checked.
   *   rows: strings or [string, min, max, step] for sliders; mode: id of the subject; hide: numbers of the rows not drawn;
   *   x, y, size: the center and half of the smaller side; tall: how many times y is stretched against x; yaw, tilt: the turn of space;
   *   steps: a script, see script.js; at: its position if the rows are already there.
   */
  function load({ mode: id = home, rows: lines, x, y, size, tall, hide = [], panel, options: chosen = {}, hint = '', s = 1, steps, at, yaw, tilt }) {
    const number = (value, usual, fits = () => true) => (Number.isFinite(+(value ?? NaN)) && fits(+value) ? +value : usual), positive = (v) => v > 0;
    stop();
    script = null;
    loads++;
    if (id !== mode.id || !first) { mode = modes.get(id) ?? modes.get(home); renderMode(); }
    state.rows = lines.map((r) => (Array.isArray(r) ? makeRow(String(r[0]), { min: number(r[1], PLAIN.min), max: number(r[2], PLAIN.max), step: number(r[3], 0) }) : makeRow(String(r))));
    if (!state.rows.length) state.rows.push(makeRow());
    state.off = new Set(hide.map((k) => state.rows[k]?.id));
    const half = clampSize(number(size, 4, positive)), high = Math.max(1e-6, Math.min(1e6, number(tall, 1, positive))), far = (v, most) => Math.max(-most, Math.min(most, number(v, 0))); // farther than that the numbers on the axes stop to differ
    look({ x: far(x, 1e9 * half), y: far(y, (1e9 * half) / high), size: half, tall: high, yaw: number(yaw, mode.turn.yaw), tilt: Math.max(-1.5, Math.min(1.5, number(tilt, mode.turn.tilt))) });
    gestures.forget();
    setS(Math.max(0, Math.min(1, number(s, 1))));
    state.options = Object.fromEntries(mode.options.map((o) => [o.key, chosen?.[o.key] ?? o.value]));
    state.hint = String(hint || '');
    $('hint').textContent = tr(state.hint); $('hint').hidden = !state.hint;
    // In a lesson the second plane is there only if the scene asks for it.
    const wanted = Object.hasOwn(mode.panels, panel ?? ''), [usual = null] = Object.keys(mode.panels);
    page.classList.toggle('no-panel', !usual || (lesson && !wanted));
    setPanel(wanted ? panel : usual);
    showRows(!wanted);
    renderOptions(); rows.render(state.rows);
    if (steps) {
      script = { ids: state.rows.map((r) => r.id), player: createPlayer(steps, { rows: state.rows.map((r) => r.text), hide, view: { ...state.view, ...turn }, s: state.s }, at) };
      if (at === undefined) put(script.player.moment);
    }
    first = { ...state.view, ...turn };
    recompute(); showBar(); showOpenTab();
  }

  /** The open scene in the form that load() takes. */
  function snapshot() {
    const round = (o, digits) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toPrecision(digits)]));
    return {
      mode: mode.id, rows: state.rows.map(({ text, min, max, step }) => (min === PLAIN.min && max === PLAIN.max && !step ? text : [text, min, max, step])),
      ...round(state.view, 7), ...round(turn, 5), hide: state.rows.flatMap((r, k) => (state.off.has(r.id) ? [k] : [])), panel: state.panel, options: state.options, hint: state.hint || undefined, s: state.s,
      ...(script && { steps: script.player.steps((k) => state.rows.findIndex((r) => r.id === script.ids[k])), at: +script.player.t.toFixed(3) }),
    };
  }

  const embedded = page.dataset.embedded === 'yes'; // inside the page of a course
  const setting = (name) => { try { return localStorage.getItem(`calculator-${name}`); } catch { return null; } };
  const remember = (name, value) => { try { localStorage.setItem(`calculator-${name}`, value); } catch { /* storage is blocked */ } };
  let saveTimer = 0;
  let linked = null;   // text of the scene that stands in the address, as it was opened or shared
  /** Until the reader touches a scene from a link, his own one is kept. After that the address must not bring the old scene back. */
  function saveNow() {
    clearTimeout(saveTimer);
    if (lesson || !scene) return;
    const code = encode(snapshot());
    if (code === linked) return;
    if (linked) leaveLink();
    remember('mode', mode.id); remember(`scene-${mode.id}`, code);
  }
  function leaveLink() {
    linked = null;
    const at = embedded ? window.parent : window, bare = embedded ? '#calc' : '';
    if (at.location.hash.length > bare.length + 1 && at.location.hash.startsWith(bare || '#')) at.history.replaceState(null, '', at.location.href.split('#')[0] + bare);
  }
  function save() { clearTimeout(saveTimer); if (!lesson) saveTimer = setTimeout(saveNow, 300); }

  /** Tries to open a scene from its text; false if it is damaged. */
  function openCode(code) {
    if (!code) return false;
    try { load(decode(code)); return true; } catch (e) { console.warn('Could not read the scene', e); return false; }
  }
  function open(id) { saveNow(); openOwn(id); }
  /** Opens a mode where the reader left it. */
  function openOwn(id) {
    const known = modes.has(id) ? id : home;
    if (!openCode(setting(`scene-${known}`))) load({ ...modes.get(known).examples[0], mode: known });
  }
  /** Opens the scene from the address, if there is one, over the reader's own: undo brings that one back. */
  function openLink(code) {
    if (!linked || encode(snapshot()) !== linked) { linked = null; saveNow(); } // the scene of the previous link is not the reader's own
    linked = null;
    openOwn(setting('mode'));
    const own = encode(snapshot());
    forgetPast();
    if (!openCode(code)) return;
    clearTimeout(saveTimer);
    linked = encode(snapshot());
    if (linked === own) forgetPast(); else noteNow();
  }

  // Undo. Moving the plane is not an action: undo returns the point and leaves the view alone.
  const past = createHistory();
  let noteTimer = 0;
  const entry = () => {
    const lines = state.rows.map((r) => ({ ...r })), off = [...state.off];
    return { key: JSON.stringify([loads, lines, off]), loads, rows: lines, off, scene: snapshot(), t: script?.player.t, ids: script?.ids };
  };
  function noteChange() { clearTimeout(noteTimer); noteTimer = setTimeout(() => { if (gestures.active) noteChange(); else noteNow(); }, 400); } // a word or a drag is one step
  function noteNow() { clearTimeout(noteTimer); past.record(entry()); showUndo(); }
  function forgetPast() { clearTimeout(noteTimer); past.reset(entry()); showUndo(); }
  function showUndo() { $('undo').disabled = !past.canUndo; $('redo').disabled = !past.canRedo; }
  function travel(back) {
    if (gestures.active) return;
    stop();
    noteNow();
    const target = back ? past.undo() : past.redo();
    if (!target) return;
    if (target.loads !== loads) { load(target.scene); loads = target.loads; }
    const live = new Map(state.rows.map((r) => [r.id, r]));
    state.rows = target.rows.map((r) => Object.assign(live.get(r.id) || {}, r)); // a living row keeps its input and focus
    state.off = new Set(target.off);
    if (script) { script.ids = target.ids; script.player.seek(target.t); state.s = script.player.moment.s ?? state.s; showBar(); }
    rows.render(state.rows); recompute(); showUndo();
  }
  $('undo').onclick = () => travel(true);
  $('redo').onclick = () => travel(false);
  window.addEventListener('keydown', (e) => { // codes, not letters: the layout may be Russian
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const back = e.code === 'KeyZ' && !e.shiftKey, forward = e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey);
    if (back || forward) { e.preventDefault(); travel(back); }
  });

  function savePicture(target, name) {
    const sheet = document.createElement('canvas');
    exporting = Math.max(2, Math.min(4, 2400 / Math.max(target.w, target.h)));
    try {
      draw();
      sheet.width = target.canvas.width; sheet.height = target.canvas.height;
      const ctx = sheet.getContext('2d');
      ctx.fillStyle = colors.paper; ctx.fillRect(0, 0, sheet.width, sheet.height);
      ctx.drawImage(target.canvas, 0, 0);
    } finally { exporting = 0; draw(); }
    sheet.toBlob((blob) => {
      const link = el('a', { href: URL.createObjectURL(blob), download: `${name}.png` });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    });
  }
  $('save-plane').onclick = () => savePicture(plane, mode.id);
  $('save-side').onclick = () => savePicture(side, `${mode.id}-${state.panel}`);

  $('share').onclick = async () => {
    linked = null;
    saveNow();
    linked = encode(snapshot());
    const at = embedded ? window.parent : window, url = `${at.location.href.split('#')[0]}#${embedded ? 'calc/' : ''}${linked}`;
    at.history.replaceState(null, '', url);
    let done = true;
    try { await navigator.clipboard.writeText(url); } catch { done = false; }
    $('share').textContent = done ? T`Скопировано` : T`В адресе`;
    setTimeout(() => { $('share').textContent = T`Ссылка`; }, 1600);
  };
  const restore = () => openLink(embedded ? '' : location.hash.slice(1));
  window.addEventListener('hashchange', restore);

  // ---------- language and theme ----------

  function useLang(lang) {
    setLang(lang);
    page.lang = getLang();
    $('lang').textContent = getLang() === 'en' ? 'RU' : 'EN';
    translatePage(document.body);
    document.title = $('brand').textContent;
    rows.forget();
    if (!scene) return;
    stop(); renderMode(); renderOptions(); renderPanels();
    $('hint').textContent = tr(state.hint);
    rows.render(state.rows); recompute(); showBar();
  }
  function useTheme(name) { applyTheme(name); if (scene) { updateRows(); requestDraw(); } }
  $('lang').onclick = () => { useLang(getLang() === 'en' ? 'ru' : 'en'); remember('lang', getLang()); };
  $('theme').onclick = () => { const next = page.dataset.theme === 'dark' ? 'light' : 'dark'; useTheme(next); remember('theme', next); };

  useTheme(setting('theme') || systemTheme());
  useLang(setting('lang') || 'ru');
  restore();

  /** Control from the page of a course, see site/site.js there. Lessons live in the home mode, whatever is open in the calculator. */
  window.engine = {
    lesson(target) { saveNow(); lesson = true; page.classList.add('compact'); load({ mode: home, ...target }); forgetPast(); },
    calculator(code) {
      clearTimeout(saveTimer);
      page.classList.remove('compact');
      if (lesson) { lesson = false; scene = null; } // what is on the screen belongs to a lesson
      openLink(code);
    },
    sleep(on) { if (asleep === on) return; asleep = on; if (on) stop(); else requestDraw(); },
    code: () => encode(snapshot()), lang: useLang, theme: useTheme, checkAnswer: lessons.checkAnswer,
    checkScene: (checks, keep) => createChecker(mode.language).checkScene(state.rows.map((r) => r.text), checks, keep),
    changedRows: (keep) => changedRows(state.rows.map((r) => r.text), keep),
  };
  new ResizeObserver(requestDraw).observe($('plane'));
  new ResizeObserver(requestDraw).observe($('side').parentElement);
  // Labels on a canvas are drawn before the font loads, so redraw once it has.
  Promise.all(['16px', 'italic 16px'].map((f) => document.fonts.load(`${f} "CMU Serif"`))).then(requestDraw, () => {});
}
