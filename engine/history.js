/**
 * Undo and redo. An entry is any value with a string `key`; recording an entry with the current key changes nothing.
 * undo and redo return the entry to restore, or null when there is nothing left.
 */
export function createHistory(limit = 100) {
  let past = [], future = [], now = null;
  return {
    /** Starts over: the entry becomes the oldest one. */
    reset(entry) { past = []; future = []; now = entry; },
    record(entry) {
      if (now?.key === entry.key) return;
      if (now) past.push(now);
      if (past.length > limit) past.shift();
      future = []; now = entry;
    },
    /** The present changed without an action of the reader: a step of a script. Undo will come back here. */
    amend(entry) { if (!now) return; if (now.key !== entry.key) future = []; now = entry; },
    undo() {
      if (!past.length) return null;
      future.push(now); now = past.pop();
      return now;
    },
    redo() {
      if (!future.length) return null;
      past.push(now); now = future.pop();
      return now;
    },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
  };
}
