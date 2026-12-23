import semver from 'semver';

import { LauncherError } from './errors.ts';

export const MIN_SUPPORTED_MAJOR = 3;
export const VERSION_CHANNELS = ['latest', 'beta', 'alpha', 'dev'] as const;
export type VersionChannel = (typeof VERSION_CHANNELS)[number];

export function isVersionChannel(value: string): value is VersionChannel {
  return (VERSION_CHANNELS as readonly string[]).includes(value);
}

export function isPrereleaseChannel(value: string): value is Exclude<VersionChannel, 'latest'> {
  return value === 'beta' || value === 'alpha' || value === 'dev';
}

export function isSupportedExactVersion(value: string): boolean {
  const version = semver.valid(value);
  return version !== null && semver.major(version) >= MIN_SUPPORTED_MAJOR;
}

export function isSupportedVersionValue(value: string): boolean {
  if (isVersionChannel(value)) return true;
  const exact = semver.valid(value);
  if (exact !== null) return semver.major(exact) >= MIN_SUPPORTED_MAJOR;
  const range = semver.validRange(value);
  if (range === null) return false;
  const minimum = semver.minVersion(range);
  return minimum !== null && minimum.major >= MIN_SUPPORTED_MAJOR;
}

export function unsupportedVersionMessage(value: string): string {
  return `Fx ${value} is unsupported. Fx 1 and Fx 2 cannot load with this architecture. Use Fx 3 or newer.`;
}

export function unsupportedVersionError(value: string): LauncherError {
  return new LauncherError('FX_E_UNSUPPORTED', unsupportedVersionMessage(value), 2);
}
