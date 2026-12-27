// The list of formulas on the page: inputs, sliders, lines under them. It knows the nodes and the cursor and nothing about values:
// what a row looks like is told by update(), what the reader did is told to `act`.
import { T } from './i18n.js';
import { el } from './dom.js';

/**
 * act: { type(row, text), slide(row, number), bound(row, 'min' | 'max', number), toggle(row), insert(place), remove(row), sample: the hint in an empty row }.
 * A row is { id, text, min, max, step }; step 0 means that a step is chosen by the length of the slider.
 */
export function createRows(root, act) {
  const nodes = new Map(); // id of a row -> its nodes; a living row keeps its input, so the cursor stays
  let rows = [], lastInput = null; // symbols are inserted where the cursor was
  root.addEventListener('focusin', (e) => { if (e.target.classList.contains('text')) lastInput = e.target; });

  function build(row) {
    const mark = el('button', { className: 'mark', type: 'button', onclick: () => act.toggle(row) }, el('i'));
    const text = el('input', { className: 'text', value: row.text, spellcheck: false, autocomplete: 'off', placeholder: act.sample, oninput: () => act.type(row, text.value), onkeydown: (e) => key(e, row, text) });
    text.setAttribute('aria-label', T`Формула`);
    const del = el('button', { className: 'del', type: 'button', textContent: '✕', title: T`Удалить строку`, onclick: () => act.remove(row) });
    const range = el('input', { type: 'range', oninput: () => act.slide(row, range.value) });
    range.setAttribute('aria-label', T`Значение`);
    const bound = (name, label) => {
      const n = el('input', { type: 'number', step: 'any', value: row[name], onchange: () => act.bound(row, name, n.value === '' ? NaN : +n.value) });
      n.setAttribute('aria-label', label);
      return n;
    };
    const min = bound('min', T`Минимум`), max = bound('max', T`Максимум`);
    const slider = el('div', { className: 'slider' }, min, range, max), info = el('div', { className: 'info' });
    return { root: el('div', {}, mark, text, del, slider, info), mark, text, slider, range, min, max, info };
  }

  function key(e, row, input) {
    const k = rows.indexOf(row);
    if (e.key === 'Enter') { act.insert(k + 1); e.preventDefault(); }
    else if (e.key === 'Backspace' && !input.value && rows.length > 1) { act.remove(row); e.preventDefault(); }
    else if (e.key === 'ArrowUp' && k > 0) focus(rows[k - 1]);
    else if (e.key === 'ArrowDown' && k < rows.length - 1) focus(rows[k + 1]);
  }
  function focus(row) { const input = nodes.get(row.id)?.text; if (!input) return; lastInput = input; input.focus(); } // the event of focus does not come to a page in the background

  function updateSlider(n, row, value) {
    if (document.activeElement !== n.range) { if (value < row.min && (value || row.min < 0)) row.min = value > 0 ? 10 ** Math.floor(Math.log10(value)) : Math.floor(value); if (value > row.max) row.max = Math.ceil(value); } // the bounds follow a typed number; a zero on the way to 0.1 is not one
    n.min.value = n.range.min = row.min;
    n.max.value = n.range.max = row.max;
    n.range.step = row.step || 10 ** Math.floor(Math.log10(Math.max(1e-9, row.max - row.min) / 100) + 1e-9);
    n.range.value = value;
    n.range.setAttribute('aria-label', /^[^=]*/.exec(row.text)[0].trim() || T`Значение`);
  }

  return {
    focus,
    /** The rows themselves have changed: added, removed or moved. */
    render(list) {
      rows = list;
      const live = new Set(rows.map((r) => r.id));
      for (const id of nodes.keys()) if (!live.has(id)) nodes.delete(id);
      root.replaceChildren(...rows.map((r) => { if (!nodes.has(r.id)) nodes.set(r.id, build(r)); return nodes.get(r.id).root; }));
    },
    /** The language has changed: labels are written anew. */
    forget() { nodes.clear(); },
    /** look(row, k) -> { kind, color: or null if it is not drawn, off, marked, hidden, slider: value or null, bad: message or null, lines: [text] }. */
    update(look) {
      rows.forEach((row, k) => {
        const n = nodes.get(row.id);
        if (!n) return;
        const { kind, color, off, marked, hidden, slider, bad, lines } = look(row, k);
        if (n.text.value !== row.text) n.text.value = row.text;
        n.root.className = ['row', `kind-${kind}`, color && 'drawable', off && 'off', marked && 'marked'].filter(Boolean).join(' ');
        n.root.hidden = hidden;
        n.root.style.setProperty('--row', color || 'transparent');
        n.mark.title = color ? (off ? T`Показать` : T`Скрыть`) : '';
        n.mark.tabIndex = color ? 0 : -1;
        n.slider.hidden = slider === null;
        if (slider !== null) updateSlider(n, row, slider);
        const said = JSON.stringify([bad, lines]);
        if (n.said === said) return; // during a motion most rows stay the same: no new nodes
        n.said = said;
        n.info.replaceChildren(...(bad ? [el('div', { className: 'bad', textContent: bad })] : lines.map((text) => el('div', { className: 'value', textContent: text }))));
      });
    },
    /** Types a symbol into the row where the cursor is or was, and into a new row if the reader has not touched any. */
    write(symbol) {
      if (!lastInput?.isConnected) { if (rows.at(-1).text.trim()) act.insert(rows.length); focus(rows.at(-1)); }
      lastInput.focus();
      lastInput.setRangeText(symbol, lastInput.selectionStart, lastInput.selectionEnd, 'end');
      lastInput.dispatchEvent(new Event('input'));
    },
  };
}
