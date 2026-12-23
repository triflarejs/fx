#!/usr/bin/env node
// Build the v1 release manifest for one Fx release.
//
// Usage:
//   node scripts/build-manifest.mjs --version 3.0.0 --channel latest
//     --assets dist-binaries --out dist-binaries/manifest.json
//     [--previous previous/manifest.json] [--base-url <url>] [--allow-missing]
//
// Asset URLs point at the GitHub release tag `v<version>`. The manifest keeps
// releases from the previous rolling manifest, replacing the same version.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import semver from 'semver';

const TARGETS = [
  'linux-x64',
  'linux-x64-musl',
  'linux-arm64',
  'linux-arm64-musl',
  'darwin-x64',
  'darwin-arm64',
  'win32-x64',
];

function parseArgs(argv) {
  const options = {
    version: process.env.FX_RELEASE_VERSION ?? '',
    channel: process.env.FX_RELEASE_CHANNEL ?? 'latest',
    assets: process.env.FX_ASSETS_DIR ?? 'dist-binaries',
    out: process.env.FX_MANIFEST_OUT ?? 'dist-binaries/manifest.json',
    previous: process.env.FX_PREVIOUS_MANIFEST ?? '',
    baseUrl: process.env.FX_RELEASE_BASE ?? 'https://github.com/triflarejs/fx/releases/download',
    allowMissing: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--allow-missing') {
      options.allowMissing = true;
      continue;
    }
    if (
      arg === '--version' ||
      arg === '--channel' ||
      arg === '--assets' ||
      arg === '--out' ||
      arg === '--previous' ||
      arg === '--base-url'
    ) {
      const value = argv[index + 1];
      if (!value) {
        console.error(`${arg} needs a value`);
        process.exit(1);
      }
      index += 1;
      if (arg === '--version') options.version = value;
      if (arg === '--channel') options.channel = value;
      if (arg === '--assets') options.assets = value;
      if (arg === '--out') options.out = value;
      if (arg === '--previous') options.previous = value;
      if (arg === '--base-url') options.baseUrl = value;
      continue;
    }
    console.error(`unknown argument: ${arg}`);
    process.exit(1);
  }
  if (!options.version || semver.valid(options.version) === null) {
    console.error('--version must be a valid semantic version');
    process.exit(1);
  }
  if (!['latest', 'beta', 'alpha', 'dev'].includes(options.channel)) {
    console.error('--channel must be latest, beta, alpha, or dev');
    process.exit(1);
  }
  return options;
}

function assetName(version, target) {
  return `fx-${version}-${target}${target === 'win32-x64' ? '.exe' : ''}`;
}

function loadPrevious(file) {
  if (!file || !existsSync(file)) return null;
  const data = JSON.parse(readFileSync(file, 'utf8'));
  if (data?.schemaVersion !== 1 || !Array.isArray(data.releases)) return null;
  return data;
}

const options = parseArgs(process.argv.slice(2));
const assetDir = path.resolve(options.assets);
const previous = loadPrevious(options.previous ? path.resolve(options.previous) : '');
const tag = `v${options.version}`;
const assets = {};
const missing = [];

for (const target of TARGETS) {
  const name = assetName(options.version, target);
  const file = path.join(assetDir, name);
  if (!existsSync(file)) {
    missing.push(target);
    continue;
  }
  const bytes = readFileSync(file);
  assets[target] = {
    url: `${options.baseUrl.replace(/\/+$/u, '')}/${tag}/${name}`,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    size: bytes.length,
  };
}

if (missing.length > 0 && !options.allowMissing) {
  console.error(`missing release binaries for: ${missing.join(', ')}`);
  process.exit(1);
}
if (Object.keys(assets).length === 0) {
  console.error('no release binaries found in ' + assetDir);
  process.exit(1);
}

const releases = (previous?.releases ?? [])
  .filter((release) => release && release.version !== options.version)
  .map((release) => ({
    version: release.version,
    channel: release.channel ?? 'latest',
    publishedAt: release.publishedAt ?? new Date().toISOString(),
    ...(release.yanked === undefined ? {} : { yanked: Boolean(release.yanked) }),
    assets: release.assets ?? {},
  }));

releases.unshift({
  version: options.version,
  channel: options.channel,
  publishedAt: new Date().toISOString(),
  yanked: false,
  assets,
});
releases.sort((left, right) => semver.rcompare(left.version, right.version));

const previousLatest = previous?.latest;
let latest = options.version;
if (options.channel !== 'latest' && typeof previousLatest === 'string' && semver.valid(previousLatest) !== null) {
  latest = previousLatest;
}
const manifest = { schemaVersion: 1, latest, releases };

const output = path.resolve(options.out);
writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`wrote ${path.relative(process.cwd(), output)} (${releases.length} release(s), latest ${latest})`);
