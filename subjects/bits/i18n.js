// Translations of everything the subject writes. The Russian string is the key, substitutions are written as {}.
import { addTranslations } from '../../engine/i18n.js';

export const EN = addTranslations({
  'Нужны вероятности исходов: (0.5, 0.25, 0.25)': 'Probabilities of the outcomes are needed: (0.5, 0.25, 0.25)',
  'Вероятность не бывает отрицательной': 'A probability is never negative',
  'Вероятности дают в сумме {}, а должны 1': 'The probabilities add up to {}, they must add up to 1',
  'Вероятность больше 0 и не больше 1': 'The probability must be above 0 and at most 1',
  'Доля разреза от 0.02 до 0.98': 'The share cut off lies between 0.02 and 0.98',
  'площадь, бит в среднем: {}': 'the area, bits on average: {}',
  'Вопросы': 'Questions', 'Самые выгодные вопросы «да или нет»: дерево Хаффмана': 'The best yes-or-no questions: the Huffman tree',
  'Напиши bits(p), и здесь появится дерево вопросов.': 'Write bits(p), and the tree of questions will appear here.',
  'Вопросов в среднем {}, энтропия {}': '{} questions on average, the entropy is {}',
  'вопросов: {}': 'questions: {}', 'бит вместе: {}': 'bits together: {}', 'да': 'yes', 'нет': 'no', 'ключ': 'key',
  'бит в пустых ящиках: {}': 'bits in the empty boxes: {}', 'бит в ящике с ключом: {}': 'bits in the box with the key: {}',
  'бит: {}, вероятность {}': 'bits: {}, probability {}', 'энтропия монеты: {}': 'entropy of the coin: {}',
  'бит всего: {}, на букву: {}': 'bits in all: {}, per letter: {}', 'энтропия: {}': 'entropy: {}',
  'Разровнять': 'Level out', 'Спрашивать': 'Ask', 'Открывать': 'Open', 'Получать': 'Receive',
  'Новое распределение': 'A new distribution', 'Другое сообщение': 'Another message', 'Другие случайные буквы с теми же вероятностями': 'Other random letters with the same probabilities',

  'распределение: вероятности исходов, в сумме 1': 'a distribution: probabilities of the outcomes that add up to 1',
  'распределение со слайдером': 'a distribution with a slider', 'двоичный логарифм': 'the binary logarithm',
  'сколько бит несёт исход с такой вероятностью: log2(1/0.25)': 'how many bits an outcome of this probability carries: log2(1/0.25)',
  'энтропия распределения; энтропия монеты с вероятностями a и 1 − a': 'the entropy of a distribution; the entropy of a coin with the probabilities a and 1 − a',
  'график: x от 0 до 1': 'a graph: x from 0 to 1',
  'столбики: ширина — вероятность, высота — биты, площадь — энтропия. Границы таскаются': 'columns: the width is a probability, the height is bits, the area is the entropy. The borders can be dragged',
  'поиск числа 37 среди ста; третье число — какую долю отрезает вопрос': 'the search for 37 among a hundred numbers; the third number is the share that a question cuts off',
  'ключ в одном из 32 ящиков: 24 пустых, в следующем ключ': 'a key in one of 32 boxes: 24 were empty, the next one has it',
  'точка на кривой log2(1/a)': 'a point on the curve log2(1/a)', 'точка на кривой энтропии монеты': 'a point on the curve of the entropy of a coin',
  'сообщение из ста букв: биты каждой и среднее': 'a message of a hundred letters: the bits of each and the mean',
  'Синее — биты, без которых не обойтись. Под столбиками дерево самых выгодных вопросов.': 'Blue is the bits that cannot be avoided. Under the columns is the tree of the best questions.',

  'Четыре исхода': 'Four outcomes', 'Тащи границы столбиков. Площадь — энтропия, внизу самые выгодные вопросы.': 'Drag the borders of the columns. The area is the entropy, the best questions are below.',
  'Угадать число': 'Guess the number', 'Двигай число и место разреза. Бит всегда поровну, а вопросов разное число.': 'Move the number and the cut. The bits are always the same, the number of questions is not.',
  'Ключ в ящике': 'A key in a box', 'Пустой ящик почти ничего не говорит. Двигай k.': 'An empty box says almost nothing. Move k.',
  'Монета': 'A coin', 'Больше всего неизвестности у честной монеты.': 'A fair coin is the most uncertain one.',
  'Длинное сообщение': 'A long message', 'Нажми «Получать»: среднее число бит на букву приходит к энтропии.': 'Press “Receive”: the mean number of bits per letter comes to the entropy.',
});
