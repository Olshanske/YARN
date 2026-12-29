const get = (id) => document.getElementById(id);
const html = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  );
const original = '<!doctype html>\n' + document.documentElement.outerHTML;
const seed = JSON.parse(get('seed').textContent);
const demoCSV = seed.demo;
let current,
  stats,
  busy = false;
const lanes = {
  urgent: 'Уже используют',
  ask: 'Нужно уточнить',
  human: 'Сверить с человеком',
  draft: 'Черновик',
};
const changes = { added: 'Новая', changed: 'Изменилась', same: 'Без изменений' };
function save(file, content, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = file;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function show() {
  const q = get('find').value.trim().toLowerCase();
  const columns = Object.fromEntries(Object.keys(lanes).map((k) => [k, []]));
  for (const [i, row] of current.rows.entries()) {
    if (!Object.values(row).some((x) => x.toLowerCase().includes(q))) continue;
    const c = stats.cards[i],
      questionsList = c.checks.map((k) => questions[k]);
    const hint =
      questionsList.shift() ??
      (c.queue === 'human'
        ? 'Сверить полномочия и подтверждение.'
        : 'Оставить для внутренней пробы.');
    const data = [
      ['Действие', row.next_use],
      ['Кто решает', row.owner],
      ['Граница', row.stop_before],
      ['Основание', row.evidence],
      ['Версия', row.version],
      ['Проверка', row.validation],
      ['Используют', row.reliance],
    ];
    columns[c.queue].push(
      '<article class="card"><div class="spread"><code>' +
        html(row.id) +
        '</code><span class="badge">' +
        html(row.risk) +
        '</span></div><h3>' +
        html(row.title) +
        '</h3><div class="minor">' +
        html(row.status) +
        ' · ' +
        changes[c.delta] +
        '</div><p class="q">' +
        html(hint) +
        '</p>' +
        (c.fields.length ? '<p>Изменено · ' + html(c.fields.join(', ')) + '</p>' : '') +
        '<details><summary>Проверить передачу</summary>' +
        data
          .map(
            ([label, value]) =>
              '<p><b>' + label + '</b><br>' + html(value || 'Не указано') + '</p>',
          )
          .join('') +
        questionsList.map((x) => '<p class="q">' + html(x) + '</p>').join('') +
        '</details></article>',
    );
  }
  get('lanes').innerHTML = Object.entries(lanes)
    .map(
      ([k, label]) =>
        '<section class="lane ' +
        k +
        '"><b>' +
        label +
        '<span>' +
        columns[k].length +
        '</span></b>' +
        (columns[k].join('') || '<small class="empty">Нет задач</small>') +
        '</section>',
    )
    .join('');
  get('absent').textContent = stats.absent.length
    ? 'В новом снимке отсутствуют · ' + stats.absent.join(', ') + '. Проверьте полноту выгрузки.'
    : '';
}
function display(s, r, message = '') {
  current = s;
  stats = r;
  get('find').value = '';
  const demo = current.project === 'demo',
    c = stats.counts;
  get('scope').textContent =
    (demo ? 'Учебные данные' : 'Проект · ' + current.project) +
    '  /  Задач · ' +
    current.rows.length;
  get('next').textContent =
    demo && current.id === demoCSV.id ? 'Показать изменения' : 'К исходному примеру';
  get('info').textContent =
    message ||
    (stats.base
      ? 'Новых ' +
        c.added +
        ' · изменено ' +
        c.changed +
        ' · без изменений ' +
        c.same +
        ' · отсутствует ' +
        c.absent +
        '. Система-источник не изменена.'
      : demo
        ? 'Демо на вымышленных задачах. Откройте карточку или посмотрите, что изменится при обновлении макета.'
        : 'Снимок загружен. Согласования остаются за людьми.');
  get('hash').textContent = 'Версия правил · ' + policy + ' · SHA-256 снимка · ' + current.id;
  get('project').value = demo ? '' : current.project;
  show();
}
function guard(fn) {
  return async () => {
    if (busy) return;
    busy = true;
    get('error').hidden = true;
    try {
      await fn();
    } catch (e) {
      get('error').hidden = false;
      get('error').textContent = (e.code || 'E_READ') + ' · ' + e.message;
    } finally {
      busy = false;
    }
  };
}
const btn = (id, fn) => (get(id).onclick = guard(fn));
await guard(async () => {
  const base = await selfTest(demoCSV.first);
  expect(base.id === demoCSV.id, 'E_SELFTEST', 'Build identity failed.');
  if (seed.now) {
    await validateSnapshot(seed.now, seed.now.project);
    validateReport(seed.now, seed.report);
    display(seed.now, seed.report);
  } else display(base, analyze(base));
  get('find').oninput = show;
  btn('load', () => {
    get('custom').hidden = !get('custom').hidden;
  });
  btn('next', async () => {
    if (
      current.project !== 'demo' &&
      !confirm('Заменить текущую доску учебным примером? Сохраните HTML для продолжения работы.')
    )
      return;
    if (current.id === base.id) {
      const next = await snapshot('demo', readRows(demoCSV.second, 'csv'));
      display(next, analyze(next, base));
    } else display(base, analyze(base));
    get('custom').hidden = true;
  });
  btn('build', async () => {
    const project = projectName(get('project').value.trim());
    expect(project !== 'demo', 'E_PROJECT', 'Код demo зарезервирован.');
    const file = get('source').files[0];
    expect(file && file.size <= 1500000, 'E_SOURCE', 'Выберите файл до 1,5 МБ.');
    const mapping = get('mapping').value.trim();
    expect(
      new TextEncoder().encode(mapping).length <= 1500000,
      'E_SIZE',
      'Файл сопоставления слишком большой.',
    );
    const map = strictParse(mapping || '{}');
    const next = await snapshot(
      project,
      readRows(unpack(await file.arrayBuffer()), file.name.split('.').pop().toLowerCase(), map),
    );
    const prior = current.project === project ? current : null;
    if (
      !prior &&
      current.project !== 'demo' &&
      !confirm('Начать новый проект? Предыдущую доску можно сохранить в HTML.')
    )
      return;
    if (next.id === current.id) display(current, stats, 'Тот же снимок. Дубликатов нет.');
    else display(next, analyze(next, prior, prior ? stats.holds : []));
    get('source').value = '';
    get('mapping').value = '';
    get('custom').hidden = true;
  });
  btn('lab', () => save('shadow-lab.json', json(current.rows.map(labRow))));
  btn('report', () => save('report.json', json(stats)));
  btn('plan', () => save('migration-proposal.json', json(proposal(current, stats))));
  btn('offline', () => {
    const safe = json({ demo: demoCSV, now: current, report: stats }).replace(/</g, '\\u003c');
    const updated = original.replace(
      /(<script type="application\/json" id="seed">)[\s\S]*?(<\/script>)/,
      (_, a, b) => a + safe + b,
    );
    save('YARN-' + current.project + '.html', updated, 'text/html');
  });
})();
