import { inspect, template } from './core.mjs';
export const roster = ['Лея', 'Иво', 'Ася', 'Тим', 'Зоя', 'Лев', 'Майя', 'Рен', 'Мира', 'Ян'];
// Fictional work. No names here are invitations or account identifiers.
const cases = [
  [
    'studio',
    'Дизайн-студия',
    10,
    'Афиша фестиваля',
    'Цифра 40% в рекламе',
    'Три направления стиля',
    'Текст приглашения',
    'Согласование тиража',
    'Карта площадки',
    'Анимация логотипа',
    'Смета для клиента',
    'Адаптация для сторис',
    'Превью билета',
    'Шрифтовая пара',
    'Рассылка партнёрам',
  ],
  [
    'founders',
    'Два фаундера',
    2,
    'Демо для инвестора',
    'Обещание в тарифе',
    'Варианты названия',
    'План интервью',
    'Условия договора',
  ],
  [
    'campaign',
    'Маркетинг',
    7,
    'Медиаплан',
    'Охват в презентации',
    'Идеи слогана',
    'Разметка ссылок',
    'Запуск бюджета',
  ],
  [
    'product',
    'Продукт',
    14,
    'Прототип оплаты',
    'Метрика удержания',
    'Варианты навигации',
    'Протокол исследования',
    'Изменение тарифа',
  ],
  [
    'dev',
    'Разработка',
    18,
    'Экспорт данных',
    'Инструкция по обновлению',
    'Прототип виджета',
    'Описание релиза',
    'Миграция базы',
  ],
  [
    'education',
    'Образование',
    9,
    'Задание курса',
    'Ссылка на исследование',
    'Идеи для семинара',
    'Памятка группы',
    'Итоговые оценки',
  ],
  [
    'editorial',
    'Редакция',
    5,
    'Интервью',
    'Цитата для обложки',
    'Черновые заголовки',
    'Календарь выпуска',
    'Публикация расследования',
  ],
  [
    'shop',
    'Интернет-магазин',
    22,
    'Карточка товара',
    'Скидка на баннере',
    'Фон каталога',
    'Описание цвета',
    'Массовое обновление цен',
  ],
  [
    'consulting',
    'Консалтинг',
    12,
    'Презентация проекта',
    'Прогноз выручки',
    'Эскиз диаграммы',
    'Повестка звонка',
    'Подписание заключения',
  ],
  [
    'operations',
    'Операции',
    65,
    'График смен',
    'Отчёт руководству',
    'Идеи по логистике',
    'Сводка заказов',
    'Изменение лимитов',
  ],
];
export const scenarios = cases.map(([code, label, size, ...titles]) => ({
  code,
  label,
  size,
  titles,
}));
const uses = [
  'Показать рабочей группе',
  'Сверить факт внутри команды',
  'Обсудить лично',
  'Обсудить с коллегой',
  'Сверить финальные условия',
];
const limits = [
  'До передачи подрядчику',
  'До публикации',
  'До передачи другим',
  'До рассылки',
  'До обязательств перед третьими лицами',
];
const proof = [
  'Сверено с брифом v1',
  '',
  '',
  'Самопроверка по чек-листу',
  'Проверено инициатором',
];
function quoted(s) {
  return '"' + s.replaceAll('"', '""') + '"';
}
export function samples(code, stage = 0, forImport = false) {
  const sc = scenarios.find((x) => x.code === code);
  if (!sc) throw Error('Unknown fixture');
  const lines = [
    forImport
      ? ['Task Name', 'Status', 'Description']
      : ['Task ID', 'Task Name', 'Status', 'Assignees', 'Task Content'],
  ];
  sc.titles.forEach((title, i) => {
    if (stage === 2 && i === 2) return;
    const id = 'S' + String(i + 1).padStart(2, '0'),
      who = roster[i % Math.min(sc.size, 10)];
    const status = ['in progress', 'complete', 'to do', 'in progress', 'in progress'][i % 5];
    const note =
      i === 0 && stage === 2
        ? code === 'studio'
          ? 'Версия 2. Запросили отправку макета в типографию.'
          : 'Версия 2. Теперь запрошена внешняя передача.'
        : 'Версия 1. ' +
          [
            'Готово для внутренней встречи.',
            'Материал уже используют. Основание нужно уточнить.',
            'Рабочая идея.',
            'Требуется самопроверка.',
            'Проверьте полномочия до принятия решения.',
          ][i % 5];
    lines.push(
      forImport
        ? ['[' + id + '] ' + title, status, who + ' · ' + note]
        : [id, title, status, '[' + who + ']', note],
    );
  });
  if (stage === 2) lines.push(['S99', 'Новая задача без брифа', 'to do', '', 'Без контекста']);
  return lines.map((row) => row.map(quoted).join(',')).join('\n') + '\n';
}
export async function example(code, stage) {
  const first = await inspect(code, samples(code));
  const answers = template(first);
  answers.budget = 60;
  if (stage !== 0)
    answers.records.forEach((r, i) => {
      const k = i % 5;
      const n = Math.min(10, scenarios.find((s) => s.code === code).size);
      Object.assign(r, {
        risk: ['R2', 'R2', 'R0', 'R1', 'R3'][k],
        reliance: k === 1 ? 'yes' : 'no',
        owner: k === 1 || k === 2 ? '' : roster[(i + 1) % n],
        next_use: uses[k],
        stop_before: limits[k],
        validation: ['domain', 'unknown', 'unknown', 'self', 'domain'][k],
        evidence: proof[k],
        reviewer: k === 0 ? roster[(i + 1) % n] : '',
        minutes: [10, 15, null, 5, 20][k],
      });
      if (code === 'studio' && i === 0)
        Object.assign(r, {
          next_use: 'Показать организаторам на встрече',
          stop_before: 'До передачи файла в типографию',
          evidence: 'Иво сверил афишу с брифом v1',
        });
    });
  const source = stage === 2 ? await inspect(code, samples(code, 2)) : first;
  return { source, answers, fixture: { code, stage } };
}
