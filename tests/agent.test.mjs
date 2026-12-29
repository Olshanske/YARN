import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  analyze,
  readRows,
  strictParse,
  snapshot,
  unpack,
  policy,
  validateReport,
} from '../src/engine.mjs';
import { files, demo } from '../src/render.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const first = path.join(root, 'examples', 'first.csv'),
  second = path.join(root, 'examples', 'second.csv');
const text = (p) => fs.readFileSync(p, 'utf8');
function sandbox(t) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'yarn case '));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function cli(cwd, args = [], fail = false, worker = false, base = root) {
  const p = spawnSync(
    process.execPath,
    [path.join(base, worker ? 'yarn.mjs' : 'agent.mjs'), ...args],
    { cwd, encoding: 'utf8', timeout: 30000 },
  );
  assert.equal(p.status === 0, !fail, p.stdout + p.stderr);
  return p.stdout
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s))
    .at(-1);
}
const read = (s) => readRows(s, 'csv');
const declines = (fn, code) => assert.throws(fn, (e) => e.code === code);
test('demo has pinned fingerprint, queues and order', () => {
  assert.equal(demo.id, 'a3a77e4bcb2f415887cfb090656dee7fb30b8ec0009d65468b587ef63da2ff13');
  const a = analyze(demo);
  assert.deepEqual(a.queues, { urgent: 1, ask: 1, human: 1, draft: 1 });
  assert.equal(a.cards.find((i) => i.id === 'M-07').queue, 'urgent');
  assert.equal(a.liveWrites, false);
});
test('equivalent CSV, BOM, JSON, reordered keys, TSV and localized aliases', async () => {
  const a = read('\uFEFFIssue key,Summary,State\r\nb,"X, Y",Done\r\na,Hi,Draft');
  const b = readRows('Код\tНазвание\tСтатус\na\tHi\tDraft\nb\tX, Y\tDone', 'tsv');
  assert.deepEqual(a, b);
  assert.deepEqual(
    await snapshot('test', a),
    await snapshot('test', readRows(JSON.stringify([...a].reverse()), 'json')),
  );
});
test('mapping allows only known fields and never infers owner from assignee', () => {
  const v = readRows('Code,Topic,Phase,Assignee,private\n1,Hi,Done,AI,secret', 'csv', {
    Code: 'id',
    Topic: 'title',
    Phase: 'status',
  });
  assert.equal(v[0].owner, '');
  assert(!JSON.stringify(v).includes('secret'));
  declines(() => readRows(text(first), 'csv', { fake: 'owner' }), 'E_MAP');
});
test('reject ambiguous sources, duplicate JSON names, invalid encodings', () => {
  declines(() => strictParse('{"id":1,"\\u0069d":2}'), 'E_COLUMNS');
  declines(() => read('id,key,title,status\n1,2,X,Y'), 'E_COLUMNS');
  declines(() => read('id,title,status\n1,A,B\n1,C,D'), 'E_DUPLICATE');
  declines(() => unpack(new Uint8Array([0xff])), 'E_ENCODING');
  declines(() => read('id,title,status\n1,"x,y'), 'E_CSV');
  declines(() => read('id,title\n1,test'), 'E_REQUIRED');
  declines(() => read('id,title,status,risk\n1,X,ok,R9'), 'E_POLICY');
});
test('input size, row and type bounds', () => {
  declines(() => unpack(new Uint8Array(1500001)), 'E_SIZE');
  declines(
    () =>
      read('id,title,status\n' + Array.from({ length: 501 }, (_, i) => i + ',x,y').join('\n')),
    'E_COUNT',
  );
  declines(() => readRows('[{"id":1,"title":true,"status":"x"}]', 'json'), 'E_TYPE');
});
test('R3 without independent review and R0 in use are never accepted', async () => {
  const s = await snapshot(
    'test',
    read(
      'id,title,status,risk,reliance,validation\n1,A,Done,R3,yes,domain\n2,B,Done,R0,yes,self',
    ),
  );
  const r = analyze(s);
  assert.equal(r.queues.urgent, 2);
  assert(r.cards[0].checks.includes('independent') && r.cards[1].checks.includes('reclassify'));
});
test('missing data remains unknown, migration actions stay empty', async () => {
  const s = await snapshot('test', read('id,title,status\n1,ok,Done'));
  const out = files(s, analyze(s));
  assert.equal(JSON.parse(out['shadow-lab.json'])[0].reliance, 'unknown');
  const p = JSON.parse(out['migration-proposal.json']);
  assert.deepEqual(p.actions, []);
  assert.equal(p.review[0].approval, null);
});
test('untrusted cell text cannot close script, unknown data never exported', async () => {
  const s = await snapshot(
    'test',
    read('id,title,status,private\n1,</script><img src=x>,Done,secret-483'),
  );
  const out = files(s, analyze(s));
  assert(!out['board.html'].includes('<img src=x>'));
  assert(!JSON.stringify(out).includes('secret-483'));
});
test('a change is held across subsequent snapshots', async () => {
  const next = await snapshot('demo', read(text(second)));
  const d = analyze(next, demo);
  assert.deepEqual(d.counts, { added: 1, changed: 1, same: 2, absent: 1 });
  assert.deepEqual(d.holds, ['UX-12']);
  assert.deepEqual(d.absent, ['OPS-4']);
  const rows = read(text(second));
  rows[0].status = 'Changed';
  const after = analyze(await snapshot('demo', rows), next, d.holds);
  assert(after.cards.find((x) => x.id === 'UX-12').checks.includes('revision'));
});
test('clean deployment and repeat keep the exact same five files', (t) => {
  const dir = sandbox(t),
    a = cli(dir),
    b = cli(dir);
  assert.equal(a.state, 'SHADOW_READY');
  assert.equal(b.operation, 'unchanged');
  assert.equal(
    a.reportSHA256,
    'f3dcd3de077771ee0af2b04a8b05352e47ba02013c1c5d9c068d90ebab315c5d',
  );
  assert.equal(a.snapshot, b.snapshot);
  assert.equal(a.policy, policy);
  assert.equal(fs.readdirSync(path.dirname(a.board)).length, 5);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'yarn-demo')), ['v000001']);
});
test('custom export, replay, verification and source immutability', (t) => {
  const dir = sandbox(t),
    source = path.join(dir, 'my input.csv'),
    args = ['--source', source, '--project', 'private'];
  fs.copyFileSync(first, source);
  const a = cli(dir, args);
  assert.equal(text(source), text(first));
  fs.copyFileSync(second, source);
  const b = cli(dir, args);
  assert.equal(text(source), text(second));
  assert.equal(b.revision, 'v000002');
  assert.equal(b.changes.changed, 1);
  assert(fs.existsSync(a.board));
  assert.equal(
    cli(dir, ['verify', '--project', 'private'], false, true).reportSHA256,
    b.reportSHA256,
  );
});
test('planning and a stale plan perform no deploy', (t) => {
  const dir = sandbox(t),
    a = cli(dir, ['plan', '--source', first, '--project', 'test'], false, true);
  const stop = cli(
    dir,
    ['start', '--source', second, '--project', 'test', '--expect', a.reportSHA256],
    true,
    true,
  );
  assert.equal(stop.code, 'E_DRIFT');
  assert.deepEqual(fs.readdirSync(dir), []);
});
test('no change on foreign folder, unsupported option or wrong project', (t) => {
  const dir = sandbox(t);
  fs.mkdirSync(path.join(dir, 'foreign'));
  assert.equal(cli(dir, ['--out', 'foreign'], true).code, 'E_STATE');
  assert.equal(cli(dir, ['--apply'], true).state, 'STOP');
  cli(dir);
  assert.equal(
    cli(dir, ['--source', first, '--project', 'other', '--out', 'yarn-demo'], true).code,
    'E_SCOPE',
  );
});
test('stop on altered history without replacing a byte', (t) => {
  const dir = sandbox(t),
    a = cli(dir);
  fs.writeFileSync(a.board, 'edited');
  assert.equal(cli(dir, [], true).code, 'E_VERIFY');
  assert.equal(text(a.board), 'edited');
});
test('corrupt package fails before launch', (t) => {
  const dir = sandbox(t);
  const copy = path.join(dir, 'copy');
  fs.mkdirSync(copy);
  for (const name of ['agent.mjs', 'runtime.json'])
    fs.copyFileSync(path.join(root, name), path.join(copy, name));
  fs.writeFileSync(path.join(copy, 'yarn.mjs'), 'throw Error("broken")');
  assert.equal(cli(dir, [], true, false, copy).code, 'E_PACKAGE');
  assert.deepEqual(fs.readdirSync(dir), ['copy']);
});
test('watch polls the same source twice without another revision', (t) => {
  const dir = sandbox(t);
  const r = cli(
    dir,
    ['watch', '--source', first, '--project', 'demo-copy', '--seconds', '1', '--cycles', '2'],
    false,
    true,
  );
  assert.equal(r.state, 'unchanged');
  assert.equal(r.revision, 'v000001');
});
test('prevent output writes through directory links or Windows junctions', (t) => {
  const dir = sandbox(t);
  fs.symlinkSync(dir, path.join(dir, 'other'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.equal(cli(dir, ['--out', 'other'], true).code, 'E_PATH');
  assert.deepEqual(fs.readdirSync(dir), ['other']);
});

test('all five demo files match the pinned release bytes on this platform', (t) => {
  const dir = sandbox(t),
    run = cli(dir),
    folder = path.dirname(run.board);
  const expected = {
    'board.html': '994819d296f011653b3809b83e335d5cc02cc17c0d5e4e37779be1e55e65c578',
    'migration-proposal.json': '93970f8ed0d23c5105a4a2d50594f59bf62500c3c54dbdf3d33cde771aa201f1',
    'report.json': 'f3dcd3de077771ee0af2b04a8b05352e47ba02013c1c5d9c068d90ebab315c5d',
    'shadow-lab.json': '9c91adfe6e801cadc4c79151bfd0dfe83ec271308e39bc32438b8c940fb1e1ed',
    'snapshot.json': 'b7f16c161af5a55831f9bc7b9e2544d119a83605797374a8c19ecdde20d70150',
  };
  assert.deepEqual(fs.readdirSync(folder).sort(), Object.keys(expected));
  for (const [name, hash] of Object.entries(expected)) {
    const bytes = fs.readFileSync(path.join(folder, name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, name);
  }
});

test('only the built script and stylesheet are allowed by the offline content policy', () => {
  const bundle = text(path.join(root, 'YARN.html'));
  const csp = bundle.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  for (const [tag, source] of [
    ['script', 'script-src'],
    ['style', 'style-src'],
  ]) {
    const body = bundle.split('<' + tag + '>')[1].split('</' + tag + '>')[0];
    const hash = createHash('sha256').update(body).digest('base64');
    assert(csp.includes(source + " 'sha256-" + hash + "'"));
  }
  assert(!csp.includes('unsafe-'));
  for (const directive of [
    'default-src',
    'connect-src',
    'object-src',
    'base-uri',
    'form-action',
  ]) {
    assert(csp.includes(directive + " 'none'"));
  }
});
test('saved reports are checked against the snapshot, holds and queues', async () => {
  validateReport(demo, analyze(demo));
  const next = await snapshot('demo', read(text(second)));
  const report = analyze(next, demo);
  validateReport(next, report);
  for (const change of [
    (r) => (r.cards[0].queue = 'human'),
    (r) => (r.holds = []),
    (r) => (r.counts.added = 20),
    (r) => (r.liveWrites = true),
    (r) => (r.project = 'other'),
  ]) {
    const copy = structuredClone(report);
    change(copy);
    declines(() => validateReport(next, copy), 'E_VERIFY');
  }
});
test('stop on hardlinked source and reject excessive input before publishing', (t) => {
  const dir = sandbox(t),
    source = path.join(dir, 'private.csv'),
    linked = path.join(dir, 'copy.csv');
  fs.copyFileSync(first, source);
  fs.linkSync(source, linked);
  const args = ['--source', source, '--project', 'private'];
  assert.equal(cli(dir, args, true).code, 'E_FILE');
  fs.unlinkSync(linked);
  fs.writeFileSync(source, Buffer.alloc(1500001));
  assert.equal(cli(dir, args, true).code, 'E_SIZE');
  assert.deepEqual(fs.readdirSync(dir), ['private.csv']);
});
test('interrupted staging and existing files are preserved', (t) => {
  const dir = sandbox(t),
    a = cli(dir),
    folder = path.join(dir, 'yarn-demo', '.pending');
  fs.mkdirSync(folder);
  const pending = path.join(folder, 'board.html');
  fs.writeFileSync(pending, 'preserve me');
  const before = text(a.board);
  assert.equal(cli(dir, [], true).code, 'E_STATE');
  assert.equal(text(pending), 'preserve me');
  assert.equal(text(a.board), before);
});
test('the source and map must stay outside the output directory', (t) => {
  const dir = sandbox(t);
  fs.copyFileSync(first, path.join(dir, 'copy.csv'));
  const args = ['--project', 'trial', '--source', 'copy.csv', '--out', dir];
  assert.equal(cli(dir, args, true).code, 'E_PATH');
  assert.equal(text(path.join(dir, 'copy.csv')), text(first));
});
test('operator errors return a single bounded receipt without copying input values', (t) => {
  const dir = sandbox(t),
    privateText = 'private-example-do-not-return';
  fs.writeFileSync(
    path.join(dir, 'export.csv'),
    'id,title,status,risk\n1,internal,Done,' + privateText,
  );
  const result = cli(dir, ['--project', 'trial', '--source', 'export.csv'], true);
  assert.equal(result.state, 'STOP');
  assert.equal(result.code, 'E_POLICY');
  assert(!JSON.stringify(result).includes(privateText));
  assert.deepEqual(fs.readdirSync(dir), ['export.csv']);
});
test('guide and host instructions resolve to one demo and receipt', (t) => {
  const dir = sandbox(t),
    result = cli(dir);
  const readme = text(path.join(root, 'README.md')),
    tested = text(path.join(root, 'TESTED.md'));
  assert(readme.includes('## Assistant instructions') && readme.includes('node agent.mjs'));
  for (const p of ['AGENTS.md', 'CLAUDE.md', '.agents/skills/yarn/SKILL.md']) {
    const guide = text(path.join(root, p));
    assert(guide.includes('README.md') && guide.includes('Assistant instructions'));
  }
  assert(tested.includes(result.snapshot) && tested.includes(result.reportSHA256));
  assert.deepEqual(result.steps, ['package', 'doctor', 'plan', 'start', 'verify']);
  assert.equal(result.modelCalls, 0);
  assert.equal(result.liveWrites, false);
  assert(fs.existsSync(result.board));
});
test('new revisions are private on POSIX', (t) => {
  const dir = sandbox(t),
    result = cli(dir);
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(result.board).mode & 0o077, 0);
    assert.equal(fs.statSync(path.dirname(result.board)).mode & 0o077, 0);
  }
  assert.equal(fs.lstatSync(result.board).isFile(), true);
});
