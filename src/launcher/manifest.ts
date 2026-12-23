import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import semver from 'semver';

import { LauncherError } from './errors.ts';
import { trimTrailingSlashes } from './store.ts';
import type { Target } from './target.ts';
import {
  isPrereleaseChannel,
  isSupportedExactVersion,
  isSupportedVersionValue,
  isVersionChannel,
  unsupportedVersionError,
} from './version.ts';

export const MANIFEST_SCHEMA_VERSION = 1;
export const MAX_REDIRECTS = 5;

export interface ManifestAsset {
  url: string;
  sha256: string;
  size: number;
}

export interface ManifestRelease {
  version: string;
  channel?: string;
  publishedAt?: string;
  yanked: boolean;
  assets: Record<string, ManifestAsset>;
  signatures?: unknown[];
}

export interface ReleaseManifest {
  schemaVersion: 1;
  latest: string;
  releases: ManifestRelease[];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
}

export function validateUrl(raw: string, env: NodeJS.ProcessEnv = process.env): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${raw}: invalid URL.`);
  }
  if (url.protocol === 'https:') return url;
  if (url.protocol === 'http:') {
    if (isLocalHost(url.hostname)) return url;
    throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${raw}: only HTTPS is allowed.`);
  }
  if (url.protocol === 'file:') {
    if (env['FX_ALLOW_FILE_URL'] === '1') return url;
    throw new LauncherError(
      'FX_E_MANIFEST',
      `Cannot read release manifest at ${raw}: file URLs need FX_ALLOW_FILE_URL=1.`,
    );
  }
  throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${raw}: unsupported URL scheme.`);
}

export interface FetchOptions {
  env?: NodeJS.ProcessEnv;
  retry?: boolean;
}

async function fetchHttp(url: URL, env: NodeJS.ProcessEnv): Promise<{ bytes: Uint8Array; url: URL }> {
  let current = url;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    let response: Response;
    try {
      response = await fetch(current, {
        redirect: 'manual',
        headers: { 'user-agent': 'triflare-fx' },
      });
    } catch (error) {
      throw new LauncherError(
        'FX_E_MANIFEST',
        `Cannot read release manifest at ${current.href}: ${(error as Error).message}`,
      );
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${current.href}: bad redirect.`);
      }
      if (redirects === MAX_REDIRECTS) {
        throw new LauncherError(
          'FX_E_MANIFEST',
          `Cannot read release manifest at ${current.href}: too many redirects.`,
        );
      }
      let next: URL;
      try {
        next = new URL(location, current);
      } catch {
        throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${current.href}: bad redirect.`);
      }
      current = validateUrl(next.href, env);
      continue;
    }
    if (!response.ok) {
      throw new LauncherError(
        'FX_E_MANIFEST',
        `Cannot read release manifest at ${current.href}: HTTP ${response.status}.`,
      );
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { bytes, url: current };
  }
  throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${url.href}: too many redirects.`);
}

export async function fetchBytes(rawUrl: string, options: FetchOptions = {}): Promise<{ bytes: Uint8Array; url: URL }> {
  const env = options.env ?? process.env;
  const url = validateUrl(rawUrl, env);
  const read = async (): Promise<{ bytes: Uint8Array; url: URL }> => {
    if (url.protocol === 'file:') {
      try {
        const bytes = new Uint8Array(readFileSync(fileURLToPath(url)));
        return { bytes, url };
      } catch (error) {
        throw new LauncherError(
          'FX_E_MANIFEST',
          `Cannot read release manifest at ${url.href}: ${(error as Error).message}`,
        );
      }
    }
    return fetchHttp(url, env);
  };

  try {
    return await read();
  } catch (error) {
    if (!options.retry || !(error instanceof LauncherError)) throw error;
    // One retry covers the brief asset swap window of the rolling manifest.
    const statusRetry = /HTTP (404|5\d\d)\b|fetch failed|ECONNREFUSED|socket hang up/iu.test(error.message);
    if (!statusRetry) throw error;
    return read();
  }
}

export function manifestUrlFor(releaseUrl: string): string {
  return `${trimTrailingSlashes(releaseUrl)}/manifest.json`;
}

export function parseManifest(raw: string, source: string): ReleaseManifest {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${source}: ${(error as Error).message}.`);
  }
  if (!isObject(parsed)) {
    throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${source}: expected an object.`);
  }
  if (parsed['schemaVersion'] !== MANIFEST_SCHEMA_VERSION) {
    throw new LauncherError(
      'FX_E_MANIFEST',
      `Cannot read release manifest at ${source}: unsupported schemaVersion ${String(parsed['schemaVersion'])}.`,
    );
  }
  if (typeof parsed['latest'] !== 'string' || semver.valid(parsed['latest']) === null) {
    throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${source}: invalid latest version.`);
  }
  if (!Array.isArray(parsed['releases'])) {
    throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${source}: missing releases.`);
  }
  const releases: ManifestRelease[] = [];
  for (const rawRelease of parsed['releases']) {
    if (!isObject(rawRelease)) {
      throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${source}: invalid release.`);
    }
    const version = rawRelease['version'];
    if (typeof version !== 'string' || semver.valid(version) === null) {
      throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${source}: invalid release version.`);
    }
    const rawAssets = rawRelease['assets'];
    if (!isObject(rawAssets)) {
      throw new LauncherError(
        'FX_E_MANIFEST',
        `Cannot read release manifest at ${source}: release ${version} has no assets.`,
      );
    }
    const assets: Record<string, ManifestAsset> = {};
    for (const [target, rawAsset] of Object.entries(rawAssets)) {
      if (!isObject(rawAsset)) {
        throw new LauncherError('FX_E_MANIFEST', `Cannot read release manifest at ${source}: invalid asset ${target}.`);
      }
      const url = rawAsset['url'];
      const sha256 = rawAsset['sha256'];
      const size = rawAsset['size'];
      if (typeof url !== 'string' || url === '') {
        throw new LauncherError(
          'FX_E_MANIFEST',
          `Cannot read release manifest at ${source}: asset ${target} has no URL.`,
        );
      }
      if (typeof sha256 !== 'string' || !/^[a-fA-F0-9]{64}$/u.test(sha256)) {
        throw new LauncherError(
          'FX_E_MANIFEST',
          `Cannot read release manifest at ${source}: asset ${target} has no SHA-256.`,
        );
      }
      if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) {
        throw new LauncherError(
          'FX_E_MANIFEST',
          `Cannot read release manifest at ${source}: asset ${target} has no size.`,
        );
      }
      assets[target] = { url, sha256: sha256.toLowerCase(), size };
    }
    const release: ManifestRelease = {
      version,
      yanked: rawRelease['yanked'] === true,
      assets,
    };
    if (typeof rawRelease['channel'] === 'string') release.channel = rawRelease['channel'];
    if (typeof rawRelease['publishedAt'] === 'string') release.publishedAt = rawRelease['publishedAt'];
    if (Array.isArray(rawRelease['signatures'])) release.signatures = rawRelease['signatures'];
    releases.push(release);
  }
  return { schemaVersion: MANIFEST_SCHEMA_VERSION, latest: parsed['latest'], releases };
}

export async function loadManifest(
  releaseUrl: string,
  options: FetchOptions = {},
): Promise<{ manifest: ReleaseManifest; url: URL }> {
  const url = manifestUrlFor(releaseUrl);
  const fetched = await fetchBytes(url, { env: options.env ?? process.env, retry: options.retry ?? true });
  const text = new TextDecoder().decode(fetched.bytes);
  return { manifest: parseManifest(text, fetched.url.href), url: fetched.url };
}

export function releaseMatchesRange(release: ManifestRelease, range: string): boolean {
  const includePrerelease = /-/u.test(range);
  return semver.satisfies(release.version, range, { includePrerelease });
}

export function resolveRelease(manifest: ReleaseManifest, selector: string): ManifestRelease {
  if (selector === 'latest') {
    const release = manifest.releases.find((entry) => entry.version === manifest.latest);
    if (!release) throw new LauncherError('FX_E_NO_MATCH', `No release matches "latest".`);
    if (!isSupportedExactVersion(release.version)) throw unsupportedVersionError(release.version);
    if (release.yanked) throw new LauncherError('FX_E_YANKED', `Release ${release.version} is yanked.`);
    return release;
  }
  if (isVersionChannel(selector) && isPrereleaseChannel(selector)) {
    const matching = manifest.releases.filter((entry) => entry.channel === selector);
    const supported = matching.filter((entry) => isSupportedExactVersion(entry.version));
    const matches = supported
      .filter((entry) => !entry.yanked)
      .sort((left, right) => semver.rcompare(left.version, right.version));
    const chosen = matches[0];
    if (chosen) return chosen;
    const yanked = supported
      .filter((entry) => entry.yanked)
      .sort((left, right) => semver.rcompare(left.version, right.version))[0];
    if (yanked) throw new LauncherError('FX_E_YANKED', `Release ${yanked.version} is yanked.`);
    if (matching.length > 0 && supported.length === 0) {
      const unsupported = [...matching].sort((left, right) => semver.rcompare(left.version, right.version))[0];
      if (unsupported) throw unsupportedVersionError(unsupported.version);
    }
    throw new LauncherError('FX_E_NO_MATCH', `No release matches channel "${selector}".`);
  }
  if (semver.valid(selector) !== null) {
    if (!isSupportedExactVersion(selector)) throw unsupportedVersionError(selector);
    const release = manifest.releases.find((entry) => entry.version === selector);
    if (!release) throw new LauncherError('FX_E_NO_MATCH', `No release matches "${selector}".`);
    if (release.yanked) throw new LauncherError('FX_E_YANKED', `Release ${release.version} is yanked.`);
    return release;
  }
  if (semver.validRange(selector) === null) {
    throw new LauncherError('FX_E_BAD_VERSION', `Invalid version: ${selector}.`, 2);
  }
  if (!isSupportedVersionValue(selector)) throw unsupportedVersionError(selector);
  const matches = manifest.releases
    .filter((entry) => isSupportedExactVersion(entry.version) && !entry.yanked && releaseMatchesRange(entry, selector))
    .sort((left, right) => semver.rcompare(left.version, right.version));
  const chosen = matches[0];
  if (chosen) return chosen;
  const yanked = manifest.releases
    .filter((entry) => isSupportedExactVersion(entry.version) && entry.yanked && releaseMatchesRange(entry, selector))
    .sort((left, right) => semver.rcompare(left.version, right.version))[0];
  if (yanked) throw new LauncherError('FX_E_YANKED', `Release ${yanked.version} is yanked.`);
  throw new LauncherError('FX_E_NO_MATCH', `No release matches "${selector}".`);
}

export function selectAsset(release: ManifestRelease, target: Target): ManifestAsset {
  const asset = release.assets[target];
  if (!asset) throw new LauncherError('FX_E_NO_ASSET', `Release ${release.version} has no binary for ${target}.`);
  return asset;
}

export function resolveAssetUrl(asset: ManifestAsset, manifestUrl: string, env: NodeJS.ProcessEnv = process.env): URL {
  let resolved: URL;
  try {
    resolved = new URL(asset.url, manifestUrl);
  } catch {
    throw new LauncherError('FX_E_MANIFEST', `Invalid asset URL: ${asset.url}.`);
  }
  return validateUrl(resolved.href, env);
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export async function downloadAsset(
  asset: ManifestAsset,
  manifestUrl: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ bytes: Uint8Array; url: URL }> {
  const url = resolveAssetUrl(asset, manifestUrl, env);
  const fetched = await fetchBytes(url.href, { env, retry: false });
  if (asset.size !== fetched.bytes.length) {
    throw new LauncherError('FX_E_CHECKSUM', `Checksum mismatch for ${url.href}.`);
  }
  const digest = sha256Hex(fetched.bytes);
  if (digest !== asset.sha256.toLowerCase()) {
    throw new LauncherError('FX_E_CHECKSUM', `Checksum mismatch for ${url.href}.`);
  }
  return { bytes: fetched.bytes, url: fetched.url };
}
