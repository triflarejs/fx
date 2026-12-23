import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import semver from 'semver';

import { LauncherError } from './errors.ts';
import {
  isPrereleaseChannel,
  isSupportedVersionValue,
  isVersionChannel,
  unsupportedVersionMessage,
} from './version.ts';

export interface ProjectPin {
  readonly version: string;
  readonly file: string;
  readonly dir: string;
}

function isFile(filePath: string): boolean {
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

async function loadYaml(text: string): Promise<unknown> {
  const mod: any = await import('js-yaml');
  const load = mod.load ?? mod.default?.load;
  if (typeof load !== 'function') throw new Error('js-yaml could not be loaded');
  return load(text);
}

function validatePin(value: unknown, file: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new LauncherError('FX_E_BAD_PIN', `Invalid fx.version in ${file}: expected a version string.`, 2);
  }
  const trimmed = value.trim();
  if (trimmed === 'latest') {
    throw new LauncherError('FX_E_PIN_LATEST', `fx.version cannot be "latest". Use an exact version or a range.`, 2);
  }
  if (isVersionChannel(trimmed) && isPrereleaseChannel(trimmed)) return trimmed;
  if (semver.valid(trimmed) === null && semver.validRange(trimmed) === null) {
    throw new LauncherError('FX_E_BAD_PIN', `Invalid fx.version in ${file}: ${value}.`, 2);
  }
  if (!isSupportedVersionValue(trimmed)) {
    throw new LauncherError('FX_E_BAD_PIN', `Invalid fx.version in ${file}: ${unsupportedVersionMessage(trimmed)}`, 2);
  }
  return trimmed;
}

/**
 * Find the nearest fx.yaml or fx.yml at or above cwd and read fx.version.
 *
 * The first directory with either file wins. fx.yaml is read before fx.yml.
 * A file without fx.version stops the search and returns null.
 */
export async function findProjectPin(cwd: string): Promise<ProjectPin | null> {
  let dir = path.resolve(cwd);
  for (;;) {
    const candidates = [path.join(dir, 'fx.yaml'), path.join(dir, 'fx.yml')];
    let file: string | null = null;
    for (const candidate of candidates) {
      if (isFile(candidate)) {
        file = candidate;
        break;
      }
    }
    if (file !== null) {
      let parsed: unknown;
      try {
        parsed = await loadYaml(readFileSync(file, 'utf8'));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new LauncherError('FX_E_BAD_PIN', `Invalid fx.version in ${file}: ${message}`, 2);
      }
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      const fx = (parsed as Record<string, unknown>)['fx'];
      if (fx === null || typeof fx !== 'object' || Array.isArray(fx)) return null;
      const value = (fx as Record<string, unknown>)['version'];
      if (value === undefined || value === null) return null;
      return { version: validatePin(value, file), file, dir };
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export function hasProjectConfig(dir: string): boolean {
  return existsSync(path.join(dir, 'fx.yaml')) || existsSync(path.join(dir, 'fx.yml'));
}
