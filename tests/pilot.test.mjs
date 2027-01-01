import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { inspect, template, assess } from '../pilot/core.mjs';
import { scenarios, example, samples } from '../pilot/scenarios.mjs';
import { renderPilot } from '../pilot/render.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const file = (k) => path.join(root, k);
const read = (k) => fs.readFileSync(k, 'utf8');
const sandbox = (t) => {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'pilot test '));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
function run(cwd, argv, fail = false) {
  const r = spawnSync(process.execPath, [file('agent.mjs'), '--pilot', ...argv], {
    cwd,
    encoding: 'utf8',
    timeout: 30000,
  });
  const result = JSON.parse(r.stdout);
  assert.equal(r.status, fail ? 2 : 0, r.stdout + r.stderr);
  assert.equal(result.ok, !fail);
  return result;
}
test('10 teams, 3 snapshots, 30 bounded replays', async () => {
  assert.equal(scenarios.length, 10);
  for (const sc of scenarios)
    for (const step of [0, 1, 2]) {
      const { source, answers } = await example(sc.code, step);
      const a = assess(source, answers);
      assert.deepEqual(a.actions, []);
      assert.equal(a.liveWrites, false);
      assert(a.cards.every((c) => c.approval === null));
      assert.equal(a.cards.length, sc.titles.length);
      if (!step) assert.equal(a.queues.ask, source.items.length);
      if (step === 2) {
        assert.deepEqual(a.changed, ['S01']);
        assert.deepEqual(a.added, ['S99']);
        assert.deepEqual(a.absent, ['S03']);
        assert.equal(a.answers.records[0].owner, '');
      }
    }
});
test('ClickUp import has no assignments, only the simulated export has IDs', async () => {
  assert.equal(samples('studio', 0, true), read(file('examples/ClickUp-YARN.csv')));
  assert.equal(samples('studio'), read(file('examples/studio-export.csv')));
  await assert.rejects(inspect('sample', samples('studio', 0, true)), { code: 'E_REQUIRED' });
});
test('sparse exports never assign decision authority or carry unknown fields', async () => {
  const source = await inspect(
    'team',
    'Task ID,Task Name,Status,Assignees,Task Content,owner,extra\na,A,Done,[Lee],not-shared,Fake,nope',
  );
  const a = assess(source, template(source));
  assert.equal(a.answers.records[0].owner, '');
  assert.equal(a.queues.ask, 1);
  assert.equal(a.profile.ignored, 2);
  assert.deepEqual(a.profile.assignees, ['Lee']);
  assert(!JSON.stringify(source).includes('not-shared'));
  assert(!JSON.stringify(source).includes('Fake'));
});
test('mapping, reorder and equivalent formats give stable references', async () => {
  const a = await inspect('one', 'ID,Subject,State\n2,Two,A\n1,One,B', 'csv', {
    Subject: 'title',
  });
  const b = await inspect('one', 'id\ttitle\tstatus\n1\tOne\tB\n2\tTwo\tA', 'tsv');
  const c = await inspect(
    'one',
    JSON.stringify([
      { id: 1, title: 'One', status: 'B' },
      { id: 2, title: 'Two', status: 'A' },
    ]),
    'json',
  );
  assert.deepEqual(a.items, b.items);
  assert.deepEqual(b.items, c.items);
});
test('reject duplicate headers, IDs, unexpected keys, wrong project and invented risks', async () => {
  await assert.rejects(inspect('a', 'id,title,Task Name,status\n1,One,One,B'), {
    code: 'E_COLUMNS',
  });
  await assert.rejects(inspect('a', 'id,title,status\n1,One,B\n1,Two,B'), {
    code: 'E_DUPLICATE',
  });
  const { source, answers } = await example('studio', 1);
  for (const modify of [
    (a) => (a.approve = true),
    (a) => (a.project = 'wrong'),
    (a) => a.records.push(a.records[0]),
    (a) => (a.records[0].risk = 'safe'),
    (a) => (a.records[0].minutes = -1),
    (a) => (a.records[0].minutes = 0),
  ]) {
    const a = structuredClone(answers);
    modify(a);
    assert.throws(() => assess(source, a), { code: 'E_ANSWERS' });
  }
});
test('a change in content revokes old answers and preserves urgent prior use', async () => {
  const { source, answers } = await example('studio', 1);
  const next = await inspect('studio', samples('studio').replace('Основание', 'Новое основание'));
  assert.equal(next.items[1].id, source.items[1].id);
  const r = assess(next, answers);
  assert.deepEqual(r.changed, ['S02']);
  assert.equal(r.cards[1].queue, 'urgent');
  assert.equal(r.answers.records[1].risk, '?');
});
test('R3 separates execution, review and acceptance', async () => {
  const { source, answers } = await example('studio', 1),
    r = answers.records[4];
  r.validation = 'independent';
  for (const who of [r.owner, source.items[4].assignee, '']) {
    r.reviewer = who;
    assert(assess(source, answers).cards[4].checks.includes('separation'));
  }
  r.reviewer = 'Someone else';
  assert.equal(assess(source, answers).cards[4].queue, 'human');
  assert.equal(assess(source, answers).cards[4].approval, null);
});
test('unknown effort is not free time', async () => {
  const { source, answers } = await example('studio', 1);
  assert.deepEqual(assess(source, answers).workload, {
    known: 125,
    budget: 60,
    over: true,
    unknown: 0,
  });
  answers.budget = 125;
  answers.records[0].minutes = null;
  assert.equal(assess(source, answers).workload.over, null);
});
test('embedded source text stays data', async () => {
  const source = await inspect('team', 'id,title,status\na,</script><img src=x>,done');
  const html = renderPilot({ source, answers: template(source), fixture: null });
  assert(!html.includes('<img src=x>'));
  assert(!html.includes('unsafe-inline'));
});
test('CLI round trip, new input, stale decisions and refusal of altered history', (t) => {
  const dir = sandbox(t),
    f = path.join(dir, 'source.csv'),
    args = ['--source', 'source.csv', '--project', 'team'];
  fs.writeFileSync(f, samples('studio'));
  const a = run(dir, args);
  assert.equal(a.queues.ask, 12);
  assert.equal(read(f), samples('studio'));
  assert.equal(run(dir, args).operation, 'unchanged');
  const m = JSON.parse(read(a.answers));
  m.records[0].risk = 'R0';
  m.records[0].reliance = 'no';
  fs.writeFileSync(path.join(dir, 'edited.json'), JSON.stringify(m));
  const b = run(dir, [...args, '--answers', 'edited.json']);
  assert.equal(b.queues.draft, 1);
  fs.writeFileSync(f, samples('studio', 2));
  const c = run(dir, args);
  assert.equal(c.changed, 1);
  assert.equal(c.queues.draft, 0);
  assert.equal(run(dir, args).operation, 'unchanged');
  fs.writeFileSync(a.board, 'edited');
  assert.equal(run(dir, args, true).code, 'E_VERIFY');
  assert.equal(read(a.board), 'edited');
});
test('CLI does not mix fixture and real histories or write through links', (t) => {
  const dir = sandbox(t);
  run(dir, ['--out', 'lab']);
  assert.equal(
    run(
      dir,
      ['--source', file('examples/studio-export.csv'), '--project', 'studio', '--out', 'lab'],
      true,
    ).code,
    'E_SCOPE',
  );
  fs.symlinkSync(dir, path.join(dir, 'alias'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.equal(run(dir, ['--out', 'alias'], true).code, 'E_PATH');
});
