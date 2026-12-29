// A row that breaks while it is described or drawn: the reader sees it in the row, and all the other rows go on.
import { T } from './i18n.js';

/** What to tell the reader. Refusals of the calculator are plain errors with words; anything else is a mistake in the code, and its text is not for the reader. */
export const explain = (e) => (e?.constructor === Error ? e.message : T`Это не удалось посчитать`);

/** The items that break the picture: they are added one by one, and those with which draw(items) throws are left out. The rest can be drawn together. */
export function blame(items, draw) {
  const good = [], bad = [];
  for (const it of items) try { draw([...good, it]); good.push(it); } catch { bad.push(it); }
  return bad;
}
