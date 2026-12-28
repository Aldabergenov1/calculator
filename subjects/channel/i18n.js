// Translations of everything the subject writes. The Russian string is the key, substitutions are written as {}.
import { addTranslations } from '../../engine/i18n.js';

export const EN = addTranslations({
  'Передавать': 'Transmit', 'Искать потерянное': 'Find what is lost', 'Другие помехи': 'Other noise', 'Те же настройки, другой случай': 'The same settings, another try',
  'неверных точек: {}': 'wrong dots: {}', 'послано': 'sent', 'принято': 'received', 'одна копия': 'one copy', 'голосование, копий: {}': 'voting, copies: {}', 'без кода': 'without a code', 'код Хэмминга': 'Hamming code',
  'Число повторов должно быть нечётным, иначе бывает ничья': 'The number of copies must be odd, otherwise there are ties',
  'бит картинки на один переданный: 1/{}': 'bits of the picture per bit sent: 1/{}', 'бит картинки на один переданный: 4/7': 'bits of the picture per bit sent: 4/7',
  'бит на точку: {}': 'bits per dot: {}', 'как было': 'as it was', 'один бит на квадрат {} × {}': 'one bit per square {} × {}',
  'выход: {}': 'output: {}', 'Скорость лежит от 0 до 1': 'The rate lies between 0 and 1', 'пропускная способность: {}, слов: 2^{}': 'capacity: {}, words: 2^{}', 'пропускная способность: {}': 'capacity: {}', 'ошибка не больше {}': 'the error is at most {}',
  'Отклонение шума от 0.001 до 3': 'The deviation of the noise lies between 0.001 and 3', 'бит в сигнале: {}, предел: {}': 'bits per signal: {}, the limit: {}', 'ошибок: {} %': 'errors: {} %',
  'бит: {}, средний квадрат ошибки: {}': 'bits: {}, mean square of the error: {}', 'предел при стольких битах: {}': 'the limit for so many bits: {}',
  'потеряно бит: {}, кругов: {}, осталось: {}': 'bits lost: {}, rounds: {}, left: {}', 'кругов: {}': 'rounds: {}', 'осталось неизвестных точек: {} %': 'dots still unknown: {} %', 'после круга {}': 'after round {}',
  'поиск застревает, когда неизвестна доля {}': 'the search gets stuck when the share {} is unknown', 'все биты находятся, кругов: {}': 'all bits are found, rounds: {}',
  'Нужны четыре бита: (1, 0, 1, 1)': 'Four bits are needed: (1, 0, 1, 1)', 'Место бита — целое число от 0 до 7, ноль — без ошибки': 'The place of a bit is a whole number from 0 to 7, zero means no error',
  'послано {}, принято {}': 'sent {}, received {}', 'все проверки сошлись': 'all checks agree', 'виноват бит {}, исправлено: {}': 'bit {} is to blame, corrected: {}', 'исправлено неверно': 'the correction is wrong',

  'картинка прошла через канал, который переворачивает точку с вероятностью f': 'a picture has gone through a channel that flips a dot with the probability f',
  'каждая точка послана трижды, решает большинство; вероятность ошибки': 'every dot is sent three times, the majority wins; the probability of an error',
  'код Хэмминга: четыре бита, три проверки, испорчен третий бит; та же картинка в этом коде': 'Hamming’s code: four bits, three checks, the third bit is spoilt; the same picture in this code',
  'потоки от входа к выходу, ширина — вероятность': 'streams from the input to the output, the width is a probability', 'каналы: переворачивает бит, теряет бит, превращает единицу в ноль': 'channels: flips a bit, loses a bit, turns one into zero',
  'пропускная способность и лучшие вероятности входа': 'the capacity and the best probabilities of the input', 'взаимная информация входа и выхода; энтропия; вес исхода': 'mutual information of the input and the output; entropy; the weight of an outcome', 'график и точка': 'a graph and a point',
  'случайный код из 2^30 слов по 100 бит: расстояние до верного слова (синее) и до ближайшего чужого (оранжевое)': 'a random code of 2^30 words of 100 bits: the distance to the right word (blue) and to the nearest wrong one (orange)',
  'ошибка случайного кода при каждой скорости; то же число для скорости 0.3': 'the error of a random code at every rate; the same number at the rate 0.3', 'шестнадцать сигналов единичной мощности, шум с отклонением 0.2': 'sixteen signals of unit power, the noise has the deviation 0.2',
  'потерянные биты находят по проверкам: маленький граф, картинка, доля потерянных от круга к кругу': 'lost bits are found from checks: a small graph, a picture, the share of lost bits from round to round',
  'один бит на квадрат 4 на 4': 'one bit per square of 4 by 4', 'нормальная величина, округлённая до четырёх значений; средний квадрат ошибки': 'a normal value rounded to four values; the mean square of the error',
  'Синее дошло верно, оранжевое испорчено помехами.': 'Blue has come through, orange is spoilt by the noise.',

  'Картинка через помехи': 'A picture through noise', 'Двигай f. Оранжевые точки пришли неверно.': 'Move f. The orange dots have come out wrong.', 'Повторить и проголосовать': 'Repeat and vote', 'Больше копий — меньше ошибок, но и передача медленнее.': 'More copies mean fewer errors, but also slower transmission.',
  'Три круга Хэмминга': 'Hamming’s three circles', 'Двигай a: круги, где сумма нечётна, указывают на испорченный бит.': 'Move a: the circles with an odd sum point at the spoilt bit.', 'Обрыв на пропускной способности': 'A cliff at the capacity', 'Увеличивай n: кривая превращается в ступеньку.': 'Increase n: the curve turns into a step.',
  'Шестнадцать сигналов': 'Sixteen signals', 'Двигай шум. Оранжевые точки попали в чужую клетку.': 'Move the noise. The orange points have landed in a wrong cell.', 'Найти потерянное': 'Find what is lost', 'Нажми «Искать потерянное». Попробуй 0.42 и 0.45.': 'Press “Find what is lost”. Try 0.42 and 0.45.',
});
