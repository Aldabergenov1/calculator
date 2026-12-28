/** Scenes of the list in the header. title and hint are translated in i18n.js; the rest is a scene, see load() in engine/workbench.js. */
export const EXAMPLES = [
  { title: 'Шар в овраге', hint: 'Два метода стартуют из одной точки. Меняй β: сколько памяти помогает, а сколько мешает?', rows: [['β = 0.7', 0, 0.99], ['h = 0.2', 0.02, 0.25], 'p = (-3, 1.4)', 'descend(f, p, h, 60)', 'heavy(f, p, h, β, 60)', 'f(x, y) = (x^2 + 8y^2)/2'], size: 3, panel: 'error' },
  { title: 'Место занято', hint: 'Двигай границу. С какого места она перестаёт мешать?', rows: [['c = 0', -3, 5], 'region(x + y - c)', 'lowest(f, x + y - c)', 'f(x, y) = (x - 2)^2 + (y - 1)^2'], size: 3.4, panel: 'surface' },
  { title: 'Хорда и волна', hint: 'Увеличивай b, пока хорда не проколет график.', rows: [['b = 1', 0, 3], 'p = (-2.2, -0.6)', 'q = (2.4, 0.8)', 'chord(f, p, q)', 'f(x, y) = x^2/2 + y^2/4 + b cos(x)'], size: 3.2, s: 0.5, panel: 'section' },
  { title: 'Прыжок Ньютона', hint: 'Пунктир — чаша, в которую верит метод. Он прыгает на её дно.', rows: ['p = (-1.6, 1.5)', 'newton(f, p, 1, 6)', 'f(x, y) = exp(x + 2y/3) + exp(-x + y/2) + exp(-y)'], size: 2.6, s: 0, panel: 'error' },
];
