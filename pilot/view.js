const el = (id) => document.getElementById(id);
const labels = {
  urgent: 'Уже используют',
  ask: 'Уточнить',
  human: 'Решение человека',
  draft: 'Личная проба',
};
const node = (tag, text, cls = '') => {
  const x = document.createElement(tag);
  x.textContent = text;
  x.className = cls;
  return x;
};
const saveFile = (name, value, type = 'application/json') => {
  const a = node('a', '');
  a.href = URL.createObjectURL(new Blob([value], { type: type + ';charset=utf-8' }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
let state,
  report,
  filter = '',
  dirty = false,
  active = -1,
  busy = false;
const warn = (e) => {
  el('error').hidden = false;
  el('error').textContent = (e.code || 'E_FILE') + ' · ' + e.message;
};
const switchView = async (fn) => {
  if (busy) return;
  if (dirty && !confirm('Несохранённые ответы будут заменены. Продолжить?')) {
    el('company').value = state.fixture?.code || '';
    return;
  }
  busy = true;
  try {
    const fresh = await fn();
    assess(fresh.source, fresh.answers);
    state = fresh;
    dirty = false;
    filter = '';
    el('find').value = '';
    el('importer').hidden = true;
    el('company').value = state.fixture?.code || '';
    el('result').textContent = '';
    el('error').hidden = true;
    el('slug').value = state.fixture ? 'team' : state.source.project;
    draw();
  } catch (e) {
    warn(e);
  } finally {
    busy = false;
  }
};
const menu = el('company');
menu.add(new Option('Своя выгрузка', ''));
for (const sc of scenarios) menu.add(new Option(sc.label + ' · ' + sc.size, sc.code));
menu.onchange = () => {
  const v = menu.value;
  if (v) switchView(() => example(v, 0));
  else {
    el('importer').hidden = false;
    menu.value = state.fixture?.code || '';
  }
};
el('open').onclick = () => {
  el('importer').hidden = !el('importer').hidden;
};
el('cancel').onclick = () => {
  el('importer').hidden = true;
};
async function readFile(file) {
  expect(file && file.size <= 1500000, 'E_FILE', 'Выберите файл до 1,5 МБ.');
  return unpack(await file.arrayBuffer());
}
el('load').onclick = () =>
  switchView(async () => {
    const file = el('file').files[0],
      prior = el('prior').files[0],
      slug = el('slug').value.trim();
    const source = await inspect(
      slug,
      await readFile(file),
      file.name.split('.').pop().toLowerCase(),
      strictParse(el('mapping').value.trim() || '{}'),
    );
    const answers = prior
      ? strictParse(await readFile(prior))
      : !state.fixture && slug === state.source.project
        ? state.answers
        : template(source);
    assess(source, answers);
    for (const id of ['file', 'prior', 'mapping']) el(id).value = '';
    return { source, answers, fixture: null };
  });
el('csv').onclick = () =>
  saveFile('ClickUp-YARN.csv', samples(state.fixture.code, 0, true), 'text/csv');
el('budget').onchange = () => {
  const b = el('budget');
  if (!b.checkValidity()) {
    b.reportValidity();
    b.value = state.answers.budget ?? '';
    return;
  }
  state.answers.budget = b.value === '' ? null : Number(b.value);
  dirty = true;
  draw();
};
el('save').onclick = () => {
  saveFile('YARN-' + state.source.project + '-answers.json', json(state.answers));
  el('result').textContent = 'Сохраните файл в приватной папке.';
};
el('report').onclick = () =>
  saveFile('YARN-' + state.source.project + '-report.json', json(report));
function draw() {
  const { source, fixture } = state;
  report = assess(source, state.answers);
  el('scope').textContent = fixture
    ? scenarios.find((s) => s.code === fixture.code).label
    : 'Проект · ' + source.project;
  el('subtitle').textContent =
    source.items.length +
    ' задач · ' +
    (fixture ? 'вымышленные данные' : 'локальная копия') +
    ' · исходная система без изменений';
  el('stages').hidden = !fixture;
  if (fixture) {
    el('steps').replaceChildren();
    ['1. Выгрузка', '2. Ответы команды', '3. Новая версия'].forEach((label, i) => {
      const b = node('button', label, i === fixture.stage ? 'active' : '');
      b.setAttribute('aria-pressed', String(i === fixture.stage));
      b.onclick = () => switchView(() => example(fixture.code, i));
      el('steps').append(b);
    });
    el('story').textContent = [
      'Это обычная выгрузка. Откройте задачу и заполните ответы сами или посмотрите пример на шаге 2. Исполнитель может не иметь права принимать решение.',
      'Подставлены вымышленные ответы. Сравните S01 и S02. Первую работу проверили для внутреннего показа, вторую уже используют без основания. Каждый шаг заново загружает свой пример.',
      fixture.code === 'studio'
        ? 'Афишу S01 запросили в печать. Старые ответы относились к внутреннему показу. S03 пропала из выгрузки, S99 появилась.'
        : 'У S01 изменилось назначение. Прежние ответы отложены. S03 пропала из выгрузки, S99 появилась.',
    ][fixture.stage];
  }
  el('counts').replaceChildren();
  for (const [k, label] of Object.entries(labels)) {
    const b = node('button', '', filter === k ? 'active' : '');
    b.append(node('b', report.queues[k]), node('span', label));
    b.setAttribute('aria-pressed', String(filter === k));
    b.onclick = () => {
      filter = filter === k ? '' : k;
      draw();
    };
    el('counts').append(b);
  }
  const w = report.workload;
  el('budget').value = w.budget ?? '';
  el('time').className = w.over ? 'note warn' : 'note';
  el('time').textContent =
    'Оценка · ' +
    (w.unknown ? 'от ' : '') +
    w.known +
    ' мин' +
    (w.over ? ' · сверх бюджета ' + (w.known - w.budget) + ' мин' : '') +
    (w.unknown ? ' · без оценки ' + w.unknown : '');
  el('profile').textContent = Object.entries(source.mapping)
    .map(([k, v]) => v + ' → ' + k)
    .join(' · ');
  el('questions').replaceChildren(
    ...report.profile.unresolved.map((q) => node('p', q.question + ' · ' + q.ids.length)),
  );
  el('meta').textContent =
    'Распознано полей · ' +
    Object.keys(source.mapping).length +
    '   /   Пропущено · ' +
    source.ignored +
    '   /   Требуют повторной сверки · ' +
    report.changed.length +
    '   /   Нет в снимке · ' +
    (report.absent.join(', ') || '0') +
    '   /   Новые ID · ' +
    report.added.length;
  list();
}
function list() {
  const t = el('table');
  t.replaceChildren();
  const h = node('div', '', 'line head');
  for (const label of [
    'Результат и исполнитель',
    'Исходный статус',
    'Решение за',
    'Следующий шаг',
    '',
  ])
    h.append(node('span', label));
  t.append(h);
  const query = el('find').value.trim().toLowerCase();
  let count = 0;
  report.cards.forEach((card, i) => {
    const task = state.source.items[i],
      a = report.answers.records[i];
    if (
      (filter && card.queue !== filter) ||
      ![task.title, task.id, task.assignee, task.status, a.owner]
        .join(' ')
        .toLowerCase()
        .includes(query)
    )
      return;
    count++;
    const b = node('button', '', 'line'),
      name = node('b', task.title);
    name.append(node('em', task.id + ' · ' + (task.assignee || 'Исполнитель неизвестен')));
    const next = node('span', labels[card.queue], card.queue);
    next.append(node('em', card.nextQuestion || a.next_use || 'Только личная проба'));
    b.append(
      name,
      node('span', task.status),
      node('span', a.owner || '—'),
      next,
      node('span', '→'),
    );
    b.onclick = () => edit(i);
    t.append(b);
  });
  el('heading').textContent = (filter ? labels[filter] : 'Все задачи') + ' · ' + count;
  if (!count) t.append(node('p', 'Нет совпадений', 'note'));
}
el('find').oninput = list;
el('all').onclick = () => {
  filter = '';
  el('find').value = '';
  draw();
};
const form = el('edit');
const options = {
  risk: ['?', 'R0', 'R1', 'R2', 'R3'],
  reliance: ['unknown', 'yes', 'no'],
  validation: ['unknown', 'self', 'domain', 'independent'],
};
const translations = {
  unknown: 'Неизвестно',
  yes: 'Да',
  no: 'Нет',
  self: 'Самопроверка',
  domain: 'Специалист',
  independent: 'Независимая проверка и принятие',
  '?': 'Неизвестно',
};
const captions = {
  owner: 'A · Кто принимает решение?',
  reliance: 'На результат уже полагаются?',
  risk: 'R · Риск следующего действия',
  validation: 'Как уже проверили?',
  reviewer: 'Кто проверил?',
  evidence: 'Что это подтверждает?',
  next_use: 'N · Следующее действие',
  stop_before: 'Где остановиться?',
  minutes: 'Оценка оставшейся проверки, мин',
};
function edit(i) {
  active = i;
  const task = state.source.items[i],
    r = report.answers.records[i];
  el('task').textContent = 'Y · ' + task.title;
  el('who').textContent =
    task.id + ' · ' + task.status + ' · Исполнитель ' + (task.assignee || 'не указан');
  el('inputs').replaceChildren();
  el('invalid').textContent = '';
  for (const [k, caption] of Object.entries(captions)) {
    const label = node('label', caption),
      input = node(options[k] ? 'select' : 'input', '');
    input.name = k;
    if (options[k])
      for (const opt of options[k]) input.add(new Option(translations[opt] || opt, opt));
    if (k === 'minutes') {
      input.type = 'number';
      input.min = 1;
      input.max = 1440;
    } else if (!options[k]) input.maxLength = 500;
    input.value = r[k] ?? '';
    label.append(input);
    el('inputs').append(label);
  }
  update();
  el('modal').showModal();
}
function values() {
  const row = blank(state.source.items[active]);
  for (const [k, v] of new FormData(form)) row[k] = k === 'minutes' ? (v ? Number(v) : null) : v;
  return row;
}
function update() {
  const v = values();
  el('matrix').textContent =
    'Черновик передачи. ' +
    state.source.items[active].title +
    ' · Решает ' +
    (v.owner || 'неизвестно') +
    ' · Риск ' +
    v.risk +
    ' · Основание — ' +
    (v.evidence || 'не указано') +
    ' · Дальше — ' +
    (v.next_use || 'уточнить') +
    ' · Граница — ' +
    (v.stop_before || 'уточнить') +
    '.';
  const checks = report.cards[active].checks;
  el('why').textContent = checks.length
    ? 'При открытии карточки · ' + checks.map((k) => prompts[k]).join(' ')
    : 'Проверьте границы перед следующим действием. Автоматического разрешения нет.';
}
form.oninput = (e) => {
  if (['next_use', 'stop_before', 'owner', 'risk', 'reviewer'].includes(e.target.name)) {
    form.elements.namedItem('validation').value = 'unknown';
    form.elements.namedItem('evidence').value = '';
    el('invalid').textContent =
      'Условия изменены. Подтвердите проверку заново, если она применима.';
  }
  update();
};
el('close').onclick = () => el('modal').close();
el('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(el('matrix').textContent);
    el('invalid').textContent = 'Скопировано';
  } catch {
    el('invalid').textContent = 'Выделите текст выше и скопируйте вручную.';
  }
};
form.onsubmit = (e) => {
  e.preventDefault();
  try {
    const row = values(),
      a = structuredClone(state.answers);
    const previous = a.records.find((x) => x.id === row.id);
    if (previous && previous.ref !== row.ref && row.reliance === 'unknown')
      throw Error('После изменения версии уточните, используют ли результат.');
    a.records = a.records.filter((x) => x.id !== row.id);
    a.records.push(row);
    expect(
      a.records.length <= 500 && new TextEncoder().encode(json(a)).length <= 1500000,
      'E_SIZE',
      'Разделите выгрузку на меньшие проекты.',
    );
    assess(state.source, a);
    state.answers = a;
    dirty = true;
    draw();
    el('modal').close();
    el('result').textContent = 'Ответы обновлены в этой вкладке. Для продолжения скачайте JSON.';
  } catch (err) {
    el('invalid').textContent = err.message;
  }
};
await switchView(async () => strictParse(el('seed').textContent));
