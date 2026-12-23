import semver from 'semver';

import { LauncherError, usageError } from './errors.ts';
import {
  isPrereleaseChannel,
  isSupportedExactVersion,
  isSupportedVersionValue,
  isVersionChannel,
  unsupportedVersionError,
} from './version.ts';

export interface ParsedSelector {
  readonly selector?: string;
  readonly argv: string[];
  readonly fromFlag: boolean;
}

export function isValidVersionSelector(value: string, allowLatest = true): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed === 'latest') return allowLatest;
  if (trimmed === '' || trimmed !== value) return false;
  if (isVersionChannel(trimmed) && isPrereleaseChannel(trimmed)) return true;
  if (semver.valid(trimmed) === null && semver.validRange(trimmed) === null) return false;
  return isSupportedVersionValue(trimmed);
}

export function assertSelector(value: string, allowLatest = true): string {
  const trimmed = value.trim();
  if (trimmed === 'latest') {
    if (!allowLatest) throw new LauncherError('FX_E_BAD_VERSION', `Invalid version: ${value}.`, 2);
    return trimmed;
  }
  if (isVersionChannel(trimmed) && isPrereleaseChannel(trimmed)) return trimmed;
  if (trimmed === '' || (semver.valid(trimmed) === null && semver.validRange(trimmed) === null)) {
    throw new LauncherError('FX_E_BAD_VERSION', `Invalid version: ${value}.`, 2);
  }
  if (!isSupportedVersionValue(trimmed)) throw unsupportedVersionError(value);
  return trimmed;
}

export function isExactVersion(value: string): boolean {
  return semver.valid(value) !== null;
}

export { isSupportedExactVersion };

/**
 * Remove the version selector from argv.
 *
 * Canonical: `--fx-version <value>` or `--fx-version=<value>`.
 * Alias: a leading `+<value>`.
 */
export function parseSelector(argv: readonly string[]): ParsedSelector {
  let selector: string | undefined;
  const rest: string[] = [];
  let fromFlag = false;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index] ?? '';
    if (token === '--fx-version') {
      const value = argv[index + 1];
      if (value === undefined || value === '') throw usageError('Missing value for --fx-version.');
      if (selector !== undefined) throw usageError('Use --fx-version only once.');
      selector = value;
      fromFlag = true;
      index += 1;
      continue;
    }
    if (token.startsWith('--fx-version=')) {
      const value = token.slice('--fx-version='.length);
      if (value === '') throw usageError('Missing value for --fx-version.');
      if (selector !== undefined) throw usageError('Use --fx-version only once.');
      selector = value;
      fromFlag = true;
      continue;
    }
    if (rest.length === 0 && token.startsWith('+') && token.length > 1 && argv.length > 0) {
      if (selector !== undefined) throw usageError('Use one version selector.');
      selector = token.slice(1);
      fromFlag = true;
      continue;
    }
    rest.push(token);
  }

  if (selector !== undefined) selector = assertSelector(selector, true);
  return selector === undefined ? { argv: rest, fromFlag: false } : { selector, argv: rest, fromFlag };
}
