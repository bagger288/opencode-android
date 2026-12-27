#!/usr/bin/env node
// Extract the web UI archive embedded in an upstream OpenCode CLI executable.
//
// The CLI embeds the built web app as one binary file:
//   u32le indexLength | JSON index (key -> [offset, length]) | brotli bodies
// (see packages/cli/src/app-archive.ts in anomalyco/opencode).
//
// Usage: extract-webui.mjs <opencode-binary> <outdir>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [exe, out] = process.argv.slice(2);
if (!exe || !out) {
  console.error('usage: extract-webui.mjs <opencode-binary> <outdir>');
  process.exit(2);
}

const data = fs.readFileSync(exe);
const needle = Buffer.from('"index.html":[');
const jsonStart = Buffer.from('{"');

let index = null;
let body = 0;
for (let pos = data.indexOf(needle); pos >= 0; pos = data.indexOf(needle, pos + 1)) {
  const start = data.lastIndexOf(jsonStart, pos);
  if (start < 4) continue;
  const len = data.readUInt32LE(start - 4);
  if (len < 2 || start + len > data.length) continue;

  let candidate;
  try {
    candidate = JSON.parse(data.subarray(start, start + len).toString('utf8'));
  } catch {
    continue;
  }
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
  if (!candidate['index.html']) continue;

  let valid = true;
  for (const [key, entry] of Object.entries(candidate)) {
    if (
      !key ||
      key.startsWith('/') ||
      key.includes('\\') ||
      key.split('/').some((part) => part === '' || part === '.' || part === '..') ||
      !Array.isArray(entry) ||
      entry.length !== 2 ||
      !Number.isInteger(entry[0]) ||
      !Number.isInteger(entry[1]) ||
      entry[0] < 0 ||
      entry[1] <= 0
    ) {
      valid = false;
      break;
    }
  }
  if (!valid) continue;

  index = candidate;
  body = start + len;
  break;
}

if (!index) {
  console.error('embedded web UI archive not found in ' + exe);
  process.exit(1);
}

const root = path.resolve(out);
fs.mkdirSync(root, { recursive: true });
let files = 0;
let bytes = 0;
for (const key of Object.keys(index).sort()) {
  const [offset, length] = index[key];
  if (body + offset + length > data.length) {
    console.error('archive entry out of bounds: ' + key);
    process.exit(1);
  }
  let raw;
  try {
    raw = zlib.brotliDecompressSync(data.subarray(body + offset, body + offset + length));
  } catch (err) {
    console.error('cannot decompress ' + key + ': ' + err.message);
    process.exit(1);
  }
  const dst = path.resolve(root, ...key.split('/'));
  if (!dst.startsWith(root + path.sep)) {
    console.error('archive entry escapes output dir: ' + key);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, raw);
  files++;
  bytes += raw.length;
}
console.log(`extracted ${files} files (${bytes} bytes)`);
