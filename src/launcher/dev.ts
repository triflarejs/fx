import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  accessSync,
  chmodSync,
  constants as fsConstants,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

import semver from 'semver';

import { LauncherError } from './errors.ts';
import {
  acquireInstallLock,
  atomicWriteFile,
  readVersionRecord,
  storePaths,
  versionDir,
  writeVersionRecord,
} from './store.ts';
import { binaryFilename, currentTarget } from './target.ts';
import type { Target } from './target.ts';
import { isSupportedExactVersion, unsupportedVersionError } from './version.ts';

export interface LocalDevOptions {
  force?: boolean;
  env?: NodeJS.ProcessEnv;
}

export interface LocalDevResult {
  version: string;
  installed: boolean;
  target: string;
  source: string;
  dev: true;
  linked?: boolean;
}

function executable(filePath: string): boolean {
  try {
    accessSync(filePath, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function newestIn(dir: string, target: Target): string | null {
  if (!existsSync(dir)) return null;
  const suffix = binaryFilename(target);
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return null;
  }
  const matches = names.filter((name) => {
    if (suffix === 'fx.exe') return name.startsWith('fx-') && name.endsWith('.exe');
    return name.startsWith('fx-') && !name.endsWith('.json') && !name.includes('.map');
  });
  if (matches.length === 0) return null;
  const files = matches
    .map((name) => path.join(dir, name))
    .filter((file) => existsSync(file) && statSync(file).isFile());
  if (files.length === 0) return null;
  files.sort((left, right) => statSync(right).mtimeMs - statSync(left).mtimeMs);
  return files[0] ?? null;
}

function builtBinaryIn(dir: string, target: Target): string | null {
  for (const folder of [path.join(dir, 'dist-binaries'), path.join(dir, 'build'), dir]) {
    const found = newestIn(folder, target);
    if (found !== null) return found;
  }
  for (const candidate of [path.join(dir, 'dist', 'main.js'), path.join(dir, 'src', 'main.ts')]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/** Resolve an explicit or default local dev binary to an absolute path. */
export function resolveDevBinary(cwd: string, explicitPath: string | undefined, selfPath: string): string {
  const target = currentTarget();
  let resolved: string | null;
  if (explicitPath !== undefined && explicitPath !== '') {
    const candidate = path.resolve(cwd, explicitPath);
    if (!existsSync(candidate)) {
      throw new LauncherError('FX_E_LAUNCHER', `Dev binary not found: ${explicitPath}`);
    }
    resolved = statSync(candidate).isDirectory() ? builtBinaryIn(candidate, target) : candidate;
    if (resolved === null) {
      throw new LauncherError('FX_E_LAUNCHER', `No built Fx binary found in ${explicitPath}.`);
    }
  } else {
    resolved = builtBinaryIn(cwd, target) ?? (existsSync(selfPath) ? path.resolve(selfPath) : null);
  }
  if (resolved === null || !existsSync(resolved) || !statSync(resolved).isFile()) {
    throw new LauncherError('FX_E_LAUNCHER', 'No local Fx build found. Build Fx or pass a binary path.');
  }
  return path.resolve(resolved);
}

function runVersion(candidate: string, file: string, env: NodeJS.ProcessEnv, flag: string): string | null {
  const commands: Array<{ command: string; args: string[] }> = [{ command: candidate, args: [flag] }];
  if (file.endsWith('.js') || file.endsWith('.ts')) {
    commands.push({ command: process.execPath, args: [file, flag] });
  }
  for (const item of commands) {
    try {
      const result = spawnSync(item.command, item.args, {
        env: { ...env, FX_LAUNCHED: '1', FX_LAUNCHER_SMOKE: '1' },
        encoding: 'utf8',
        timeout: 10_000,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      if (result.status !== 0) continue;
      const text = String(result.stdout ?? '').trim();
      const direct = semver.valid(text);
      if (direct !== null) return direct;
      const match = /(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)/u.exec(text);
      if (match !== null && semver.valid(match[1] ?? '') !== null) return semver.valid(match[1] ?? '');
    } catch {
      // Try the next way to run the candidate.
    }
  }
  return null;
}

/** Read the Fx version reported by a local binary. */
export function detectDevVersion(file: string, env: NodeJS.ProcessEnv = process.env): string {
  const absolute = path.resolve(file);
  const candidate = file.endsWith('.js') || file.endsWith('.ts') ? process.execPath : absolute;
  const version = executable(absolute)
    ? (runVersion(absolute, absolute, env, '--launcher-version') ?? runVersion(absolute, absolute, env, '--version'))
    : (runVersion(candidate, absolute, env, '--launcher-version') ?? runVersion(candidate, absolute, env, '--version'));
  if (version === null) {
    throw new LauncherError('FX_E_LAUNCHER', `Could not read the Fx version from ${absolute}.`);
  }
  if (!isSupportedExactVersion(version)) throw unsupportedVersionError(version);
  return version;
}

function gitCommitFor(file: string): string | null {
  let dir = path.dirname(path.resolve(file));
  for (;;) {
    if (existsSync(path.join(dir, '.git'))) break;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  try {
    const result = spawnSync('git', ['-C', dir, 'rev-parse', '--short=7', 'HEAD'], {
      encoding: 'utf8',
      timeout: 5_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    if (result.status !== 0) return null;
    const value = String(result.stdout ?? '').trim();
    return /^[0-9a-f]{4,}$/iu.test(value) ? value : null;
  } catch {
    return null;
  }
}

/** Turn a base version into a semver dev version, adding a git commit when available. */
export function devVersionFor(baseVersion: string, file: string): string {
  const parsed = semver.parse(baseVersion);
  if (parsed === null) throw unsupportedVersionError(baseVersion);
  const commit = gitCommitFor(file);
  const ids = parsed.prerelease.map(String);
  if (parsed.prerelease.length === 0) {
    ids.push('dev');
  } else if (!ids.includes('dev')) {
    ids.push('dev');
  }
  if (commit !== null) ids.push(commit);
  return `${parsed.major}.${parsed.minor}.${parsed.patch}-${ids.join('.')}`;
}

export function localDevVersion(file: string, env: NodeJS.ProcessEnv = process.env): string {
  return devVersionFor(detectDevVersion(file, env), file);
}

function stageDir(home: string, version: string): string {
  return path.join(
    storePaths(home).versionsDir,
    `.tmp-${version}-${process.pid}-${Math.random().toString(16).slice(2)}`,
  );
}

/** Copy a local dev binary into the launcher store as a dev version. */
export function installLocalDev(home: string, sourcePath: string, options: LocalDevOptions = {}): LocalDevResult {
  const source = path.resolve(sourcePath);
  const target = currentTarget();
  const version = localDevVersion(source, options.env);
  const existing = readVersionRecord(home, version);
  if (existing !== null && existing.dev !== true && existing.link === undefined && options.force !== true) {
    throw new LauncherError('FX_E_LAUNCHER', `Version ${version} already exists. Pass --force to replace it.`);
  }
  const releaseLock = acquireInstallLock(home, version);
  const staging = stageDir(home, version);
  try {
    const bytes = readFileSync(source);
    mkdirSync(staging, { recursive: true });
    const destination = path.join(staging, binaryFilename(target));
    writeFileSync(destination, bytes);
    try {
      chmodSync(destination, 0o755);
    } catch {
      // Windows uses file attributes, not mode bits.
    }
    const finalDir = versionDir(home, version);
    const oldDir = `${finalDir}.old-${process.pid}-${Date.now()}`;
    if (existsSync(finalDir)) renameSync(finalDir, oldDir);
    try {
      renameSync(staging, finalDir);
    } catch (error) {
      if (existsSync(oldDir) && !existsSync(finalDir)) renameSync(oldDir, finalDir);
      throw error;
    }
    writeVersionRecord(home, version, {
      schemaVersion: 1,
      version,
      target,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      installedAt: new Date().toISOString(),
      dev: true,
      source,
    });
    if (existsSync(oldDir)) rmSync(oldDir, { recursive: true, force: true });
    return { version, installed: true, target, source, dev: true };
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    throw error;
  } finally {
    releaseLock();
  }
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/gu, `'\\''`)}'`;
}

/** Link a working-tree binary to the launcher store so rebuilds run without reinstalling. */
export function linkLocalDev(home: string, sourcePath: string, options: LocalDevOptions = {}): LocalDevResult {
  const source = path.resolve(sourcePath);
  const target = currentTarget();
  const version = localDevVersion(source, options.env);
  const existing = readVersionRecord(home, version);
  if (existing !== null && existing.dev !== true && existing.link === undefined && options.force !== true) {
    throw new LauncherError('FX_E_LAUNCHER', `Version ${version} already exists. Pass --force to replace it.`);
  }
  const releaseLock = acquireInstallLock(home, version);
  try {
    const dir = versionDir(home, version);
    mkdirSync(dir, { recursive: true });
    let link = source;
    if (!executable(source)) {
      if (process.platform === 'win32') {
        throw new LauncherError('FX_E_LAUNCHER', `Dev binary is not executable: ${source}`);
      }
      if (!source.endsWith('.js') && !source.endsWith('.ts')) {
        throw new LauncherError('FX_E_LAUNCHER', `Dev binary is not executable: ${source}`);
      }
      const wrapper = path.join(dir, binaryFilename(target));
      const script = `#!/bin/sh\nexec ${shellQuote(process.execPath)} ${shellQuote(source)} "$@"\n`;
      atomicWriteFile(wrapper, script, 0o755);
      link = wrapper;
    }
    const bytes = readFileSync(source);
    writeVersionRecord(home, version, {
      schemaVersion: 1,
      version,
      target,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      installedAt: new Date().toISOString(),
      dev: true,
      link,
      source,
    });
    return { version, installed: true, target, source, dev: true, linked: true };
  } finally {
    releaseLock();
  }
}
