import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { selfTest, json, proposal, labRow } from './engine.mjs';
function read(name) {
  return readFileSync(new URL(name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
}
const inline = read('ui.html')
  .replace('__ENGINE__', () => read('engine.mjs').replace(/^export /gm, ''))
  .replace('__CONTROLLER__', () => read('controller.js'));
function hashInline(tag) {
  const blocks = inline.split('<' + tag + '>');
  if (blocks.length !== 2) throw new Error('Expected one inline ' + tag);
  return createHash('sha256')
    .update(blocks[1].split('</' + tag + '>')[0])
    .digest('base64');
}
const tpl = inline
  .replace('__SCRIPT_HASH__', hashInline('script'))
  .replace('__STYLE_HASH__', hashInline('style'));
const first = read('../examples/first.csv'),
  second = read('../examples/second.csv');
export const demo = await selfTest(first);
export const demoData = { first, second, id: demo.id };
export function render(now = null, report = null) {
  const payload = json({ demo: demoData, now, report }).replace(/</g, '\\u003c');
  return tpl.replace('__SEED__', () => payload);
}
export function files(now, r) {
  return {
    'snapshot.json': json(now),
    'report.json': json(r),
    'shadow-lab.json': json(now.rows.map(labRow)),
    'migration-proposal.json': json(proposal(now, r)),
    'board.html': render(now, r),
  };
}
