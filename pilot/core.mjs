import {
  csv,
  strictParse,
  projectName,
  readRows,
  analyze,
  expect,
  json,
  digest,
  questions,
} from '../src/engine.mjs';
export const method = 'yarn/0.4-pilot';
export const prompts = {
  ...questions,
  revision: 'Снимок изменился. Проверьте прежние ответы заново.',
  separation: 'Нужен независимый проверяющий, отличный от исполнителя и принимающего решение.',
  reviewer: 'Кто проверил работу?',
  context: 'Проверьте, о каком результате идёт речь.',
};
const fields = [
  'owner',
  'risk',
  'reliance',
  'next_use',
  'stop_before',
  'evidence',
  'validation',
  'reviewer',
  'minutes',
];
const columnNames = {
  id: ['id', 'task id', 'issue key', 'key', 'код', 'ид'],
  title: ['title', 'task name', 'name', 'summary', 'задача', 'название'],
  status: ['status', 'state', 'статус'],
  assignee: ['assignee', 'assignees', 'исполнитель'],
  version: ['version', 'версия', 'date updated', 'updated at'],
  description: ['description', 'task content', 'описание'],
};
const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const object = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const valid = (ok) =>
  expect(ok, 'E_ANSWERS', 'Check project, record IDs, field types and the answer template.');
function textValue(s, limit = 500) {
  valid(
    typeof s === 'string' &&
      s.length <= limit &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069\uD800-\uDFFF]/u.test(s),
  );
  return s.trim().normalize('NFC');
}
export async function inspect(project, content, format = 'csv', map = {}) {
  projectName(project);
  expect(['csv', 'tsv', 'json'].includes(format), 'E_FORMAT', 'Use CSV, TSV or JSON.');
  expect(
    new TextEncoder().encode(content).length <= 1500000,
    'E_SIZE',
    'Maximum size is 1.5 MB.',
  );
  content = content.replace(/^\uFEFF/, '');
  const input =
    format === 'json' ? strictParse(content) : csv(content, format === 'csv' ? ',' : '\t');
  expect(
    Array.isArray(input) && input.length > 0 && input.length <= 500 && input.every(object),
    'E_COUNT',
    'Use 1–500 complete records.',
  );
  const headers = [...new Set(input.flatMap((o) => Object.keys(o)))].sort(order);
  expect(
    headers.length <= 256 &&
      object(map) &&
      Object.entries(map).every(([k, v]) => headers.includes(k) && Object.hasOwn(columnNames, v)),
    'E_MAP',
    'Check source names and mapping targets.',
  );
  const mapping = {};
  for (const [key, labels] of Object.entries(columnNames)) {
    const explicit = headers.filter((h) => Object.hasOwn(map, h) && map[h] === key);
    const hits = explicit.length
      ? explicit
      : headers.filter((h) => !Object.hasOwn(map, h) && labels.includes(h.trim().toLowerCase()));
    expect(
      hits.length <= 1,
      'E_COLUMNS',
      'Choose exactly one source header for ' + key + ' in a mapping file.',
    );
    if (hits.length) {
      textValue(hits[0], 160);
      mapping[key] = hits[0];
    }
  }
  expect(
    mapping.id && mapping.title && mapping.status,
    'E_REQUIRED',
    'Include a stable Task ID, Task Name and Status or supply a mapping.',
  );
  const pick = (o, k) => (mapping[k] && Object.hasOwn(o, mapping[k]) ? o[mapping[k]] : '');
  const meta = new Map();
  const rows = readRows(
    json(
      input.map((o) => {
        const id = pick(o, 'id');
        const extra = {
          assignee: textValue(pick(o, 'assignee') ?? '').replace(/^\[(.*)\]$/, '$1'),
          version: textValue(pick(o, 'version') ?? ''),
          description: pick(o, 'description') ?? '',
        };
        expect(typeof extra.description === 'string', 'E_TYPE', 'Use a text description.');
        meta.set(String(id).trim().normalize('NFC'), extra);
        return { id, title: pick(o, 'title'), status: pick(o, 'status') };
      }),
    ),
    'json',
  );
  const items = await Promise.all(
    rows.map(async ({ id, title, status }) => {
      const { assignee, version, description } = meta.get(id);
      const item = { id, title, status, assignee, version, context: await digest(description) };
      return { ...item, ref: await digest(json([method, project, item])) };
    }),
  );
  return { project, mapping, ignored: headers.length - Object.keys(mapping).length, items };
}
export function blank(item) {
  return {
    id: item.id,
    ref: item.ref,
    owner: '',
    risk: '?',
    reliance: 'unknown',
    next_use: '',
    stop_before: '',
    evidence: '',
    validation: 'unknown',
    reviewer: '',
    minutes: null,
  };
}
export function template(source) {
  return { project: source.project, budget: null, records: source.items.map(blank) };
}
export function bind(source, answers) {
  valid(
    object(answers) &&
      answers.project === source.project &&
      Object.keys(answers).every((k) => ['project', 'budget', 'records'].includes(k)),
  );
  valid(
    answers.budget === null ||
      (Number.isInteger(answers.budget) && answers.budget >= 0 && answers.budget <= 10080),
  );
  valid(Array.isArray(answers.records) && answers.records.length <= 500);
  const byId = new Map();
  for (const row of answers.records) {
    valid(
      object(row) &&
        typeof row.id === 'string' &&
        typeof row.ref === 'string' &&
        /^[a-f0-9]{64}$/.test(row.ref) &&
        !byId.has(row.id),
    );
    valid(Object.keys(row).every((k) => ['id', 'ref', ...fields].includes(k)));
    const clean = { id: textValue(row.id), ref: row.ref };
    valid(clean.id === row.id && !!clean.id);
    for (const key of fields) {
      if (key === 'minutes') {
        valid(
          row.minutes === null ||
            (Number.isInteger(row.minutes) && row.minutes >= 1 && row.minutes <= 1440),
        );
        clean.minutes = row.minutes;
      } else clean[key] = textValue(row[key]);
    }
    valid(
      ['?', 'R0', 'R1', 'R2', 'R3'].includes(clean.risk) &&
        ['yes', 'no', 'unknown'].includes(clean.reliance) &&
        ['unknown', 'self', 'domain', 'independent'].includes(clean.validation),
    );
    byId.set(row.id, clean);
  }
  const changed = [],
    added = [],
    priorUse = [];
  const records = source.items.map((item) => {
    const prior = byId.get(item.id);
    byId.delete(item.id);
    if (!prior) {
      added.push(item.id);
      return blank(item);
    }
    if (prior.ref !== item.ref) {
      changed.push(item.id);
      if (prior.reliance === 'yes') priorUse.push(item.id);
      return blank(item);
    }
    return prior;
  });
  return {
    answers: { project: source.project, budget: answers.budget, records },
    changed,
    added,
    priorUse,
    absent: [...byId.keys()].sort(order),
  };
}
export function assess(source, answers) {
  const bound = bind(source, answers);
  const decisions = bound.answers;
  const rows = readRows(
    json(source.items.map((item, i) => ({ ...item, ...decisions.records[i] }))),
    'json',
  );
  const plan = analyze({ project: source.project, policy: method, rows }, null, bound.changed);
  const queues = { urgent: 0, ask: 0, human: 0, draft: 0 };
  const workload = { budget: decisions.budget, known: 0, unknown: 0, over: null };
  const equal = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const cards = plan.cards.map((c, i) => {
    const item = source.items[i],
      r = decisions.records[i];
    const checks = [...c.checks];
    if (['R2', 'R3'].includes(r.risk) && !r.reviewer) checks.push('reviewer');
    if (
      r.risk === 'R3' &&
      (!item.assignee ||
        !r.reviewer ||
        equal(r.owner, r.reviewer) ||
        item.assignee.split(/[,;|]/).some((s) => equal(s, r.reviewer)))
    )
      checks.push('separation');
    const queue = checks.length
      ? r.reliance === 'yes' || bound.priorUse.includes(item.id)
        ? 'urgent'
        : 'ask'
      : c.queue;
    queues[queue]++;
    if (queue !== 'draft') {
      if (r.minutes === null) workload.unknown++;
      else workload.known += r.minutes;
    }
    return {
      id: c.id,
      status: item.status,
      priorUse: bound.priorUse.includes(item.id),
      queue,
      checks,
      nextQuestion: checks[0] ? prompts[checks[0]] : null,
      approval: null,
    };
  });
  if (workload.budget !== null)
    workload.over = workload.known > workload.budget ? true : workload.unknown ? null : false;
  const profile = {
    columns: source.mapping,
    ignored: source.ignored,
    assignees: [...new Set(source.items.map((x) => x.assignee).filter(Boolean))].sort(order),
    statuses: [...new Set(source.items.map((x) => x.status))].sort(order),
    unresolved: [],
  };
  for (const key of Object.keys(prompts)) {
    const ids = cards.filter((c) => c.checks.includes(key)).map((c) => c.id);
    if (ids.length) profile.unresolved.push({ key, question: prompts[key], ids });
  }
  return {
    method,
    profile,
    project: source.project,
    mode: 'shadow',
    liveWrites: false,
    modelCalls: 0,
    actions: [],
    queues,
    workload,
    cards,
    changed: bound.changed,
    absent: bound.absent,
    added: bound.added,
    answers: decisions,
  };
}
