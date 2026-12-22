import semver from 'semver';

import { LauncherError } from './errors.ts';

export const MIN_SUPPORTED_MAJOR = 3;

export function isSupportedExactVersion(value: string): boolean {
  const version = semver.valid(value);
  return version !== null && semver.major(version) >= MIN_SUPPORTED_MAJOR;
}

export function isSupportedVersionValue(value: string): boolean {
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
