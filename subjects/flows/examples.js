/** Scenes of the list in the header. title and hint are translated in i18n.js; the rest is a scene, see load() in engine/workbench.js. */
export const EXAMPLES = [
  { title: 'Брось точку в поле', hint: 'Тащи точку: решение само находит дорогу по чёрточкам. Кнопка внизу пускает точку вперёд.', rows: ["y' = x - y", 'orbit((-3, 2))'], size: 4 },
  { title: 'Проверка подстановкой', hint: 'Оранжевые отрезки показывают, какой наклон требует поле. При любом C кривая идёт по ним.', rows: ["y' = x - y", ['C = 1', -3, 3], 'f(x) = x - 1 + C exp(-x)', 'compare(f)'], size: 4 },
  { title: 'Две равные площади', hint: 'Нажми «Провести». Площадь под f(x) и площадь под 1/h(y) растут вместе.', rows: ["y' = f(x) h(y)", 'f(x) = x/2', 'h(y) = y', 'areas(f, h, (0, 1), 2)'], hide: [1, 2], x: 0.5, y: 2, size: 3, panel: 'areas' },
  { title: 'Разность тает', hint: 'Тащи обе точки: решения всегда сбегаются, на второй плоскости видно, как быстро.', rows: ["y' = x - y", 'gap((-3, 3), (-3, -2))'], size: 4, panel: 'gap' },
  { title: 'Кривое поле стало простым', hint: 'На второй плоскости вместо y стоит 1/y: логистические кривые превратились в экспоненты.', rows: ["y' = y - y^2", 'change(1/y)', 'orbit((-1, 0.2))'], x: 1, y: 0.9, size: 1.4, panel: 'change' },
];
