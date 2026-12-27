import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { expect, test } from 'rstack/test';

import { FX_VERSION } from '../../src/generated/product.ts';
import { main } from '../../src/launcher/index.ts';
import { installRelease } from '../../src/launcher/install.ts';
import { loadManifest, resolveRelease } from '../../src/launcher/manifest.ts';
import { runSelf } from '../../src/launcher/self.ts';
import { getFxHome, storePaths } from '../../src/launcher/store.ts';
import { assetFilename, binaryFilename, currentTarget } from '../../src/launcher/target.ts';

function fakeBinary(version: string): string {
  return `#!/usr/bin/env node
import { appendFileSync, writeFileSync } from 'node:fs';
if (process.argv.includes('--launcher-version')) { process.stdout.write(${JSON.stringify(`${version}\\n`)}); process.exit(0); }
const capture = process.env.FX_CAPTURE_FILE;
if (capture) writeFileSync(capture, JSON.stringify({ version: ${JSON.stringify(version)}, argv: process.argv.slice(2), launched: process.env.FX_LAUNCHED ?? null, current: process.env.FX_CURRENT_VERSION ?? null }));
process.stdout.write(${JSON.stringify(`ran ${version}\\n`)});
`;
}

interface ReleaseFixture {
  dir: string;
  env: NodeJS.ProcessEnv;
  home: string;
  versions: Record<string, string>;
}

function makeFixture(versions: string[]): ReleaseFixture {
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-launcher-'));
  const releaseDir = path.join(base, 'release');
  const home = path.join(base, 'home');
  mkdirSync(releaseDir, { recursive: true });
  mkdirSync(home, { recursive: true });
  const releases = [];
  const files: Record<string, string> = {};
  const target = currentTarget();
  for (const version of versions) {
    const assetName = assetFilename(version, target);
    const file = path.join(releaseDir, assetName);
    const content = fakeBinary(version);
    writeFileSync(file, content);
    chmodSync(file, 0o755);
    files[version] = file;
    releases.push({
      version,
      channel: version.includes('-') ? 'beta' : 'latest',
      publishedAt: '2026-12-20T00:00:00Z',
      yanked: false,
      assets: {
        [target]: {
          url: assetName,
          sha256: createHash('sha256').update(content).digest('hex'),
          size: Buffer.byteLength(content),
        },
      },
    });
  }
  const sorted = [...releases].sort((left, right) => (left.version < right.version ? 1 : -1));
  const latest =
    releases
      .filter((entry) => !entry.version.includes('-'))
      .map((entry) => entry.version)
      .sort()
      .pop() ?? versions[0]!;
  writeFileSync(
    path.join(releaseDir, 'manifest.json'),
    JSON.stringify({ schemaVersion: 1, latest, releases: sorted }, null, 2),
  );
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    FX_HOME: home,
    FX_ALLOW_FILE_URL: '1',
    FX_RELEASE_URL: pathToFileURL(releaseDir).href,
  };
  return { dir: base, env, home, versions: files };
}

async function install(fixture: ReleaseFixture, version: string, force = false): Promise<void> {
  const url = fixture.env['FX_RELEASE_URL'] as string;
  const { manifest, url: manifestUrl } = await loadManifest(url, { env: fixture.env });
  const release = resolveRelease(manifest, version);
  await installRelease(fixture.home, release, manifestUrl.href, { force, env: fixture.env });
}

test('install writes the version binary and record, verifies the checksum, and never changes bin/fx', async () => {
  const fixture = makeFixture(['3.2.3']);
  try {
    const paths = storePaths(fixture.home);
    mkdirSync(paths.binDir, { recursive: true });
    writeFileSync(paths.binPath, 'sentinel');
    await install(fixture, '3.2.3');
    expect(existsSync(path.join(fixture.home, 'versions', '3.2.3', binaryFilename(currentTarget())))).toBe(true);
    const record = JSON.parse(readFileSync(path.join(fixture.home, 'versions', '3.2.3', 'version.json'), 'utf8'));
    expect(record.schemaVersion).toBe(1);
    expect(record.version).toBe('3.2.3');
    expect(record.target).toBe(`${process.platform}-${process.arch}`);
    expect(readFileSync(paths.binPath, 'utf8')).toBe('sentinel');
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('checksum mismatch fails with FX_E_CHECKSUM and installs nothing', async () => {
  const fixture = makeFixture(['3.2.3']);
  try {
    const manifestPath = path.join(fixture.dir, 'release', 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    manifest.releases[0].assets[currentTarget()].sha256 = 'f'.repeat(64);
    writeFileSync(manifestPath, JSON.stringify(manifest));
    const { manifest: parsed, url } = await loadManifest(fixture.env['FX_RELEASE_URL'] as string, { env: fixture.env });
    const release = resolveRelease(parsed, '3.2.3');
    await expect(installRelease(fixture.home, release, url.href, { env: fixture.env })).rejects.toMatchObject({
      code: 'FX_E_CHECKSUM',
    });
    expect(existsSync(path.join(fixture.home, 'versions', '3.2.3'))).toBe(false);
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('self install, list, default, and uninstall keep the store consistent', async () => {
  const fixture = makeFixture(['3.2.3', '3.3.0']);
  try {
    const lines: string[] = [];
    const errors: string[] = [];
    const options = {
      home: fixture.home,
      env: fixture.env,
      selfPath: path.join(fixture.dir, 'bin-launcher'),
      stdout: (line: string) => lines.push(line),
      stderr: (line: string) => errors.push(line),
    };
    writeFileSync(options.selfPath, fakeBinary('9.9.9'));
    chmodSync(options.selfPath, 0o755);

    expect(await runSelf(['install', '3.2.3', '--default'], options)).toBe(0);
    expect(await runSelf(['default'], options)).toBe(0);
    expect(lines.at(-1)).toContain('Default version: 3.2.3.');

    lines.length = 0;
    expect(await runSelf(['list', '--json'], options)).toBe(0);
    const listed = JSON.parse(lines.at(-1) as string);
    expect(listed.type).toBe('log');
    expect(listed.meta.default).toBe('3.2.3');
    expect(listed.meta.versions.map((entry: any) => entry.version)).toEqual(['3.2.3']);

    // The default cannot be uninstalled.
    expect(await runSelf(['uninstall', '3.2.3'], options)).toBe(1);
    expect(errors.join(' ').replace(/\s+/gu, ' ')).toMatch(/default version/u);

    expect(await runSelf(['install', '3.3.0'], options)).toBe(0);
    expect(await runSelf(['default', '3.3.0'], options)).toBe(0);
    expect(await runSelf(['uninstall', '3.2.3'], options)).toBe(0);
    expect(existsSync(path.join(fixture.home, 'versions', '3.2.3'))).toBe(false);

    // A range entered through the install command resolves through the manifest.
    lines.length = 0;
    expect(await runSelf(['install', '^3.2.0', '--json'], options)).toBe(0);
    expect(JSON.parse(lines.at(-1) as string).meta.version).toBe('3.3.0');
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('launcher commands update bin/fx only when asked, keep a previous copy, and roll back', async () => {
  const fixture = makeFixture(['3.2.3', '3.3.0']);
  try {
    await install(fixture, '3.2.3');
    await install(fixture, '3.3.0');
    const paths = storePaths(fixture.home);
    mkdirSync(paths.binDir, { recursive: true });
    writeFileSync(paths.binPath, 'old-launcher');
    const lines: string[] = [];
    const options = {
      home: fixture.home,
      env: fixture.env,
      selfPath: path.join(fixture.home, 'versions', '3.2.3', binaryFilename(currentTarget())),
      stdout: (line: string) => lines.push(line),
      stderr: () => {},
    };

    const useFile = (version: string) =>
      readFileSync(path.join(fixture.home, 'versions', version, binaryFilename(currentTarget())), 'utf8');
    expect(await runSelf(['launcher', 'use', '3.2.3'], options)).toBe(0);
    expect(readFileSync(paths.binPath, 'utf8')).toBe(useFile('3.2.3'));
    expect(readFileSync(paths.binPrevPath, 'utf8')).toBe('old-launcher');

    expect(await runSelf(['launcher', 'use', '3.3.0'], options)).toBe(0);
    expect(readFileSync(paths.binPath, 'utf8')).toBe(useFile('3.3.0'));
    expect(readFileSync(paths.binPrevPath, 'utf8')).toBe(useFile('3.2.3'));

    expect(await runSelf(['launcher', 'rollback'], options)).toBe(0);
    expect(readFileSync(paths.binPath, 'utf8')).toBe(useFile('3.2.3'));

    lines.length = 0;
    expect(await runSelf(['launcher', 'update'], options)).toBe(0);
    expect(lines.at(-1)).toMatch(/Launcher updated to Fx 3\.3\.0/u);
    expect(readFileSync(paths.binPath, 'utf8')).toBe(useFile('3.3.0'));
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('repair copies the running binary to bin/fx and works offline', async () => {
  const fixture = makeFixture(['3.2.3']);
  try {
    await install(fixture, '3.2.3');
    const paths = storePaths(fixture.home);
    mkdirSync(paths.binDir, { recursive: true });
    writeFileSync(paths.binPath, 'broken');
    const good = path.join(fixture.home, 'versions', '3.2.3', binaryFilename(currentTarget()));
    const lines: string[] = [];
    expect(
      await runSelf(['repair'], {
        home: fixture.home,
        env: fixture.env,
        selfPath: good,
        stdout: (line) => lines.push(line),
        stderr: () => {},
      }),
    ).toBe(0);
    expect(readFileSync(paths.binPath, 'utf8')).toBe(readFileSync(good, 'utf8'));
    expect(readFileSync(paths.binPrevPath, 'utf8')).toBe('broken');
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('version precedence is selector, FX_VERSION, pin, then config default, with installed runs offline', async () => {
  const fixture = makeFixture(['3.0.5', '3.1.0', '3.2.0', '4.0.0']);
  try {
    await install(fixture, '3.0.5');
    await install(fixture, '3.1.0');
    await install(fixture, '3.2.0');
    await install(fixture, '4.0.0');
    const project = path.join(fixture.dir, 'project');
    mkdirSync(project, { recursive: true });
    writeFileSync(path.join(project, 'fx.yaml'), 'fx:\n  version: "^3.1.0"\n');
    const configPath = storePaths(fixture.home).config;
    writeFileSync(configPath, JSON.stringify({ schemaVersion: 1, default: '4.0.0' }));
    const launcher = path.join(fixture.dir, 'launcher');
    writeFileSync(launcher, 'not used');
    chmodSync(launcher, 0o755);

    const run = async (argv: string[], env: NodeJS.ProcessEnv = {}) => {
      const capture = path.join(fixture.dir, `capture-${Math.random().toString(16).slice(2)}.json`);
      const code = await main(argv, {
        env: { ...fixture.env, ...env, FX_CAPTURE_FILE: capture },
        cwd: project,
        selfPath: launcher,
        stdout: () => {},
        stderr: () => {},
      });
      const data = existsSync(capture) ? JSON.parse(readFileSync(capture, 'utf8')) : null;
      return { code, data };
    };

    // Pin range picks the highest installed matching version without the network.
    const offlineEnv = { FX_RELEASE_URL: 'file:///missing' };
    let result = await run(['check', '--flag'], offlineEnv);
    expect(result.code).toBe(0);
    expect(result.data.version).toBe('3.2.0');
    expect(result.data.argv).toEqual(['check', '--flag']);
    expect(result.data.launched).toBe('1');
    expect(result.data.current).toBe('3.2.0');

    // FX_VERSION beats the pin (use a version different from the current build).
    result = await run(['check'], { ...offlineEnv, FX_VERSION: '3.0.5' });
    expect(result.data.version).toBe('3.0.5');

    // The selector flag beats FX_VERSION and the pin, and is stripped from argv.
    result = await run(['--fx-version', '4.0.0', 'build', 'x'], { ...offlineEnv, FX_VERSION: '3.0.5' });
    expect(result.data.version).toBe('4.0.0');
    expect(result.data.argv).toEqual(['build', 'x']);

    // config.default is used when there is no pin, env, or flag.
    const noPin = path.join(fixture.dir, 'nopin');
    mkdirSync(noPin, { recursive: true });
    const capture = path.join(fixture.dir, 'capture-default.json');
    const code = await main(['check'], {
      env: { ...fixture.env, ...offlineEnv, FX_CAPTURE_FILE: capture },
      cwd: noPin,
      selfPath: launcher,
      stdout: () => {},
      stderr: () => {},
    });
    expect(code).toBe(0);
    expect(JSON.parse(readFileSync(capture, 'utf8')).version).toBe('4.0.0');
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('a selector flag auto-installs a missing version; env and pin never auto-install', async () => {
  const fixture = makeFixture(['3.2.3']);
  try {
    const project = path.join(fixture.dir, 'project');
    mkdirSync(project, { recursive: true });
    const launcher = path.join(fixture.dir, 'launcher');
    writeFileSync(launcher, 'not used');
    chmodSync(launcher, 0o755);
    const paths = storePaths(fixture.home);
    mkdirSync(paths.binDir, { recursive: true });
    writeFileSync(paths.binPath, 'sentinel');

    // FX_VERSION does not auto-install.
    const capture = path.join(fixture.dir, 'capture.json');
    let code = await main(['check'], {
      env: { ...fixture.env, FX_VERSION: '3.2.3', FX_CAPTURE_FILE: capture },
      cwd: project,
      selfPath: launcher,
      stdout: () => {},
      stderr: () => {},
    });
    expect(code).toBe(1);
    expect(existsSync(path.join(fixture.home, 'versions', '3.2.3'))).toBe(false);

    // The flag does auto-install and leaves bin/fx alone.
    code = await main(['--fx-version', '3.2.3', 'check'], {
      env: { ...fixture.env, FX_CAPTURE_FILE: capture },
      cwd: project,
      selfPath: launcher,
      stdout: () => {},
      stderr: () => {},
    });
    expect(code).toBe(0);
    expect(existsSync(path.join(fixture.home, 'versions', '3.2.3'))).toBe(true);
    expect(JSON.parse(readFileSync(capture, 'utf8')).version).toBe('3.2.3');
    expect(readFileSync(paths.binPath, 'utf8')).toBe('sentinel');
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('non-interactive runs without any version fail with the exact install command', async () => {
  const fixture = makeFixture(['3.2.3']);
  try {
    const project = path.join(fixture.dir, 'project');
    mkdirSync(project, { recursive: true });
    const lines: string[] = [];
    const code = await main([], {
      env: { ...fixture.env, FX_NO_PROMPT: '1' },
      cwd: project,
      selfPath: path.join(fixture.dir, 'launcher'),
      stdout: (line) => lines.push(line),
      stderr: (line) => lines.push(line),
    });
    expect(code).toBe(1);
    expect(lines.join('\n')).toContain('No Fx version selected');
    expect(lines.join('\n')).toContain('fx self default <v>');
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('a version binary inside the store forwards self commands to bin/fx', async () => {
  const fixture = makeFixture(['3.2.3']);
  try {
    await install(fixture, '3.2.3');
    const paths = storePaths(fixture.home);
    mkdirSync(paths.binDir, { recursive: true });
    const capture = path.join(fixture.dir, 'forwarded.json');
    const marker = `#!/usr/bin/env node
const fs = require('node:fs');
fs.writeFileSync(${JSON.stringify(capture)}, JSON.stringify({ argv: process.argv.slice(2), fx_launched: process.env.FX_LAUNCHED ?? null }));
`;
    writeFileSync(paths.binPath, marker);
    chmodSync(paths.binPath, 0o755);
    const versionBinary = path.join(fixture.home, 'versions', '3.2.3', binaryFilename(currentTarget()));
    const code = await main(['self', 'list'], {
      env: { ...fixture.env },
      cwd: fixture.dir,
      selfPath: versionBinary,
      stdout: () => {},
      stderr: () => {},
    });
    expect(code).toBe(0);
    const data = JSON.parse(readFileSync(capture, 'utf8'));
    expect(data.argv).toEqual(['self', 'list']);
    expect(data.fx_launched).toBeNull();
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('self help and command help use the LibConsole help layout', async () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-self-help-'));
  try {
    const lines: string[] = [];
    const options = {
      home: base,
      env: { ...process.env, FX_HOME: base },
      selfPath: path.join(base, 'launcher'),
      stdout: (line: string) => lines.push(line),
      stderr: () => {},
    };
    expect(await runSelf(['--help'], options)).toBe(0);
    const help = lines.join('\n');
    expect(help).toContain(`Triflare Fx ${FX_VERSION}`);
    expect(help).toContain('Usage\n  fx self <command> [options]');
    expect(help).toContain('Commands');
    expect(help).toContain('Options');
    expect(help).toContain('install');

    lines.length = 0;
    expect(await runSelf(['install', '--help'], options)).toBe(0);
    const installHelp = lines.join('\n');
    expect(installHelp).toContain('Usage\n  fx self install [version] [options]');
    expect(installHelp).toContain('--default');
    expect(installHelp).toContain('Examples');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('normal commands and --version run with a read-only home', async () => {
  if (process.platform === 'win32') return;
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-readonly-home-'));
  try {
    const home = path.join(base, 'home');
    mkdirSync(home, { recursive: true });
    const project = path.join(base, 'project');
    mkdirSync(path.join(project, 'src'), { recursive: true });
    writeFileSync(path.join(project, 'fx.yaml'), `fx:\n  version: ${JSON.stringify(FX_VERSION)}\n`);
    writeFileSync(path.join(project, 'src', 'main.tfx'), 'when greenFlag {\n}\n');
    const launcher = path.join(base, 'launcher');
    writeFileSync(launcher, fakeBinary(FX_VERSION));
    chmodSync(launcher, 0o755);
    chmodSync(home, 0o555);
    const lines: string[] = [];
    const options = {
      env: { ...process.env, FX_HOME: home, FX_NO_PROMPT: '1', FX_RELEASE_URL: 'file:///missing' },
      cwd: project,
      selfPath: launcher,
      stdout: (line: string) => lines.push(line),
      stderr: (line: string) => lines.push(line),
    };
    expect(await main(['--version'], options)).toBe(0);
    expect(lines.join('\n')).toContain(FX_VERSION);
    expect(await main(['check'], options)).toBe(0);
    expect(existsSync(path.join(home, 'bin'))).toBe(false);
  } finally {
    try {
      chmodSync(path.join(base, 'home'), 0o755);
    } catch {
      // The directory may already be writable.
    }
    rmSync(base, { recursive: true, force: true });
  }
});

test('getFxHome honours FX_HOME', () => {
  expect(getFxHome({ FX_HOME: '/tmp/custom-fx' } as NodeJS.ProcessEnv)).toBe('/tmp/custom-fx');
});

test('launcher rejects Fx 1 and 2 pins, environment versions, selectors, and defaults', async () => {
  const fixture = makeFixture(['2.0.0', '3.2.3']);
  try {
    const project = path.join(fixture.dir, 'project');
    mkdirSync(project, { recursive: true });
    const launcher = path.join(fixture.dir, 'launcher');
    writeFileSync(launcher, 'not used');
    chmodSync(launcher, 0o755);
    const lines: string[] = [];
    const run = (argv: string[], env: NodeJS.ProcessEnv = {}, cwd = project) =>
      main(argv, {
        env: { ...fixture.env, ...env },
        cwd,
        selfPath: launcher,
        stdout: (line) => lines.push(line),
        stderr: (line) => lines.push(line),
      });

    writeFileSync(path.join(project, 'fx.yaml'), 'fx:\n  version: "2.0.0"\n');
    expect(await run(['check'])).toBe(2);
    expect(lines.join('\n')).toMatch(/unsupported/u);
    expect(lines.join('\n')).toMatch(/Fx 3 or newer/u);

    writeFileSync(path.join(project, 'fx.yaml'), 'fx:\n  version: "^2.0.0"\n');
    expect(await run(['check'])).toBe(2);
    expect(lines.join('\n')).toMatch(/unsupported/u);

    lines.length = 0;
    expect(await run(['check'], { FX_VERSION: '2.0.0' })).toBe(2);
    expect(lines.join('\n')).toMatch(/unsupported/u);

    lines.length = 0;
    expect(await run(['--fx-version', '2.0.0', 'check'])).toBe(2);
    expect(lines.join('\n')).toMatch(/unsupported/u);
    expect(existsSync(path.join(fixture.home, 'versions', '2.0.0'))).toBe(false);

    const noPin = path.join(fixture.dir, 'nopin');
    mkdirSync(noPin, { recursive: true });
    writeFileSync(storePaths(fixture.home).config, JSON.stringify({ schemaVersion: 1, default: '2.0.0' }));
    lines.length = 0;
    expect(await run(['check'], {}, noPin)).toBe(2);
    expect(lines.join('\n')).toMatch(/unsupported/u);
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('self install and default reject Fx 1 and 2 versions', async () => {
  const fixture = makeFixture(['2.0.0', '3.2.3']);
  try {
    const lines: string[] = [];
    const options = {
      home: fixture.home,
      env: fixture.env,
      selfPath: path.join(fixture.dir, 'bin-launcher'),
      stdout: (line: string) => lines.push(line),
      stderr: (line: string) => lines.push(line),
    };
    writeFileSync(options.selfPath, fakeBinary('3.0.0'));
    chmodSync(options.selfPath, 0o755);
    expect(await runSelf(['install', '2.0.0'], options)).toBe(2);
    expect(lines.join('\n')).toMatch(/unsupported/u);
    expect(existsSync(path.join(fixture.home, 'versions', '2.0.0'))).toBe(false);

    lines.length = 0;
    expect(await runSelf(['install', '^2.0.0'], options)).toBe(2);
    expect(lines.join('\n')).toMatch(/unsupported/u);

    lines.length = 0;
    expect(await runSelf(['default', '2.0.0'], options)).toBe(2);
    expect(lines.join('\n')).toMatch(/unsupported/u);
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});
