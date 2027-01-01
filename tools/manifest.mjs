import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const path = (k) => new URL('../' + k, import.meta.url);
const keys = [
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
const out =
  JSON.stringify(
    Object.fromEntries(
      keys.map((k) => [
        k,
        createHash('sha256')
          .update(readFileSync(path(k)))
          .digest('hex'),
      ]),
    ),
    null,
    2,
  ) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(path('runtime.json'), 'utf8') !== out)
    throw Error('Release manifest is stale');
} else writeFileSync(path('runtime.json'), out);
