import { readRows, snapshot, analyze, json, names } from '../src/engine.mjs';
import { files } from '../src/render.mjs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const evidence = createHash('sha256');
let count = 0;
function encode(a, sep) {
  const quote = (t) => '"' + String(t).replaceAll('"', '""') + '"';
  return (
    '\ufeff' +
    names.join(sep) +
    '\r\n' +
    a.map((obj) => names.map((k) => quote(obj[k])).join(sep)).join('\r\n')
  );
}
for (let n = 0; n < 100; n++) {
  const N = n === 99 ? 500 : 5 + n;
  const arr = Array.from({ length: N }, (_, i) => ({
    id: 'B-' + (i + 1),
    status: ['Done', 'Review', 'To do'][i % 3],
    title:
      ['Разметка, план', 'E\u0301quipe\tUX', 'Проект "А"', '设计 🎨', 'Тема\nсообщения'][i % 5] +
      ' ' +
      n,
    risk: ['?', 'R0', 'R1', 'R2', 'R3'][(n + i) % 5],
    reliance: ['yes', 'no', 'unknown'][(n + i * 2) % 3],
    owner: i % 2 ? 'Редактор' : '',
    evidence: i % 4 ? 'Заключение ' + i : '',
    validation: ['independent', 'self', 'domain', 'unknown'][(n + i) % 4],
    next_use: i % 3 ? 'Проект' : '',
    stop_before: i % 4 ? 'до тиража' : '',
    version: 'v' + n,
  }));
  const baseline = await snapshot('stress', readRows(json(arr), 'json'));
  const report = analyze(baseline),
    expected = files(baseline, report);
  for (const [format, body] of [
    ['csv', encode([...arr].reverse(), ',')],
    ['tsv', encode([...arr.slice(2), ...arr.slice(0, 2)], '\t')],
    ['json', JSON.stringify([...arr].reverse().map((x) => ({ ...x, unrelated: 'unsaved' })))],
  ]) {
    const b = await snapshot('stress', readRows(body, format)),
      r = analyze(b);
    assert.equal(b.id, baseline.id);
    assert.deepEqual(files(b, r), expected);
    count++;
    evidence.update(json(r));
  }
}
console.log(process.version, count, evidence.digest('hex'));
