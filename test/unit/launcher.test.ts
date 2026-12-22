import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { expect, test } from 'rstack/test';

import { parseManifest, resolveRelease, resolveAssetUrl, downloadAsset } from '../../src/launcher/manifest.ts';
import { findProjectPin } from '../../src/launcher/pin.ts';
import { parseSelector, isValidVersionSelector } from '../../src/launcher/selector.ts';
import { targetFor } from '../../src/launcher/target.ts';

test('selector parsing removes --fx-version and +alias tokens', () => {
  expect(parseSelector(['--fx-version', '3.0.0', 'test', '--filter', 'a'])).toEqual({
    selector: '3.0.0',
    argv: ['test', '--filter', 'a'],
    fromFlag: true,
  });
  expect(parseSelector(['--fx-version=^3.0.0', 'build'])).toEqual({
    selector: '^3.0.0',
    argv: ['build'],
    fromFlag: true,
  });
  expect(parseSelector(['+3.0.0', 'check'])).toEqual({
    selector: '3.0.0',
    argv: ['check'],
    fromFlag: true,
  });
  expect(parseSelector(['check'])).toEqual({ argv: ['check'], fromFlag: false });
  expect(() => parseSelector(['--fx-version', 'not-a-version'])).toThrow(/Invalid version/u);
  expect(() => parseSelector(['--fx-version'])).toThrow(/Missing value/u);
  expect(() => parseSelector(['--fx-version', '3.0.0', '--fx-version', '3.1.0'])).toThrow(/only once/u);
});

test('version selectors allow exact versions, ranges, and latest but reject junk and Fx 1/2', () => {
  expect(isValidVersionSelector('3.0.0')).toBe(true);
  expect(isValidVersionSelector('^3.0.0')).toBe(true);
  expect(isValidVersionSelector('latest')).toBe(true);
  expect(isValidVersionSelector('latest', false)).toBe(false);
  expect(isValidVersionSelector('nope')).toBe(false);
  expect(isValidVersionSelector('')).toBe(false);
  expect(isValidVersionSelector('1.2.3')).toBe(false);
  expect(isValidVersionSelector('2.9.0')).toBe(false);
  expect(isValidVersionSelector('^2.0.0')).toBe(false);
  expect(isValidVersionSelector('>=2.0.0')).toBe(false);
  expect(isValidVersionSelector('*')).toBe(false);
});

test('manifest resolution handles latest, exact, ranges, yanked releases, missing matches, and rejects Fx 1/2', () => {
  const manifest = parseManifest(
    JSON.stringify({
      schemaVersion: 1,
      latest: '4.1.0',
      releases: [
        { version: '4.1.0', yanked: false, assets: {} },
        { version: '3.9.0-beta.1', yanked: false, assets: {} },
        { version: '3.8.0', yanked: true, assets: {} },
        { version: '2.9.0-beta.1', yanked: false, assets: {} },
        { version: '2.8.0', yanked: true, assets: {} },
      ],
    }),
    'test',
  );
  expect(resolveRelease(manifest, 'latest').version).toBe('4.1.0');
  expect(resolveRelease(manifest, '4.1.0').version).toBe('4.1.0');
  expect(() => resolveRelease(manifest, '3.8.0')).toThrow(/yanked/u);
  expect(() => resolveRelease(manifest, '^3.8.0')).toThrow(/yanked/u);
  expect(resolveRelease(manifest, '^4.0.0').version).toBe('4.1.0');
  expect(resolveRelease(manifest, '>=3.9.0-beta.1 <4.0.0').version).toBe('3.9.0-beta.1');
  expect(() => resolveRelease(manifest, '^9.0.0')).toThrow(/No release matches/u);
  expect(() => resolveRelease(manifest, '2.9.0-beta.1')).toThrow(/unsupported/u);
  expect(() => resolveRelease(manifest, '^2.0.0')).toThrow(/unsupported/u);
  const oldLatest = parseManifest(
    JSON.stringify({
      schemaVersion: 1,
      latest: '2.0.0',
      releases: [{ version: '2.0.0', yanked: false, assets: {} }],
    }),
    'test',
  );
  expect(() => resolveRelease(oldLatest, 'latest')).toThrow(/unsupported/u);
});

test('project pin walks up, reads fx.yaml before fx.yml, and rejects latest', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'fx-pin-'));
  try {
    const nested = path.join(root, 'a', 'b');
    mkdirSync(nested, { recursive: true });
    writeFileSync(path.join(root, 'fx.yaml'), 'fx:\n  version: "^3.0.0"\n');
    writeFileSync(path.join(root, 'fx.yml'), 'fx:\n  version: "3.9.0"\n');
    const pin = await findProjectPin(nested);
    expect(pin?.version).toBe('^3.0.0');
    expect(pin?.file).toBe(path.join(root, 'fx.yaml'));

    const latestDir = path.join(root, 'latest');
    mkdirSync(latestDir, { recursive: true });
    writeFileSync(path.join(latestDir, 'fx.yaml'), 'fx:\n  version: latest\n');
    await expect(findProjectPin(latestDir)).rejects.toThrow(/cannot be "latest"/u);

    const badDir = path.join(root, 'bad');
    mkdirSync(badDir, { recursive: true });
    writeFileSync(path.join(badDir, 'fx.yml'), 'fx:\n  version: [1, 2]\n');
    await expect(findProjectPin(badDir)).rejects.toThrow(/Invalid fx.version/u);

    for (const old of ['1.2.3', '2.0.0', '^2.0.0', '>=2.0.0', '*']) {
      const oldDir = path.join(root, `old-${old.replace(/[^a-z0-9]/giu, '-')}`);
      mkdirSync(oldDir, { recursive: true });
      writeFileSync(path.join(oldDir, 'fx.yaml'), `fx:\n  version: "${old}"\n`);
      await expect(findProjectPin(oldDir)).rejects.toThrow(/unsupported/u);
    }

    const noVersionDir = path.join(root, 'noversion');
    mkdirSync(noVersionDir, { recursive: true });
    writeFileSync(path.join(noVersionDir, 'fx.yaml'), 'project:\n  name: Demo\n');
    expect(await findProjectPin(noVersionDir)).toBeNull();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('relative asset URLs resolve against the manifest URL', () => {
  const asset = resolveAssetUrl(
    { url: 'releases/3.0.0/fx-3.0.0-linux-x64', sha256: '0'.repeat(64), size: 1 },
    'https://example.test/fx/manifest.json',
  );
  expect(asset.href).toBe('https://example.test/fx/releases/3.0.0/fx-3.0.0-linux-x64');
  expect(() =>
    resolveAssetUrl(
      { url: 'http://example.test/fx.bin', sha256: '0'.repeat(64), size: 1 },
      'https://example.test/fx/manifest.json',
    ),
  ).toThrow(/HTTPS/u);
});

test('downloadAsset verifies size and SHA-256', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'fx-asset-'));
  try {
    const file = path.join(dir, 'bin');
    writeFileSync(file, 'hello');
    const url = pathToFileURL(file).href;
    const env = { FX_ALLOW_FILE_URL: '1' } as NodeJS.ProcessEnv;
    const digest = createHash('sha256').update('hello').digest('hex');
    const manifestUrl = pathToFileURL(path.join(dir, 'manifest.json')).href;
    const result = await downloadAsset({ url, sha256: digest, size: 5 }, manifestUrl, env);
    expect(Buffer.from(result.bytes).toString()).toBe('hello');
    await expect(downloadAsset({ url, sha256: '1'.repeat(64), size: 5 }, manifestUrl, env)).rejects.toThrow(
      /Checksum mismatch/u,
    );
    await expect(downloadAsset({ url, sha256: digest, size: 4 }, manifestUrl, env)).rejects.toThrow(
      /Checksum mismatch/u,
    );
    await expect(downloadAsset({ url, sha256: digest, size: 5 }, manifestUrl, {})).rejects.toThrow(
      /FX_ALLOW_FILE_URL/u,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Linux musl systems select the musl target', () => {
  expect(targetFor('linux', 'x64', false)).toBe('linux-x64');
  expect(targetFor('linux', 'x64', true)).toBe('linux-x64-musl');
  expect(targetFor('linux', 'arm64', true)).toBe('linux-arm64-musl');
  expect(targetFor('darwin', 'arm64', true)).toBe('darwin-arm64');
  expect(() => targetFor('linux', 's390x')).toThrow(/Unsupported/u);
});
