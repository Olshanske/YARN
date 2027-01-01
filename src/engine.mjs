// Shared by the terminal and the offline HTML. No file or network capabilities.
export const policy = 'yarn/1:framework/0.3';
export const names = [
  'id',
  'title',
  'status',
  'owner',
  'risk',
  'reliance',
  'evidence',
  'validation',
  'next_use',
  'stop_before',
  'version',
];
const aliases = new Map(
  Object.entries({
    ид: 'id',
    код: 'id',
    key: 'id',
    identifier: 'id',
    'issue key': 'id',
    'task id': 'id',
    название: 'title',
    задача: 'title',
    summary: 'title',
    name: 'title',
    статус: 'status',
    state: 'status',
    риск: 'risk',
    'владелец решения': 'owner',
    'decision owner': 'owner',
    использование: 'reliance',
    проверка: 'validation',
    подтверждение: 'evidence',
    разрешено: 'next_use',
    граница: 'stop_before',
    версия: 'version',
  }),
);
export function expect(ok, code, hint) {
  if (!ok) throw Object.assign(new Error(hint), { code });
}
export function projectName(s) {
  expect(
    typeof s === 'string' &&
      /^[a-z][a-z0-9-]{0,47}$/.test(s) &&
      !/^(con|prn|nul|aux|com[0-9]|lpt[0-9])$/.test(s),
    'E_PROJECT',
    'Use a short lowercase project slug.',
  );
  return s;
}
export function unpack(bytes) {
  expect(bytes.byteLength <= 1500000, 'E_SIZE', 'Maximum input is 1,500,000 bytes.');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    expect(false, 'E_ENCODING', 'Use a UTF-8 export.');
  }
}
export const json = (x) => JSON.stringify(x) + '\n';
export async function digest(text) {
  expect(
    globalThis.crypto?.subtle,
    'E_RUNTIME',
    'Use Node 22, 24 or 26, or a browser with Web Crypto.',
  );
  const result = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(result), (n) => n.toString(16).padStart(2, '0')).join('');
}
export function strictParse(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    expect(false, 'E_JSON', 'Check the JSON syntax.');
  }
  // JSON.parse accepts duplicate keys. Require them to be distinct even after unescaping.
  const stack = [];
  for (const token of text.matchAll(/"(?:\\.|[^"\\])*"\s*:?|[{}]/g)) {
    const t = token[0];
    if (t === '{') stack.push(new Set());
    else if (t === '}') stack.pop();
    else if (t.endsWith(':')) {
      const key = JSON.parse(t.slice(0, -1));
      expect(!stack.at(-1).has(key), 'E_COLUMNS', 'Duplicate JSON key.');
      stack.at(-1).add(key);
    }
  }
  return parsed;
}
export function csv(text, sep) {
  const rows = [];
  let row = [],
    cell = '',
    quoted = false,
    closed = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n';
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
        closed = true;
      } else cell += c;
    } else if (c === sep || c === '\n' || c === '\r') {
      row.push(cell);
      cell = '';
      closed = false;
      expect(row.length <= 256, 'E_COLUMNS', 'Limit to 256 columns.');
      if (c !== sep) {
        if (row.some((x) => x.trim())) rows.push(row);
        row = [];
        if (c === '\r' && text[i + 1] === '\n') i++;
        expect(rows.length <= 501, 'E_COUNT', 'Limit to 500 records.');
      }
    } else if (c === '"' && !cell && !closed) quoted = true;
    else {
      expect(!closed && c !== '"', 'E_CSV', 'Invalid CSV quoting.');
      cell += c;
    }
  }
  expect(!quoted && rows.length >= 2, 'E_CSV', 'Use a header and at least one complete row.');
  const headers = rows.shift();
  expect(
    headers.every((x) => x.trim()) && new Set(headers).size === headers.length,
    'E_COLUMNS',
    'Use unique, nonempty headers.',
  );
  return rows.map((r, i) => {
    expect(r.length === headers.length, 'E_CSV', 'Column count mismatch in record ' + (i + 1));
    return Object.fromEntries(headers.map((h, j) => [h, r[j]]));
  });
}
export function readRows(text, format, mapping = {}) {
  text = text.replace(/^\uFEFF/, '');
  expect(['json', 'csv', 'tsv'].includes(format), 'E_FORMAT', 'Use .csv, .tsv or .json.');
  const data = format === 'json' ? strictParse(text) : csv(text, format === 'tsv' ? '\t' : ',');
  expect(
    Array.isArray(data) && data.length > 0 && data.length <= 500,
    'E_COUNT',
    'Expected 1–500 records in an array or spreadsheet.',
  );
  expect(
    mapping &&
      typeof mapping === 'object' &&
      !Array.isArray(mapping) &&
      Object.entries(mapping).every(([k, v]) => k.trim() && names.includes(v)),
    'E_MAP',
    'Map source headers to recognized fields.',
  );
  const ids = new Set(),
    mapped = new Set();
  const records = data.map((obj, i) => {
    const row = 'Record ' + (i + 1) + '. ';
    expect(
      obj && typeof obj === 'object' && !Array.isArray(obj),
      'E_ROW',
      row + 'Expected a record.',
    );
    const clean = Object.fromEntries(names.map((k) => [k, ''])),
      assigned = new Set();
    for (const [key, value] of Object.entries(obj)) {
      const label = key.trim().toLowerCase();
      const k = Object.hasOwn(mapping, key) ? mapping[key] : (aliases.get(label) ?? label);
      if (!names.includes(k)) continue;
      if (Object.hasOwn(mapping, key)) mapped.add(key);
      expect(!assigned.has(k), 'E_COLUMNS', row + 'Ambiguous ' + k + '.');
      assigned.add(k);
      const x = value ?? '';
      expect(
        typeof x === 'string' || (k === 'id' && Number.isSafeInteger(x)),
        'E_TYPE',
        row + 'Expected text for ' + k + '.',
      );
      const s = String(x).trim().normalize('NFC');
      expect(
        s.length <= 500 &&
          !/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/u.test(s) &&
          !/[\uD800-\uDFFF]/u.test(s),
        'E_VALUE',
        row + 'Invalid text or over 500 characters in ' + k + '.',
      );
      clean[k] = s;
    }
    for (const k of names.slice(0, 3)) expect(clean[k], 'E_REQUIRED', row + 'Missing ' + k + '.');
    expect(!ids.has(clean.id), 'E_DUPLICATE', row + 'Duplicate ID.');
    ids.add(clean.id);
    clean.risk = clean.risk.toUpperCase() || '?';
    clean.reliance = clean.reliance.toLowerCase() || 'unknown';
    clean.validation = clean.validation.toLowerCase() || 'unknown';
    expect(
      ['?', 'R0', 'R1', 'R2', 'R3'].includes(clean.risk) &&
        ['yes', 'no', 'unknown'].includes(clean.reliance) &&
        ['unknown', 'self', 'domain', 'independent'].includes(clean.validation),
      'E_POLICY',
      row + 'Unknown risk, reliance or validation.',
    );
    return clean;
  });
  expect(mapped.size === Object.keys(mapping).length, 'E_MAP', 'A mapped header is absent.');
  records.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  expect(
    new TextEncoder().encode(json(records.map(labRow))).length <= 1500000,
    'E_SIZE',
    'Split this export into smaller projects.',
  );
  return records;
}
export const labRow = (row) => Object.fromEntries(names.slice(0, 8).map((k) => [k, row[k]]));
export const questions = {
  reliance: 'На результат уже кто-то полагается?',
  risk: 'Каковы последствия ошибки?',
  scope: 'Какое следующее действие разрешено?',
  owner: 'Кто вправе принять решение?',
  limit: 'Где нужно остановиться?',
  evidence: 'Какая проверка зафиксирована?',
  reclassify: 'Черновик уже используют. Как изменился риск?',
  self: 'Кто выполнил самопроверку?',
  domain: 'Кто проверил результат как специалист?',
  independent: 'Кто независимо проверил результат и кто его принял?',
  revision: 'Версия изменилась. Какое подтверждение ещё применимо?',
};
function classify(r, hold) {
  const checks = [];
  if (hold) checks.push('revision');
  if (r.reliance === 'unknown') checks.push('reliance');
  if (r.risk === '?') checks.push('risk');
  if (r.risk === 'R0' && r.reliance === 'no')
    return { queue: checks.length ? 'ask' : 'draft', checks };
  if (r.risk === 'R0' && r.reliance === 'yes') checks.push('reclassify');
  if (!r.next_use) checks.push('scope');
  if (!r.owner) checks.push('owner');
  if (!r.stop_before) checks.push('limit');
  if (['R1', 'R2', 'R3'].includes(r.risk)) {
    if (!r.evidence) checks.push('evidence');
    if (r.risk === 'R1' && r.validation === 'unknown') checks.push('self');
    if (r.risk === 'R2' && !['domain', 'independent'].includes(r.validation))
      checks.push('domain');
    if (r.risk === 'R3' && r.validation !== 'independent') checks.push('independent');
  }
  return { queue: checks.length ? (r.reliance === 'yes' ? 'urgent' : 'ask') : 'human', checks };
}
export async function snapshot(project, rows) {
  const body = { policy, project: projectName(project), rows };
  return { ...body, id: await digest(json(body)) };
}
export async function validateSnapshot(x, project, version = policy) {
  expect(
    x?.policy === version && x.project === project,
    'E_SCOPE',
    'Wrong project or policy version.',
  );
  const body = {
    policy: version,
    project: projectName(project),
    rows: readRows(json(x.rows), 'json'),
  };
  const rebuilt = { ...body, id: await digest(json(body)) };
  expect(
    json(rebuilt) === json(x),
    'E_VERIFY',
    'Snapshot mismatch. Use the original local snapshot.',
  );
  return rebuilt;
}
export function analyze(now, previous = null, holds = []) {
  const needsReview = new Set(holds);
  expect(
    !previous || (previous.project === now.project && previous.policy === now.policy),
    'E_SCOPE',
    'Project mismatch.',
  );
  const prior = new Map((previous?.rows ?? []).map((r) => [r.id, r]));
  const counts = { added: 0, changed: 0, same: 0, absent: 0 },
    queues = { urgent: 0, ask: 0, human: 0, draft: 0 };
  const cards = now.rows.map((row) => {
    const old = prior.get(row.id);
    prior.delete(row.id);
    const fields = old ? names.filter((k) => old[k] !== row[k]) : [];
    const delta = old ? (fields.length ? 'changed' : 'same') : 'added';
    if (delta === 'changed') needsReview.add(row.id);
    const result = classify(row, needsReview.has(row.id));
    queues[result.queue]++;
    counts[delta]++;
    return { id: row.id, delta, fields, ...result };
  });
  const absent = [...prior.keys()];
  counts.absent = absent.length;
  return {
    policy: now.policy,
    project: now.project,
    id: now.id,
    base: previous?.id ?? null,
    mode: 'shadow',
    liveWrites: false,
    counts,
    queues,
    cards,
    absent,
    holds: [...needsReview].sort(),
  };
}
export function proposal(s, report) {
  return {
    policy: s.policy,
    project: s.project,
    snapshot: s.id,
    state: 'proposal',
    activation: 'not-supported',
    missingFromExport: report.absent,
    actions: [],
    review: s.rows.map((r, i) => ({
      id: r.id,
      sourceStatus: r.status,
      version: r.version,
      proposedQueue: report.cards[i].queue,
      owner: r.owner || null,
      nextUse: r.next_use || null,
      stopBefore: r.stop_before || null,
      unresolved: report.cards[i].checks,
      approval: null,
    })),
  };
}
// Saved browser boards carry only the latest snapshot. Replay everything
// that can be derived from it without trusting the displayed queues.
export function validateReport(now, report) {
  const valid = (condition) =>
    expect(condition, 'E_VERIFY', 'Invalid board report. Reopen a trusted copy.');
  valid(
    report?.project === now.project &&
      report.id === now.id &&
      report.policy === policy &&
      report.mode === 'shadow' &&
      report.liveWrites === false &&
      Array.isArray(report.holds) &&
      report.holds.every((x) => typeof x === 'string') &&
      Array.isArray(report.cards) &&
      report.cards.length === now.rows.length &&
      Array.isArray(report.absent) &&
      report.absent.every((x) => typeof x === 'string'),
  );
  if (report.base === null) {
    valid(json(report) === json(analyze(now)));
    return;
  }
  valid(typeof report.base === 'string' && /^[a-f0-9]{64}$/.test(report.base));
  const replay = analyze(now, null, report.holds);
  const counts = { added: 0, changed: 0, same: 0, absent: report.absent.length };
  valid(json(replay.queues) === json(report.queues) && json(replay.holds) === json(report.holds));
  report.cards.forEach((card, i) => {
    const expected = replay.cards[i];
    valid(
      card?.id === expected.id &&
        card.queue === expected.queue &&
        json(card.checks) === json(expected.checks),
    );
    valid(
      ['added', 'changed', 'same'].includes(card.delta) &&
        Array.isArray(card.fields) &&
        card.fields.every((field) => names.includes(field)) &&
        (card.delta === 'changed'
          ? card.fields.length > 0 && card.checks.includes('revision')
          : card.fields.length === 0),
    );
    counts[card.delta]++;
  });
  valid(json(counts) === json(report.counts));
}
export async function selfTest(raw) {
  const first = await snapshot('demo', readRows(raw, 'csv')),
    report = analyze(first);
  expect(
    first.id === 'a3a77e4bcb2f415887cfb090656dee7fb30b8ec0009d65468b587ef63da2ff13' &&
      report.cards.map((x) => x.queue).join(',') === 'urgent,draft,ask,human' &&
      !report.liveWrites,
    'E_SELFTEST',
    'Reference data or rules differ from the expected build.',
  );
  return first;
}
