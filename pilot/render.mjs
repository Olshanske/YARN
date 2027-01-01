import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { json } from '../src/engine.mjs';
function read(k) {
  return readFileSync(new URL(k, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
}
const bundle = ['../src/engine.mjs', 'core.mjs', 'scenarios.mjs', 'view.js']
  .map((k) =>
    read(k)
      .replace(/^import [^;]*;\s*/gm, '')
      .replace(/^export /gm, ''),
  )
  .join('\n');
const shell = read('template.html').replace('__JS__', () => bundle);
const hash = (tag) =>
  createHash('sha256')
    .update(shell.split('<' + tag + '>')[1].split('</' + tag + '>')[0])
    .digest('base64');
const html = shell.replace('__SCRIPT__', hash('script')).replace('__STYLE__', hash('style'));
export function renderPilot(state) {
  return html.replace('__DATA__', () => json(state).replace(/</g, '\\u003c'));
}
