// How tests talk to a mode of the calculator. The courses use it too: test/engine.mjs of a course is harness('…') and the solutions of its tasks.
import assert from 'node:assert/strict';
import { buildScene, grips } from '../engine/scene.js';
import { createChecker } from '../engine/answers.js';
import { createPlayer } from '../engine/script.js';
import { same } from '../engine/values.js';
import { SUBJECTS } from '../subjects/index.js';

const text = (r) => (Array.isArray(r) ? r[0] : r);

/** v and w are values, a list of numbers is taken as a vector. */
export const close = (v, w, msg, eps = 1e-6) => assert.ok(v !== undefined && same(v, w, eps), `${msg}: ${JSON.stringify(v)} instead of ${JSON.stringify(w)}`);

/** The script of a scene that is a block of a lesson or an example. */
export const player = ({ rows, steps, hide = [], x = 0, y = 0, size = 4, s = 1 }) => createPlayer(steps, { rows: rows.map(text), hide, view: { x, y, size }, s });

export function harness(mode) {
  const subject = SUBJECTS.find((s) => s.id === mode), { language } = subject;
  const scene = (rows) => buildScene(rows.map((r, id) => ({ id, text: text(r) })), language);
  const correct = (built, title) => { for (const it of built.items) assert.equal(it.error, undefined, `${title}: ${it.text}: ${it.error}`); return built; };
  /** The last of the rows; throws if it has an error. */
  const last = (...rows) => { const it = scene(rows).items.at(-1); assert.equal(it.error, undefined, `${rows}: ${it.error}`); return it; };

  /** Every stop and the middle of every passage of a script has no errors in its rows. */
  function testSteps({ title, scene: s }) {
    const p = player(s);
    for (let t = 0; t <= p.end; t += 0.5) { p.seek(t); correct(scene(s.rows.map((r, k) => p.moment.rows[k] ?? r)), `${title}, step ${t}`); }
  }

  return {
    subject, close, last, player, scene, ...createChecker(language),

    /** The scene opens without errors and shows what is promised: expect { name: value }, expectSame [row, row], expectRow [row, value]. */
    testScene({ title, scene: s, expect = {}, expectSame, expectRow }) {
      const built = correct(scene(s.rows), title);
      for (const g of grips(built)) assert.ok(g.at.every(Number.isFinite) && g.edits(g.at).every(([, , x]) => Number.isFinite(x)), `${title}: a broken handle`);
      if (s.steps) testSteps({ title, scene: s });
      if (s.panel) assert.ok(s.panel in subject.panels, `${title}: no panel ${s.panel}`);
      for (const key of Object.keys(s.options || {})) assert.ok(subject.options.some((o) => o.key === key), `${title}: no option ${key}`);
      for (const [name, v] of Object.entries(expect)) close(built.byName.get(name)?.value, v, `${title}, ${name}`);
      if (expectSame) close(built.items[expectSame[0]].value, built.items[expectSame[1]].value, title);
      if (expectRow) close(built.items[expectRow[0]].value, expectRow[1], title);
    },

    /** Recomputes an answer from the "verify:" line: rows separated by " | ", the last one is the answer. */
    verify({ title, answer, verify, variable }) {
      const read = (rows, wrap) => last(...rows.split(' | ').map((r, k, all) => (wrap && k === all.length - 1 ? `answer(${variable}) = ${r}` : r)));
      if (!variable) { close(read(verify).value, read(answer).value, title); return; }
      const [f, g] = [answer, verify].map((rows) => read(rows, true).fn);
      for (const x of [0.7, -0.4, 1.9]) { const at = variable.split(',').map((_, k) => x + 0.6 * k); close(f(...at), g(...at), title); }
    },
  };
}
