// The bar under the plane for a scene told in steps: caption, back, play, next, place. What the steps mean is in script.js.
import { T, tr } from './i18n.js';
import { el } from './dom.js';

const icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const PLAY = icon('M8 5v14l11-7z'), PAUSE = icon('M8 5v14M16 5v14');

/** act: { back(), next(), toggle(), seek(t) }. Returns { show(player) }: player of the open scene or null if it has no steps. */
export function createStoryBar(parent, act) {
  const say = el('p'), back = el('button', { type: 'button', onclick: act.back }), play = el('button', { type: 'button', className: 'icon', onclick: act.toggle }), next = el('button', { type: 'button', onclick: act.next });
  const place = el('input', { type: 'range', min: 0, step: 0.01, oninput: () => act.seek(+place.value) }), count = el('span');
  const root = el('div', { className: 'script', hidden: true }, say, el('div', {}, back, play, next, place, count));
  let running = null;
  say.setAttribute('aria-live', 'polite');
  root.dataset.raw = '';
  parent.append(root);

  return {
    show(player) {
      root.hidden = !player;
      document.documentElement.classList.toggle('scripted', Boolean(player));
      if (!player) return;
      const text = tr(player.say);
      if (say.textContent !== text) say.textContent = text; // read aloud once
      back.textContent = T`Назад`; next.textContent = T`Дальше`;
      back.disabled = player.t === 0; next.disabled = player.t === player.end;
      count.textContent = `${player.step + 1}/${player.end + 1}`;
      place.max = player.end; place.value = player.t;
      place.setAttribute('aria-label', T`Место в рассказе`);
      if (running !== player.running) { running = player.running; play.innerHTML = running ? PAUSE : PLAY; }
      play.title = running ? T`Пауза` : T`Показать всё подряд`;
      play.setAttribute('aria-label', play.title);
    },
  };
}
