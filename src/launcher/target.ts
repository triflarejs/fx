import { existsSync } from 'node:fs';

import { LauncherError } from './errors.ts';

export const SUPPORTED_TARGETS = [
  'linux-x64',
  'linux-x64-musl',
  'linux-arm64',
  'linux-arm64-musl',
  'darwin-x64',
  'darwin-arm64',
  'win32-x64',
] as const;

export type Target = (typeof SUPPORTED_TARGETS)[number];

function isLinuxMusl(): boolean {
  if (process.platform !== 'linux') return false;
  try {
    const report = process.report?.getReport() as { header?: { glibcVersionRuntime?: unknown } } | undefined;
    if (typeof report?.header?.glibcVersionRuntime === 'string' && report.header.glibcVersionRuntime !== '')
      return false;
  } catch {
    // Fall back to checking for musl files below.
  }
  if (existsSync('/etc/alpine-release')) return true;
  for (const loader of ['/lib/ld-musl-x86_64.so.1', '/lib/ld-musl-aarch64.so.1']) {
    if (existsSync(loader)) return true;
  }
  return false;
}

export function targetFor(platform: string, arch: string, musl = false): Target {
  const base = `${platform}-${arch}`;
  if (platform === 'linux' && musl) {
    const muslTarget = `${base}-musl`;
    if ((SUPPORTED_TARGETS as readonly string[]).includes(muslTarget)) return muslTarget as Target;
  }
  if ((SUPPORTED_TARGETS as readonly string[]).includes(base)) return base as Target;
  throw new LauncherError('FX_E_UNSUPPORTED', `Unsupported platform or architecture: ${base}.`);
}

export function currentTarget(): Target {
  return targetFor(process.platform, process.arch, isLinuxMusl());
}

export function binaryFilename(target: string): string {
  return target.startsWith('win32-') ? 'fx.exe' : 'fx';
}

export function assetFilename(version: string, target: string): string {
  return `fx-${version}-${target}${target.startsWith('win32-') ? '.exe' : ''}`;
}
