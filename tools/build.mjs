import { writeFileSync, readFileSync } from 'node:fs';
import { render } from '../src/render.mjs';
const path = new URL('../YARN.html', import.meta.url);
if (process.argv.includes('--check')) {
  if (readFileSync(path, 'utf8') !== render()) throw new Error('Rebuild YARN.html');
} else writeFileSync(path, render());
