import { mkdtempSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { expect, test } from 'rstack/test';

import { parseManifest, selectAsset } from '../../src/launcher/manifest.ts';
import { readConfig, readVersionRecord, acquireInstallLock } from '../../src/launcher/store.ts';

const fixtures = path.resolve(import.meta.dirname, '..', 'fixtures');

test('v1 manifest fixture stays compatible and ignores unknown fields', () => {
  const raw = readFileSync(path.join(fixtures, 'manifest.json'), 'utf8');
  const manifest = parseManifest(raw, 'fixture');
  expect(manifest.schemaVersion).toBe(1);
  expect(manifest.latest).toBe('3.0.0');
  expect(manifest.releases.length).toBe(3);
  const release = manifest.releases[0]!;
  expect(release.version).toBe('3.0.0');
  expect(release.yanked).toBe(false);
  expect((release as any).futureField).toBeUndefined();
  const asset = selectAsset(release, 'linux-x64');
  expect(asset.size).toBe(1);
  expect(asset.sha256.length).toBe(64);
});

test('manifest rejects a higher schemaVersion and a missing checksum', () => {
  const base = JSON.parse(readFileSync(path.join(fixtures, 'manifest.json'), 'utf8'));
  expect(() => parseManifest(JSON.stringify({ ...base, schemaVersion: 2 }), 'fixture')).toThrow(/schemaVersion/u);
  const broken = JSON.parse(JSON.stringify(base));
  delete broken.releases[0].assets['linux-x64'].sha256;
  expect(() => parseManifest(JSON.stringify(broken), 'fixture')).toThrow(/SHA-256/u);
});

test('v1 config fixture stays compatible and ignores unknown fields', () => {
  const home = mkdtempSync(path.join(os.tmpdir(), 'fx-contract-'));
  try {
    mkdirSync(home, { recursive: true });
    writeFileSync(path.join(home, 'config.json'), readFileSync(path.join(fixtures, 'config.json')));
    const config = readConfig(home);
    expect(config.schemaVersion).toBe(1);
    expect(config.default).toBe('3.0.0');
    expect(config.releaseUrl).toBe('https://github.com/triflarejs/fx/releases/download/manifest');
    expect((config as any).unknownField).toBeUndefined();
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('v1 version record fixture stays compatible and v2 is rejected', () => {
  const home = mkdtempSync(path.join(os.tmpdir(), 'fx-contract-'));
  try {
    const versionDir = path.join(home, 'versions', '3.0.0');
    mkdirSync(versionDir, { recursive: true });
    const raw = JSON.parse(readFileSync(path.join(fixtures, 'version.json'), 'utf8'));
    writeFileSync(path.join(versionDir, 'version.json'), JSON.stringify(raw));
    const record = readVersionRecord(home, '3.0.0');
    expect(record?.version).toBe('3.0.0');
    expect(record?.target).toBe('linux-x64');
    expect(record?.sha256.length).toBe(64);
    writeFileSync(path.join(versionDir, 'version.json'), JSON.stringify({ ...raw, schemaVersion: 2 }));
    expect(readVersionRecord(home, '3.0.0')).toBeNull();
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('a fresh install lock blocks a second lock and a stale lock is replaced', () => {
  const home = mkdtempSync(path.join(os.tmpdir(), 'fx-contract-'));
  try {
    const release = acquireInstallLock(home, '3.0.0');
    expect(() => acquireInstallLock(home, '3.0.0')).toThrow(/Another install/u);
    release();
    const lockPath = path.join(home, 'locks', 'install', '3.0.0');
    mkdirSync(lockPath, { recursive: true });
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    // Backdate the lock directory so it counts as stale.
    utimesSync(lockPath, old, old);
    const next = acquireInstallLock(home, '3.0.0');
    next();
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
