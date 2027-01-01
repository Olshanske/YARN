#!/usr/bin/env node
// Trusted entry point. This process only launches the bundled deterministic worker.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = new URL('./', import.meta.url),
  file = (k) => fileURLToPath(new URL(k, root));
const log = [];
function ensure(condition, code, hint) {
  if (!condition) throw Object.assign(new Error(hint), { code, hint });
}
function call(command, args = []) {
  const argv =
    command === 'pilot'
      ? [file('pilot/deploy.mjs'), ...args]
      : [file('yarn.mjs'), command, ...args];
  const child = spawnSync(process.execPath, argv, {
    shell: false,
    encoding: 'utf8',
    timeout: 120000,
    windowsHide: true,
    env: process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {},
  });
  let result;
  try {
    result = JSON.parse(child.stdout);
  } catch {
    result = null;
  }
  ensure(result, 'E_WORKER', 'Worker failed or timed out. Check local files with verify.');
  ensure(
    child.status === 0 && result.ok,
    result.code || 'E_WORKER',
    result.hint || 'Worker failed.',
  );
  log.push(command);
  return result;
}
function boot(input) {
  ensure(
    [22, 24, 26].includes(+process.versions.node.split('.')[0]),
    'E_RUNTIME',
    'Use Node 22, 24 or 26, or open YARN.html.',
  );
  const hashes = JSON.parse(fs.readFileSync(file('runtime.json'), 'utf8'));
  const check = [
    'agent.mjs',
    'yarn.mjs',
    'src/engine.mjs',
    'src/local.mjs',
    'pilot/core.mjs',
    'pilot/scenarios.mjs',
    'pilot/deploy.mjs',
    'pilot/render.mjs',
    'pilot/view.js',
    'pilot/template.html',
    'src/render.mjs',
    'src/ui.html',
    'src/controller.js',
    'examples/first.csv',
    'examples/second.csv',
    'YARN.html',
  ];
  for (const key of check) {
    const target = file(key);
    ensure(
      fs.lstatSync(target).isFile() &&
        createHash('sha256').update(fs.readFileSync(target)).digest('hex') === hashes[key],
      'E_PACKAGE',
      'Release file mismatch. Restore a trusted clean copy.',
    );
  }
  log.push('package');
  if (input[0] === '--pilot') {
    call('doctor');
    const receipt = call('pilot', input.slice(1));
    return { ...receipt, steps: log };
  }
  const help =
    'node agent.mjs [--source FILE --project SLUG] [--out DIR] [--map FILE.json] | --pilot [--demo studio --stage 0|1|2 | --source FILE --project SLUG --answers FILE.json] [--out DIR]';
  if (input.length === 1 && input[0] === '--help') return { ok: true, help };
  const common = [];
  for (let i = 0; i < input.length; i += 2) {
    ensure(
      ['--out', '--project', '--source', '--map'].includes(input[i]) && input[i + 1],
      'E_USAGE',
      help,
    );
    if (['--out', '--project'].includes(input[i])) common.push(input[i], input[i + 1]);
  }
  call('doctor');
  const plan = call('plan', input);
  const deployed = call('start', [...input, '--expect', plan.reportSHA256]);
  const checked = call('verify', common);
  ensure(
    [deployed, checked].every(
      (x) =>
        x.snapshot === plan.snapshot &&
        x.reportSHA256 === plan.reportSHA256 &&
        x.liveWrites === false,
    ) && checked.revision === deployed.revision,
    'E_DRIFT',
    'A concurrent change occurred. Verify before proceeding.',
  );
  const pending = checked.queues.urgent + checked.queues.ask;
  return {
    ...checked,
    state: 'SHADOW_READY',
    operation: deployed.state,
    steps: log,
    needsClarification: pending,
    next: checked.queues.urgent
      ? 'review-existing-use'
      : pending
        ? 'resolve-unknowns'
        : 'human-review',
    activation: 'unsupported',
  };
}
try {
  console.log(JSON.stringify(boot(process.argv.slice(2))));
} catch (e) {
  console.log(
    JSON.stringify({
      ok: false,
      state: 'STOP',
      steps: log,
      code: e.hint ? e.code : 'E_PACKAGE',
      hint: e.hint || 'Restore a complete trusted release and check its permissions.',
    }),
  );
  process.exitCode = 2;
}
