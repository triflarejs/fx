import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { PRODUCT } from '../generated/product.ts';
import { LauncherError } from './errors.ts';
import { binaryFilename } from './target.ts';

export const STORE_SCHEMA_VERSION = 1;
export const LOCK_STALE_MS = 60 * 60 * 1000;

export interface StoreConfig {
  schemaVersion: 1;
  default?: string;
  releaseUrl?: string;
}

export interface VersionRecord {
  schemaVersion: 1;
  version: string;
  target: string;
  sha256: string;
  installedAt: string;
  dev?: boolean;
  link?: string;
  source?: string;
}

export interface InstalledVersion {
  version: string;
  target: string;
  installedAt: string;
  binaryPath: string;
  dev: boolean;
  link?: string;
  source?: string;
}

export interface StorePaths {
  home: string;
  config: string;
  binDir: string;
  binPath: string;
  binPrevPath: string;
  versionsDir: string;
  downloadsDir: string;
  locksDir: string;
}

export function getFxHome(env: NodeJS.ProcessEnv = process.env): string {
  const override = env['FX_HOME'];
  if (typeof override === 'string' && override.trim() !== '') return path.resolve(override.trim());
  return path.join(os.homedir(), '.fx');
}

export function storePaths(home: string = getFxHome()): StorePaths {
  const binary = binaryFilename(`${process.platform}-${process.arch}`);
  const binDir = path.join(home, 'bin');
  return {
    home,
    config: path.join(home, 'config.json'),
    binDir,
    binPath: path.join(binDir, binary),
    binPrevPath: path.join(binDir, `${binary}.prev`),
    versionsDir: path.join(home, 'versions'),
    downloadsDir: path.join(home, 'downloads'),
    locksDir: path.join(home, 'locks'),
  };
}

export function defaultReleaseUrl(): string {
  const defaults = PRODUCT.extra['defaults'];
  if (defaults && typeof defaults === 'object' && !Array.isArray(defaults)) {
    const value = (defaults as Record<string, unknown>)['releaseUrl'];
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return 'https://github.com/triflarejs/fx/releases/download/manifest';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function readConfig(home: string): StoreConfig {
  const { config } = storePaths(home);
  if (!existsSync(config)) return { schemaVersion: STORE_SCHEMA_VERSION };
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(config, 'utf8'));
  } catch (error) {
    throw new LauncherError('FX_E_CONFIG', `Could not read ${config}: ${(error as Error).message}`);
  }
  if (!isObject(parsed)) throw new LauncherError('FX_E_CONFIG', `${config} must contain an object.`);
  if (parsed['schemaVersion'] !== STORE_SCHEMA_VERSION) {
    throw new LauncherError('FX_E_CONFIG', `${config} has an unsupported schemaVersion.`);
  }
  const result: StoreConfig = { schemaVersion: STORE_SCHEMA_VERSION };
  if (typeof parsed['default'] === 'string' && parsed['default'] !== '') result.default = parsed['default'];
  if (typeof parsed['releaseUrl'] === 'string' && parsed['releaseUrl'] !== '') {
    result.releaseUrl = parsed['releaseUrl'];
  }
  return result;
}

export function atomicWriteFile(filePath: string, data: string | Uint8Array, mode?: number): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const temp = `${filePath}.tmp-${process.pid}-${Math.random().toString(16).slice(2)}`;
  writeFileSync(temp, data);
  if (mode !== undefined) chmodSync(temp, mode);
  try {
    renameSync(temp, filePath);
  } catch (error) {
    // Windows cannot rename over an existing file in all cases.
    try {
      if (existsSync(filePath)) unlinkSync(filePath);
      renameSync(temp, filePath);
    } catch {
      rmSync(temp, { force: true });
      throw error;
    }
  }
}

export function writeConfig(home: string, config: StoreConfig): void {
  atomicWriteFile(storePaths(home).config, `${JSON.stringify(config, null, 2)}\n`);
}

export function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) end -= 1;
  return value.slice(0, end);
}

export function releaseUrlFor(home: string, env: NodeJS.ProcessEnv = process.env): string {
  const fromEnv = env['FX_RELEASE_URL'];
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return trimTrailingSlashes(fromEnv.trim());
  const config = readConfig(home);
  if (config.releaseUrl !== undefined) return trimTrailingSlashes(config.releaseUrl);
  const base = defaultReleaseUrl();
  if (base === '') throw new LauncherError('FX_E_NO_RELEASE_URL', 'No release URL configured.');
  return trimTrailingSlashes(base);
}

export function versionDir(home: string, version: string): string {
  return path.join(storePaths(home).versionsDir, version);
}

export function versionBinaryPath(home: string, version: string, target?: string): string {
  const binary = binaryFilename(target ?? `${process.platform}-${process.arch}`);
  return path.join(versionDir(home, version), binary);
}

export function readVersionRecord(home: string, version: string): VersionRecord | null {
  const file = path.join(versionDir(home, version), 'version.json');
  if (!existsSync(file)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
  if (!isObject(parsed) || parsed['schemaVersion'] !== STORE_SCHEMA_VERSION) return null;
  if (typeof parsed['version'] !== 'string' || typeof parsed['target'] !== 'string') return null;
  if (typeof parsed['sha256'] !== 'string' || typeof parsed['installedAt'] !== 'string') return null;
  const record: VersionRecord = {
    schemaVersion: STORE_SCHEMA_VERSION,
    version: parsed['version'],
    target: parsed['target'],
    sha256: parsed['sha256'],
    installedAt: parsed['installedAt'],
  };
  if (parsed['dev'] === true) record.dev = true;
  if (typeof parsed['link'] === 'string' && parsed['link'] !== '') record.link = parsed['link'];
  if (typeof parsed['source'] === 'string' && parsed['source'] !== '') record.source = parsed['source'];
  return record;
}

export function writeVersionRecord(home: string, version: string, record: VersionRecord): void {
  atomicWriteFile(path.join(versionDir(home, version), 'version.json'), `${JSON.stringify(record, null, 2)}\n`);
}

export function binaryPathForVersion(
  home: string,
  version: string,
  record: VersionRecord | null = readVersionRecord(home, version),
): string {
  if (record !== null && record.link !== undefined) return record.link;
  return versionBinaryPath(home, version, record?.target);
}

export function isInstalled(home: string, version: string): boolean {
  const record = readVersionRecord(home, version);
  if (record === null) return false;
  return existsSync(binaryPathForVersion(home, version, record));
}

export function listInstalled(home: string): InstalledVersion[] {
  const dir = storePaths(home).versionsDir;
  if (!existsSync(dir)) return [];
  const entries: InstalledVersion[] = [];
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  for (const name of names.sort()) {
    if (name.startsWith('.')) continue;
    const record = readVersionRecord(home, name);
    if (record === null) continue;
    const binaryPath = binaryPathForVersion(home, name, record);
    if (!existsSync(binaryPath)) continue;
    entries.push({
      version: record.version,
      target: record.target,
      installedAt: record.installedAt,
      binaryPath,
      dev: record.dev === true,
      ...(record.link === undefined ? {} : { link: record.link }),
      ...(record.source === undefined ? {} : { source: record.source }),
    });
  }
  return entries;
}

export function acquireInstallLock(home: string, version: string): () => void {
  const dir = path.join(storePaths(home).locksDir, 'install', version);
  mkdirSync(path.dirname(dir), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      mkdirSync(dir);
      return () => rmSync(dir, { recursive: true, force: true });
    } catch (error: any) {
      if (error?.code !== 'EEXIST') throw error;
      let stale: boolean;
      try {
        stale = Date.now() - statSync(dir).mtimeMs > LOCK_STALE_MS;
      } catch {
        stale = true;
      }
      if (stale) {
        rmSync(dir, { recursive: true, force: true });
        continue;
      }
      throw new LauncherError('FX_E_LOCKED', `Another install of ${version} is running.`);
    }
  }
  throw new LauncherError('FX_E_LOCKED', `Another install of ${version} is running.`);
}

export function cleanupOldBinaries(home: string): void {
  const { binDir } = storePaths(home);
  if (!existsSync(binDir)) return;
  let names: string[];
  try {
    names = readdirSync(binDir);
  } catch {
    return;
  }
  for (const name of names) {
    if (/^fx(\.exe)?\.old-/u.test(name)) {
      try {
        rmSync(path.join(binDir, name), { force: true });
      } catch {
        // The file may still be in use on Windows.
      }
    }
  }
}

export function copyExecutable(source: string, destination: string): void {
  mkdirSync(path.dirname(destination), { recursive: true });
  copyFileSync(source, destination);
  try {
    chmodSync(destination, 0o755);
  } catch {
    // Windows uses file attributes, not mode bits.
  }
}

/** Copy a binary over bin/fx. The running launcher is never the destination. */
export function replaceBinLauncher(home: string, source: string, keepPrevious = true): void {
  const paths = storePaths(home);
  mkdirSync(paths.binDir, { recursive: true });
  if (keepPrevious && existsSync(paths.binPath)) {
    try {
      renameSync(paths.binPath, paths.binPrevPath);
    } catch {
      if (existsSync(paths.binPrevPath)) unlinkSync(paths.binPrevPath);
      renameSync(paths.binPath, paths.binPrevPath);
    }
  }
  const staged = path.join(paths.binDir, `.new-${process.pid}-${Math.random().toString(16).slice(2)}`);
  copyExecutable(source, staged);
  try {
    if (existsSync(paths.binPath)) {
      const old = `${paths.binPath}.old-${process.pid}-${Date.now()}`;
      renameSync(paths.binPath, old);
    }
    renameSync(staged, paths.binPath);
  } catch (error) {
    rmSync(staged, { force: true });
    throw error;
  }
}

export function rollbackBinLauncher(home: string): void {
  const paths = storePaths(home);
  if (!existsSync(paths.binPrevPath)) {
    throw new LauncherError('FX_E_LAUNCHER', 'No previous launcher is available to restore.');
  }
  const staged = path.join(paths.binDir, `.rollback-${process.pid}-${Date.now()}`);
  copyExecutable(paths.binPrevPath, staged);
  if (existsSync(paths.binPath)) {
    const old = `${paths.binPath}.old-${process.pid}-${Date.now()}`;
    try {
      renameSync(paths.binPath, old);
    } catch {
      // Keep the original if it cannot be renamed.
    }
  }
  renameSync(staged, paths.binPath);
}

export function ensureBinLauncher(home: string, source: string): boolean {
  const paths = storePaths(home);
  if (existsSync(paths.binPath)) return false;
  if (!existsSync(source)) return false;
  copyExecutable(source, paths.binPath);
  return true;
}
