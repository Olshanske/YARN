import path from 'node:path';
import fs from 'node:fs';
import { expect, json, digest, projectName, strictParse } from '../src/engine.mjs';
import { stat, safeDir, read, sourceFile } from '../src/local.mjs';
import { inspect, assess, template, method } from './core.mjs';
import { example, scenarios } from './scenarios.mjs';
import { renderPilot } from './render.mjs';

const revision = (i) => 'v' + String(i).padStart(6, '0');
function params(args) {
  const a = {};
  for (let i = 0; i < args.length; i += 2) {
    const k = args[i].slice(2),
      v = args[i + 1];
    expect(
      args[i].startsWith('--') &&
        ['source', 'project', 'answers', 'map', 'out', 'demo', 'stage'].includes(k) &&
        v &&
        !v.startsWith('--') &&
        !Object.hasOwn(a, k),
      'E_USAGE',
      'Check pilot flags. Use --help.',
    );
    a[k] = v;
  }
  if (a.source) {
    expect(
      a.project && !a.demo && !a.stage,
      'E_USAGE',
      'Choose one export and project or one demo.',
    );
    projectName(a.project);
  } else {
    expect(!a.project && !a.map && !a.answers, 'E_USAGE', 'Real answers require a real export.');
    a.demo ??= 'studio';
    a.stage ??= '0';
    expect(
      scenarios.some((s) => s.code === a.demo) && ['0', '1', '2'].includes(a.stage),
      'E_USAGE',
      'Unknown team or step.',
    );
    a.project = a.demo;
  }
  a.out = path.resolve(a.out || 'yarn-pilot-' + (a.demo ? 'demo-' : '') + a.project);
  return a;
}
async function intake(a, previous) {
  if (a.demo) return example(a.demo, Number(a.stage));
  const data = (k) => sourceFile(a[k], a.out);
  const source = await inspect(
    a.project,
    data('source'),
    path.extname(a.source).slice(1).toLowerCase(),
    a.map ? strictParse(data('map')) : {},
  );
  const answers = a.answers
    ? strictParse(data('answers'))
    : (previous?.answers ?? template(source));
  return { source, answers, fixture: null };
}
async function produce(state, parent) {
  const report = assess(state.source, state.answers);
  const input = json(state),
    reportText = json(report);
  const answers = json(state.answers);
  expect(
    Buffer.byteLength(answers) <= 1500000,
    'E_SIZE',
    'Split the decisions into smaller projects.',
  );
  const id = await digest(input);
  const outputs = {
    'state.json': input,
    'report.json': reportText,
    'answers.json': answers,
    'board.html': renderPilot(state),
  };
  const hashes = {};
  for (const [k, v] of Object.entries(outputs)) hashes[k] = await digest(v);
  const receipt = { method, id, parent, hashes };
  outputs['receipt.json'] = json(receipt);
  return { receipt, outputs, report };
}
function verifyFiles(dir, outputs) {
  safeDir(dir);
  expect(
    json(fs.readdirSync(dir).sort()) === json(Object.keys(outputs).sort()),
    'E_VERIFY',
    'Unexpected file list.',
  );
  for (const [k, v] of Object.entries(outputs))
    expect(
      read(path.join(dir, k), 30000000).equals(Buffer.from(v)),
      'E_VERIFY',
      'Saved version differs from the plan.',
    );
}
async function history(a) {
  safeDir(a.out, false);
  const versions = stat(a.out) ? fs.readdirSync(a.out).sort() : [];
  expect(
    !stat(a.out) || (versions.length > 0 && versions.every((v, i) => v === revision(i + 1))),
    'E_STATE',
    'Use a fresh folder or an intact pilot workspace.',
  );
  let previous = null,
    parent = null;
  for (const v of versions) {
    const dir = path.join(a.out, v);
    safeDir(dir);
    const old = strictParse(read(path.join(dir, 'state.json'), 12000000).toString('utf8'));
    expect(
      old?.source?.project === a.project && Boolean(old.fixture) === Boolean(a.demo),
      'E_SCOPE',
      'Keep demos and real projects in separate folders.',
    );
    const pack = await produce(old, parent);
    verifyFiles(dir, pack.outputs);
    expect(pack.receipt.id !== parent, 'E_VERIFY', 'Duplicate version.');
    parent = pack.receipt.id;
    previous = old;
  }
  return { previous, parent, count: versions.length };
}
async function main() {
  const a = params(process.argv.slice(2));
  const { previous, parent, count } = await history(a);
  const state = await intake(a, previous);
  const { receipt, outputs, report } = await produce(state, parent);
  const changed = receipt.id !== parent;
  const version = revision(count + Number(changed)),
    dir = path.join(a.out, version);
  if (changed) {
    if (!count) fs.mkdirSync(a.out, { mode: 0o700 });
    const lock = path.join(a.out, '.pending');
    fs.mkdirSync(lock, { mode: 0o700 });
    expect(
      fs.readdirSync(a.out).length === count + 1 && !stat(dir),
      'E_BUSY',
      'Workspace changed. Preserve staging.',
    );
    for (const [k, v] of Object.entries(outputs))
      fs.writeFileSync(path.join(lock, k), v, { flag: 'wx', mode: 0o600 });
    verifyFiles(lock, outputs);
    expect(
      (await digest(json(await intake(a, previous)))) === receipt.id && !stat(dir),
      'E_DRIFT',
      'Source changed during deployment. Preserve staging.',
    );
    fs.renameSync(lock, dir);
    verifyFiles(dir, outputs);
  }
  const first =
    report.cards.find((c) => c.queue === 'urgent') ?? report.cards.find((c) => c.queue === 'ask');
  return {
    ok: true,
    state: 'SHADOW_READY',
    method,
    project: a.project,
    synthetic: !!a.demo,
    revision: version,
    operation: changed ? 'created' : 'unchanged',
    rows: report.cards.length,
    queues: report.queues,
    workload: report.workload,
    added: report.added.length,
    changed: report.changed.length,
    absent: report.absent.length,
    nextQuestion: first?.nextQuestion ?? null,
    liveWrites: false,
    modelCalls: 0,
    activation: 'unsupported',
    board: path.join(dir, 'board.html'),
    answers: path.join(dir, 'answers.json'),
    snapshot: receipt.id,
    reportSHA256: receipt.hashes['report.json'],
  };
}
try {
  console.log(json(await main()).trimEnd());
} catch (e) {
  const known = typeof e.code === 'string' && e.code.startsWith('E_');
  console.log(
    json({
      ok: false,
      code: known ? e.code : 'E_PILOT',
      hint: known
        ? e.message
        : 'Check local files and permissions. Preserve any existing output.',
    }).trimEnd(),
  );
  process.exitCode = 2;
}
