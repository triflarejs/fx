#!/usr/bin/env node
// Set the release version in package.json, package-lock.json, and product.yaml,
// then regenerate src/generated/product.ts. Semantic Release calls this from the
// prepare step because the package is not published to npm.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$/u.test(version)) {
  console.error('usage: node scripts/set-version.mjs <version>');
  process.exit(1);
}

function updateJson(file, mutate) {
  if (!existsSync(file)) return;
  const data = JSON.parse(readFileSync(file, 'utf8'));
  mutate(data);
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

updateJson(path.join(root, 'package.json'), (data) => {
  data.version = version;
});
updateJson(path.join(root, 'package-lock.json'), (data) => {
  data.version = version;
  if (data.packages && data.packages['']) data.packages[''].version = version;
});

const productFile = path.join(root, 'product.yaml');
if (existsSync(productFile)) {
  const text = readFileSync(productFile, 'utf8');
  const next = /^version:\s*.*$/mu.test(text)
    ? text.replace(/^version:\s*.*$/mu, `version: ${version}`)
    : `${text.trimEnd()}\nversion: ${version}\n`;
  writeFileSync(productFile, next);
}

const result = spawnSync(process.execPath, [path.join(root, 'scripts', 'build-product.mjs')], {
  stdio: 'inherit',
});
if (result.status !== 0) process.exit(result.status ?? 1);
console.log(`set version to ${version}`);
