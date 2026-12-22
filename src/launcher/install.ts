import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import path from 'node:path';

import { LauncherError } from './errors.ts';
import { isSupportedExactVersion, unsupportedVersionError } from './version.ts';
import { downloadAsset, loadManifest, resolveRelease, selectAsset } from './manifest.ts';
import type { ManifestRelease } from './manifest.ts';
import {
  acquireInstallLock,
  getFxHome,
  isInstalled,
  readVersionRecord,
  storePaths,
  versionDir,
  versionBinaryPath,
  writeVersionRecord,
} from './store.ts';
import { currentTarget, binaryFilename } from './target.ts';
import type { Target } from './target.ts';

export interface InstallOptions {
  force?: boolean;
  target?: Target;
  env?: NodeJS.ProcessEnv;
}

export interface InstallResult {
  version: string;
  installed: boolean;
  target: string;
}

export async function installRelease(
  home: string,
  release: ManifestRelease,
  manifestUrl: string,
  options: InstallOptions = {},
): Promise<InstallResult> {
  if (!isSupportedExactVersion(release.version)) throw unsupportedVersionError(release.version);
  const target = options.target ?? currentTarget();
  const env = options.env ?? process.env;
  const force = options.force === true;
  if (isInstalled(home, release.version) && !force) {
    return { version: release.version, installed: false, target };
  }
  const asset = selectAsset(release, target);
  const releaseLock = acquireInstallLock(home, release.version);
  const versionsDir = storePaths(home).versionsDir;
  const staging = path.join(
    versionsDir,
    `.tmp-${release.version}-${process.pid}-${Math.random().toString(16).slice(2)}`,
  );
  try {
    const { bytes } = await downloadAsset(asset, manifestUrl, env);
    mkdirSync(staging, { recursive: true });
    const binary = path.join(staging, binaryFilename(target));
    writeFileSync(binary, bytes);
    try {
      chmodSync(binary, 0o755);
    } catch {
      // Windows uses file attributes, not mode bits.
    }
    const finalDir = versionDir(home, release.version);
    const oldDir = `${finalDir}.old-${process.pid}-${Date.now()}`;
    if (existsSync(finalDir)) {
      if (!force) return { version: release.version, installed: false, target };
      renameSync(finalDir, oldDir);
    }
    try {
      renameSync(staging, finalDir);
    } catch (error) {
      if (existsSync(oldDir) && !existsSync(finalDir)) renameSync(oldDir, finalDir);
      throw error;
    }
    writeVersionRecord(home, release.version, {
      schemaVersion: 1,
      version: release.version,
      target,
      sha256: asset.sha256.toLowerCase(),
      installedAt: new Date().toISOString(),
    });
    if (existsSync(oldDir)) rmSync(oldDir, { recursive: true, force: true });
    return { version: release.version, installed: true, target };
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    throw error;
  } finally {
    releaseLock();
  }
}

export async function resolveAndInstall(
  selector: string,
  releaseUrl: string,
  options: InstallOptions & { home?: string } = {},
): Promise<InstallResult> {
  const home = options.home ?? getFxHome();
  const env = options.env ?? process.env;
  const { manifest, url } = await loadManifest(releaseUrl, { env });
  const release = resolveRelease(manifest, selector);
  return installRelease(home, release, url.href, {
    ...(options.force === undefined ? {} : { force: options.force }),
    env,
  });
}

export function installedBinary(home: string, version: string): string {
  const record = readVersionRecord(home, version);
  if (record === null) {
    throw new LauncherError(
      'FX_E_NOT_INSTALLED',
      `Version ${version} is not installed. Run: fx self install ${version}`,
    );
  }
  return versionBinaryPath(home, version, record.target);
}
