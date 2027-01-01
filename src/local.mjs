import fs from 'node:fs';
import path from 'node:path';
import { expect, unpack } from './engine.mjs';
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
export { stat, safeDir, read, sourceFile };
