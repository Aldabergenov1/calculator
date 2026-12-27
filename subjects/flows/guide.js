/** "What you can write": [formulas, what they mean] and a note under the table. The texts are translated in i18n.js. */
export const GUIDE = {
  // for the tests: what the letters mean, and what else is needed for some formulas
  letters: ["y' = x - y", 'a = 1', 'b = 0.5', 'p = (-2, 1)', 'q = (-2, -1)', 'F(x, y) = x^2 + y^2', 'u(x) = x', 'h(y) = y', 'f(x) = x'],
  special: { 'areas(u, h, p, b)': ["y' = u(x) h(y)"] },
  rows: [
    [["y' = x - y"], 'уравнение: поле наклонов'],
    [['orbit((0, 1))', 'orbit(p)'], 'решение через точку, точку можно тащить'],
    [['flow(p, 2)'], 'число: высота этого решения при x = 2'],
    [['a = 2'], 'слайдер'],
    [['y = x - 1 + a exp(-x)', 'f(x) = x^2'], 'график, чтобы сравнить с полем'],
    [['compare(f)'], 'идёт ли график f по полю'],
    [['isocline(1)'], 'где наклон поля равен 1'],
    [['gap(p, q)'], 'два решения и расстояние между ними'],
    [['areas(u, h, p, b)'], 'для y\' = u(x) h(y): две равные площади от точки p до x = b'],
    [['change(x y)'], 'поле, если вместо y взять новую неизвестную x y'],
    [['level(F, p)'], 'линия уровня функции F(x, y) через точку p'],
    [['picard(p, 3)'], 'третье приближение Пикара'],
    [['euler(p, b, 8)', 'heun(p, b, 8)', 'runge(p, b, 8)'], '8 шагов длины b: методы Эйлера, Хойна, Рунге–Кутты'],
    [['p = (1, 2)'], 'точка, таскается мышкой'],
  ],
  note: 'Оранжевое — скорость: чёрточки поля. Синее — решение.',
};
