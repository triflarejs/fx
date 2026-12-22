#!/usr/bin/env node
// Set the release version in package.json, package-lock.json, and product.yaml,
// then regenerate src/generated/product.ts. Semantic Release calls this from the
// prepare step because the package is not published to npm.

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$/u.test(version)) {
  console.error('usage: node scripts/set-version.mjs <version>');
  process.exit(1);
}

function updateJson(file, mutate) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') return;
    throw error;
  }
  const data = JSON.parse(text);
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
let productText = null;
try {
  productText = readFileSync(productFile, 'utf8');
} catch (error) {
  if (error?.code !== 'ENOENT') throw error;
}
if (productText !== null) {
  const next = /^version:\s*.*$/mu.test(productText)
    ? productText.replace(/^version:\s*.*$/mu, `version: ${version}`)
    : `${productText.trimEnd()}\nversion: ${version}\n`;
  writeFileSync(productFile, next);
}

const result = spawnSync(process.execPath, [path.join(root, 'scripts', 'build-product.mjs')], {
  stdio: 'inherit',
});
if (result.status !== 0) process.exit(result.status ?? 1);
console.log(`set version to ${version}`);
