#!/usr/bin/env node
// YARN 0.1.1. All state is local. No dependencies, network, subprocesses or source writes.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import {
  expect,
  policy,
  projectName,
  readRows,
  unpack,
  json,
  digest,
  strictParse,
  snapshot,
  validateSnapshot,
  analyze,
} from './src/engine.mjs';

const emit = (x) => process.stdout.write(json(x));
function parse(args) {
  const [cmd = 'start', ...rest] = args;
  const help =
    'node yarn.mjs start|plan|verify|watch|doctor [--source FILE --project SLUG] [--out NEW_DIRECTORY] [--map FILE.json] [--seconds 10 --cycles 2]';
  if (['-h', 'help', '--help'].includes(cmd)) return { cmd: 'help', help };
  const common = ['--project', '--out'],
    intake = common.concat('--source', '--map');
  const spec = {
    doctor: [],
    verify: common,
    start: intake.concat('--expect'),
    plan: intake,
    watch: intake.concat('--seconds', '--cycles'),
  };
  expect(Object.hasOwn(spec, cmd) && rest.length % 2 === 0, 'E_USAGE', help);
  const a = { cmd };
  for (let i = 0; i < rest.length; i += 2) {
    const flag = rest[i],
      key = flag.slice(2),
      val = rest[i + 1];
    expect(
      spec[cmd].includes(flag) && !Object.hasOwn(a, key) && val && !val.startsWith('--'),
      'E_USAGE',
      help,
    );
    a[key] = val;
  }
  if (a.source)
    expect(
      a.project && a.project !== 'demo',
      'E_PROJECT',
      'With --source supply --project, different from demo.',
    );
  else
    expect(
      (cmd === 'verify' || !a.project || a.project === 'demo') && !a.map && cmd !== 'watch',
      'E_USAGE',
      help,
    );
  a.project = projectName(a.project || 'demo');
  a.out = path.resolve(a.out || 'yarn-' + a.project);
  for (const [k, max] of [
    ['seconds', 86400],
    ['cycles', 10000],
  ]) {
    if (k in a)
      expect(/^[1-9]\d*$/.test(a[k]) && Number(a[k]) <= max, 'E_USAGE', 'Invalid ' + k + '.');
  }
  return a;
}
function stat(file) {
  try {
    return fs.lstatSync(file);
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}
function plain(s) {
  return s && s.isFile() && !s.isSymbolicLink() && s.nlink === 1;
}
function safeDir(dir, exists = true) {
  const parent = path.dirname(dir);
  if (dir !== parent) safeDir(parent);
  const s = stat(dir);
  expect(
    (!s && !exists) || (s?.isDirectory() && !s.isSymbolicLink()),
    'E_PATH',
    'Use a real folder under an existing directory. Avoid symbolic links.',
  );
}
// Compare the opened file and the path at both ends of a bounded read.
function sameFile(x, y) {
  return (
    plain(y) &&
    x.dev === y.dev &&
    x.ino === y.ino &&
    x.size === y.size &&
    x.mtimeMs === y.mtimeMs &&
    x.ctimeMs === y.ctimeMs
  );
}
function read(file, max = 1500000) {
  const f = path.resolve(file),
    s = stat(f);
  expect(plain(s), 'E_FILE', 'Expected a regular local file without links.');
  expect(s.size <= max, 'E_SIZE', 'File is larger than allowed.');
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = fs.constants;
  const fd = fs.openSync(f, O_RDONLY | (O_NOFOLLOW ?? 0) | (O_NONBLOCK ?? 0));
  const requireStable = (ok) =>
    expect(ok, 'E_BUSY', 'File changed while reading. Finish exporting before retrying.');
  try {
    requireStable(sameFile(s, fs.fstatSync(fd)));
    const bytes = Buffer.alloc(s.size);
    for (let offset = 0; offset < s.size; ) {
      const size = fs.readSync(fd, bytes, offset, s.size - offset, offset);
      requireStable(size > 0);
      offset += size;
    }
    requireStable(sameFile(s, fs.fstatSync(fd)) && sameFile(s, stat(f)));
    return bytes;
  } finally {
    fs.closeSync(fd);
  }
}
function sourceFile(file, out) {
  const f = path.resolve(file);
  safeDir(path.dirname(f));
  const rel = path.relative(out, f);
  expect(
    rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel),
    'E_PATH',
    'Keep the export and mapping outside the output directory.',
  );
  return unpack(read(f));
}
async function intake(a, demo) {
  if (!a.source) return demo;
  const mapping = a.map ? strictParse(sourceFile(a.map, a.out)) : {};
  return snapshot(
    a.project,
    readRows(sourceFile(a.source, a.out), path.extname(a.source).slice(1).toLowerCase(), mapping),
  );
}
const vname = (i) => 'v' + String(i).padStart(6, '0');
// Preview 0.1.0 used a different wire ID. Verify its exact, immutable
// template and recompute its JSON separately. Never execute archived HTML.
const legacyPolicy = 'weaver/0.1.0:yarn/0.3';
const legacyDemo = '4cfa907abb1f331267c2553e5296d45052966914b7044df99945bd69e42e5c5e';
const legacyTemplate = '7be9702cf9ae4ec488d8652da34d71272874625be7614cb9f75a88f23f9dc7be';
function matchesLegacyBoard(bytes, now, report, demoData) {
  const payload = (now, report) =>
    Buffer.from(
      json({ demo: { ...demoData, id: legacyDemo }, now, report }).replace(/</g, '\\u003c'),
    );
  const seed = payload(now, report);
  const marker = Buffer.from('<script type="application/json" id="seed">');
  const pos = bytes.indexOf(marker);
  if (pos === -1) return false;
  const start = pos + marker.length,
    end = start + seed.length;
  if (!bytes.subarray(start, end).equals(seed)) return false;
  const template = createHash('sha256')
    .update(bytes.subarray(0, start))
    .update(payload(null, null))
    .update(bytes.subarray(end))
    .digest('hex');
  return template === legacyTemplate;
}
function checkFiles(dir, outputs, legacy = null) {
  safeDir(dir);
  expect(
    json(fs.readdirSync(dir).sort()) === json(Object.keys(outputs).sort()),
    'E_VERIFY',
    'Unexpected or missing output file.',
  );
  for (const [name, value] of Object.entries(outputs)) {
    const bytes = read(path.join(dir, name), 30000000);
    const valid =
      legacy && name === 'board.html'
        ? matchesLegacyBoard(bytes, legacy.snapshot, legacy.report, legacy.demoData)
        : bytes.equals(Buffer.from(value));
    expect(valid, 'E_VERIFY', 'Content mismatch: ' + name);
  }
}
function compare(now, previous, holds) {
  // The rules stayed identical across the one-way format upgrade.
  const prior =
    previous?.policy === legacyPolicy && now.policy === policy
      ? { ...previous, policy }
      : previous;
  return analyze(now, prior, holds);
}
async function verify(a, files, demoData) {
  safeDir(a.out, false);
  let prev = null,
    report = null,
    index = 0;
  if (stat(a.out)) {
    const dirs = fs.readdirSync(a.out).sort();
    expect(
      dirs.length && dirs.every((n, i) => n === vname(i + 1)),
      'E_STATE',
      'Existing folder is foreign, locked, incomplete or contains a gap. Preserve it. Use a fresh output folder.',
    );
    for (const n of dirs) {
      const folder = path.join(a.out, n);
      safeDir(folder);
      const raw = strictParse(read(path.join(folder, 'snapshot.json'), 5000000).toString('utf8'));
      const legacy = raw?.policy === legacyPolicy;
      const s = await validateSnapshot(raw, a.project, legacy ? legacyPolicy : policy);
      expect(prev?.id !== s.id, 'E_VERIFY', 'Duplicate adjacent revision.');
      report = compare(s, prev, report?.holds);
      checkFiles(folder, files(s, report), legacy ? { snapshot: s, report, demoData } : null);
      prev = s;
      index++;
    }
  }
  return { prev, report, index };
}
async function publish(a, state, s, report, files) {
  const root = a.out,
    folder = path.join(root, vname(state.index + 1));
  const outputs = files(s, report);
  const isNew = !stat(root);
  if (isNew) fs.mkdirSync(root, { mode: 0o700 });
  const lock = path.join(root, '.pending');
  // Keep failed staging intact. Guessing which files are safe to delete
  // could remove a file that this process did not create.
  fs.mkdirSync(lock, { mode: 0o700 });
  const entries = fs
    .readdirSync(root)
    .filter((x) => x !== '.pending')
    .sort();
  expect(
    entries.length === state.index &&
      entries.every((n, i) => n === vname(i + 1)) &&
      !stat(folder),
    'E_BUSY',
    'State changed. Verify again.',
  );
  for (const [key, value] of Object.entries(outputs)) {
    fs.writeFileSync(path.join(lock, key), value, { flag: 'wx', mode: 0o600 });
  }
  checkFiles(lock, outputs);
  expect(!stat(folder), 'E_BUSY', 'Revision already exists. Preserve the staged folder.');
  fs.renameSync(lock, folder);
  checkFiles(folder, outputs);
}
async function run(a, modules) {
  const { demo, files } = modules;
  if (a.cmd === 'doctor') {
    return emit({
      ok: true,
      state: 'reference-passed',
      policy,
      reference: demo.id,
      network: false,
    });
  }
  const s = a.cmd === 'verify' ? null : await intake(a, demo);
  const last = await verify(a, files, modules.demoData);
  const { prev, index } = last;
  expect(s || prev, 'E_EMPTY', 'Nothing to verify. Run start first.');
  const now = s || prev,
    changed = now.id !== prev?.id;
  const report = changed ? compare(now, prev, last.report?.holds) : last.report;
  const info = {
    policy: now.policy,
    project: a.project,
    snapshot: now.id,
    rows: now.rows.length,
    queues: report.queues,
    changes: report.counts,
    liveWrites: false,
    modelCalls: 0,
  };
  const manifest = await digest(json(report));
  if (a.cmd === 'plan')
    return emit({
      ok: true,
      state: 'planned',
      wouldCreate: changed,
      reportSHA256: manifest,
      ...info,
    });
  if (a.expect)
    expect(
      a.expect === manifest,
      'E_DRIFT',
      'Input or history changed after planning. Prepare a new plan.',
    );
  if (changed) await publish(a, last, now, report, files);
  const revision = vname(index + Number(changed));
  emit({
    ok: true,
    state: a.cmd === 'verify' ? 'verified' : changed ? 'created' : 'unchanged',
    ...info,
    revision,
    reportSHA256: manifest,
    board: path.join(a.out, revision, 'board.html'),
  });
}
async function main() {
  const a = parse(process.argv.slice(2));
  if (a.cmd === 'help') return emit({ usage: a.help });
  expect(
    [22, 24, 26].includes(Number(process.versions.node.split('.')[0])),
    'E_RUNTIME',
    'Use Node 22, 24 or 26, or open YARN.html.',
  );
  const modules = await import('./src/render.mjs');
  if (a.cmd !== 'watch') return run(a, modules);
  for (let i = 1; i <= Number(a.cycles || Infinity); i++) {
    await run(a, modules);
    if (i === Number(a.cycles)) return;
    await delay(Number(a.seconds || 10) * 1000);
  }
}
main().catch((e) => {
  const code = typeof e.code === 'string' && e.code.startsWith('E_') ? e.code : 'E_IO';
  emit({
    ok: false,
    code,
    hint:
      code === 'E_IO'
        ? 'Check local paths, permissions and available space. Verify saved revisions before retrying.'
        : e.message,
  });
  process.exitCode = code === 'E_VERIFY' || code === 'E_STATE' ? 3 : 2;
});
