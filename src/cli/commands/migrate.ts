import { closeSync, fstatSync, openSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { defineCommand } from '@triflarejs/libconsole';

import { FX_VERSION } from '../../generated/product.ts';
import { configVirtualPath, readConfigDoc, readLockDoc, writeLockDoc } from '../config-edit.ts';
import { commitProject, loadFxCore, loadProject } from '../project.ts';
import type { LoadedProject } from '../project.ts';
import { plural } from './helpers.ts';

const TOP_LEVEL_PROJECT_ALIASES: Record<string, string> = {
  name: 'name',
  fps: 'fps',
  framerate: 'framerate',
  width: 'width',
  height: 'height',
  turbo: 'turbo',
  interpolation: 'interpolation',
  interpolate: 'interpolation',
  hq: 'hq',
  hqPen: 'hq',
  runtime: 'runtime',
  extensions: 'extensions',
  unsandboxed: 'unsandboxed',
};

const PROJECT_ALIASES: Record<string, string> = {
  interpolate: 'interpolation',
  hqPen: 'hq',
};

interface ProjectDiff {
  changed: string[];
  removed: string[];
}

interface ResolvedLegacySource {
  bytes: Uint8Array;
  sourceForVendor: string;
  local: boolean;
  virtualSource: string | null;
}

interface MigratedExtension {
  name: string;
  source: string;
  file: string;
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  return Buffer.compare(Buffer.from(left), Buffer.from(right)) === 0;
}

function normalizeRelative(value: string): string {
  return String(value)
    .replace(/\\/gu, '/')
    .replace(/^\.\/+/u, '')
    .replace(/^\/+/u, '');
}

function virtualFile(file: string): string {
  return `/${normalizeRelative(file)}`;
}

function vendorFileStem(name: string): string {
  return (
    String(name)
      .replace(/\.js$/iu, '')
      .replace(/[^A-Za-z0-9._-]+/gu, '-')
      .replace(/^[.-]+|[.-]+$/gu, '') || 'extension'
  );
}

function defaultNameFromSource(source: string): string {
  const clean = String(source).split(/[?#]/u)[0] ?? '';
  const base = clean.split(/[\\/]/u).pop() ?? '';
  let decoded = base;
  try {
    decoded = decodeURIComponent(base);
  } catch {
    // Keep the raw basename when it is not valid percent-encoding.
  }
  const stem = vendorFileStem(decoded);
  return stem || 'extension';
}

function uniqueName(name: string, used: Set<string>): string {
  const base = String(name).trim() || 'extension';
  if (!used.has(base)) return base;
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}

function normalizeVendorDir(value: unknown): string {
  if (typeof value !== 'string') return 'extensions';
  const normalized = normalizeRelative(value).replace(/\/+$/u, '');
  return normalized || 'extensions';
}

function vendorSource(entry: unknown): string | null {
  if (typeof entry === 'string' || typeof entry === 'number') return String(entry);
  if (isPlainObject(entry)) {
    const source = entry['url'] ?? entry['source'] ?? entry['path'] ?? entry['file'];
    if (source !== undefined && source !== null) return String(source);
  }
  return null;
}

function lockMatchesSource(entries: Record<string, any>, source: string): { name: string; entry: any } | null {
  for (const [name, entry] of Object.entries(entries)) {
    if (!isPlainObject(entry)) continue;
    const value = entry['source'] ?? entry['url'];
    if (value !== undefined && value !== null && String(value) === source) return { name, entry };
  }
  return null;
}

async function needsVersionUpgrade(value: unknown): Promise<boolean> {
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (trimmed === '' || /^(latest|next|current)$/iu.test(trimmed)) return true;
  const { default: semver } = await import('semver');
  const range = semver.validRange(trimmed);
  if (range === null) return true;
  const minimum = semver.minVersion(range);
  return minimum === null || minimum.major < 3;
}

function projectDiff(project: LoadedProject): ProjectDiff {
  const changed: string[] = [];
  const removed: string[] = [];
  const current = new Map<string, Uint8Array>();
  for (const file of project.fs.listFiles('/')) {
    const relative = file.replace(/^\/+/u, '');
    const bytes = project.fs.readBytes(file);
    current.set(relative, bytes);
    const before = project.snapshot.get(relative);
    if (before === undefined || !bytesEqual(before, bytes)) changed.push(relative);
  }
  for (const relative of project.snapshot.keys()) {
    if (!current.has(relative)) removed.push(relative);
  }
  changed.sort();
  removed.sort();
  return { changed, removed };
}

async function fetchLegacySource(source: string): Promise<Uint8Array> {
  const response = await fetch(source, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
  return typeof response.arrayBuffer === 'function'
    ? new Uint8Array(await response.arrayBuffer())
    : new TextEncoder().encode(await response.text());
}

async function resolveLegacySource(
  project: LoadedProject,
  source: string,
  lockEntries: Record<string, any>,
): Promise<ResolvedLegacySource> {
  if (/^https?:\/\//iu.test(source)) {
    const locked = lockMatchesSource(lockEntries, source);
    if (locked && typeof locked.entry['file'] === 'string' && locked.entry['file'].trim() !== '') {
      const cached = virtualFile(locked.entry['file']);
      if (project.fs.exists(cached) && !project.fs.isDirectory(cached)) {
        return {
          bytes: project.fs.readBytes(cached),
          sourceForVendor: source,
          local: false,
          virtualSource: null,
        };
      }
    }
    return {
      bytes: await fetchLegacySource(source),
      sourceForVendor: source,
      local: false,
      virtualSource: null,
    };
  }

  const absolute = path.resolve(project.root, source);
  const relative = path.relative(project.root, absolute).replace(/\\/gu, '/');
  if (relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)) {
    const virtual = `/${relative}`;
    if (project.fs.exists(virtual) && !project.fs.isDirectory(virtual)) {
      return {
        bytes: project.fs.readBytes(virtual),
        sourceForVendor: source,
        local: true,
        virtualSource: virtual,
      };
    }
  }
  let fd: number | null = null;
  try {
    fd = openSync(absolute, 'r');
    if (fstatSync(fd).isFile()) {
      return {
        bytes: new Uint8Array(readFileSync(fd)),
        sourceForVendor: source,
        local: true,
        virtualSource: null,
      };
    }
  } catch {
    // Fall through to the not-found error below.
  } finally {
    if (fd !== null) closeSync(fd);
  }
  throw new Error(`file not found: ${source}`);
}

function jsonTextEqual(bytes: Uint8Array, expected: Uint8Array): boolean {
  const left = new TextDecoder().decode(bytes).replace(/^\uFEFF/u, '');
  const right = new TextDecoder().decode(expected).replace(/^\uFEFF/u, '');
  return left === right;
}

export const migrateCommand = defineCommand({
  name: 'migrate',
  description: 'Convert an Fx 2 project to Fx 3',
  args: {
    dir: { type: 'string', description: 'Project directory', required: false },
  },
  flags: {
    'dry-run': { type: 'boolean', description: 'Report changes without writing files' },
  },
  examples: ['fx migrate', 'fx migrate examples/demo', 'fx migrate --dry-run'],
  async run(ctx) {
    const started = Date.now();
    const { coreFeatureNames, inspectExtension, isBuiltinExtension, optionalFeatureSource, sha256 } =
      await loadFxCore();
    const { dump } = await import('js-yaml');
    const project = await loadProject(ctx.cwd, ctx.args.dir);
    const dryRun = Boolean(ctx.flags['dry-run']);

    const doc = await readConfigDoc(project);
    const hadConfig = configVirtualPath(project) !== null;
    const existingPath = configVirtualPath(project);
    const canonicalExists = project.fs.exists('/fx.yaml');
    let configChanged = false;
    let projectTouched = false;
    let fxTouched = false;
    let vendorTouched = false;
    let lockTouched = false;
    let securityChanged = false;
    let renamedTo: string | null = null;
    let jsonFeature = false;
    const conflicts: string[] = [];
    const warnings: string[] = [];
    const migratedFeatures = new Set<string>();
    const migratedExtensions: MigratedExtension[] = [];
    const removedMetadata: string[] = [];

    const hadProject = isPlainObject(doc['project']);
    const projectConfig: Record<string, any> = hadProject ? { ...doc['project'] } : {};

    // Move top-level Fx 2 project settings under `project:`.
    for (const [key, target] of Object.entries(TOP_LEVEL_PROJECT_ALIASES)) {
      if (!Object.hasOwn(doc, key)) continue;
      const value = doc[key];
      delete doc[key];
      configChanged = true;
      if (!Object.hasOwn(projectConfig, target)) {
        projectConfig[target] = value;
        projectTouched = true;
      } else {
        conflicts.push(`Top-level "${key}" conflicts with "project.${target}"; kept "project.${target}".`);
      }
    }

    // Rename old project spelling aliases.
    for (const [alias, target] of Object.entries(PROJECT_ALIASES)) {
      if (!Object.hasOwn(projectConfig, alias)) continue;
      const value = projectConfig[alias];
      delete projectConfig[alias];
      projectTouched = true;
      configChanged = true;
      if (!Object.hasOwn(projectConfig, target)) {
        projectConfig[target] = value;
      } else {
        conflicts.push(`"project.${alias}" conflicts with "project.${target}"; kept "project.${target}".`);
      }
    }

    const hadFx = isPlainObject(doc['fx']);
    const fx: Record<string, any> = hadFx ? { ...doc['fx'] } : {};

    // Move top-level `vendorDir` to the canonical `fx.vendorDir`.
    if (Object.hasOwn(doc, 'vendorDir')) {
      const value = doc['vendorDir'];
      delete doc['vendorDir'];
      configChanged = true;
      if (fx['vendorDir'] === undefined) {
        fx['vendorDir'] = value;
        fxTouched = true;
      } else {
        conflicts.push('Top-level "vendorDir" conflicts with "fx.vendorDir"; kept "fx.vendorDir".');
      }
    }

    const vendorDir = normalizeVendorDir(fx['vendorDir']);

    // Migrate legacy feature locations into `fx.features`.
    const hadFeatures = isPlainObject(fx['features']);
    const features: Record<string, any> = hadFeatures ? { ...fx['features'] } : {};
    const coreNames = new Set(coreFeatureNames());
    let featuresTouched = false;
    for (const name of coreFeatureNames()) {
      if (!Object.hasOwn(fx, name)) continue;
      featuresTouched = true;
      fxTouched = true;
      configChanged = true;
      migratedFeatures.add(name);
      if (!Object.hasOwn(features, name)) features[name] = fx[name];
      delete fx[name];
    }

    if (Object.hasOwn(doc, 'features')) {
      if (isPlainObject(doc['features'])) {
        const remaining: Record<string, any> = {};
        for (const [name, value] of Object.entries(doc['features'])) {
          if (coreNames.has(name)) {
            conflicts.push(`Top-level feature "${name}" conflicts with a core feature; left in place.`);
            remaining[name] = value;
            continue;
          }
          migratedFeatures.add(name);
          featuresTouched = true;
          configChanged = true;
          if (!Object.hasOwn(features, name)) {
            features[name] = value;
          } else {
            warnings.push(`Top-level feature "${name}" was ignored because fx.features.${name} is set.`);
          }
        }
        if (Object.keys(remaining).length > 0) doc['features'] = remaining;
        else delete doc['features'];
      } else {
        warnings.push('Top-level "features" is not a mapping; left unchanged.');
      }
    }
    if (hadFeatures || featuresTouched || Object.keys(features).length > 0) {
      fx['features'] = features;
      if (featuresTouched) fxTouched = true;
    }

    // Update or add the Fx 3 version pin.
    let versionFrom: string | null = null;
    if (fx['version'] === undefined) {
      fx['version'] = FX_VERSION;
      fxTouched = true;
      configChanged = true;
    } else if (await needsVersionUpgrade(fx['version'])) {
      versionFrom = String(fx['version']);
      fx['version'] = FX_VERSION;
      fxTouched = true;
      configChanged = true;
    }

    // Load lock data for vendor migrations.
    const lockDoc = await readLockDoc(project);
    const lockExtensions: Record<string, any> = { ...lockDoc.extensions };
    const hadVendor = isPlainObject(doc['vendor']);
    const vendorMap: Record<string, any> = hadVendor ? { ...doc['vendor'] } : {};
    const usedNames = new Set<string>(Object.keys(vendorMap));
    const usedFiles = new Set<string>();
    for (const entry of Object.values(lockExtensions)) {
      if (isPlainObject(entry) && typeof entry['file'] === 'string' && entry['file'].trim() !== '') {
        usedFiles.add(normalizeRelative(entry['file']));
      }
    }

    const jsonBytes = new TextEncoder().encode(optionalFeatureSource('json'));

    const featureTarget = (): { file: string; virtual: string; setting: string } => {
      const file = vendorDir ? `${vendorDir}/fx-json.js` : 'fx-json.js';
      return { file, virtual: `/${file}`, setting: `./${file}` };
    };

    const activateJsonFeature = (): boolean => {
      const existing = features['json'];
      if (existing === false) {
        conflicts.push('Feature "json" is disabled; kept the vendor JSON extension.');
        return false;
      }
      if (existing !== undefined && existing !== null && existing !== '') return true;
      const target = featureTarget();
      if (project.fs.exists(target.virtual) && !project.fs.isDirectory(target.virtual)) {
        if (!jsonTextEqual(project.fs.readBytes(target.virtual), jsonBytes)) {
          conflicts.push(
            `Feature file ${target.setting} already exists with different contents; kept the vendor JSON extension.`,
          );
          return false;
        }
      } else {
        project.fs.writeBytes(target.virtual, jsonBytes);
      }
      features['json'] = target.setting;
      fx['features'] = features;
      migratedFeatures.add('json');
      featuresTouched = true;
      fxTouched = true;
      configChanged = true;
      jsonFeature = true;
      return true;
    };

    const convertVendorJson = (name: string): boolean => {
      if (!activateJsonFeature()) return false;
      const entry = vendorMap[name];
      const source = vendorSource(entry);
      const locked =
        lockExtensions[name] && isPlainObject(lockExtensions[name])
          ? { name, entry: lockExtensions[name] }
          : source !== null
            ? lockMatchesSource(lockExtensions, source)
            : null;
      delete vendorMap[name];
      vendorTouched = true;
      configChanged = true;
      if (locked) {
        delete lockExtensions[locked.name];
        lockTouched = true;
      }
      let oldFile: string | null =
        locked && isPlainObject(locked.entry) && typeof locked.entry['file'] === 'string'
          ? locked.entry['file']
          : isPlainObject(entry) && typeof entry['file'] === 'string'
            ? entry['file']
            : null;
      if (oldFile === null && source !== null && !/^(?:https?|data):/iu.test(source)) {
        const absolute = path.resolve(project.root, source);
        const relative = path.relative(project.root, absolute).replace(/\\/gu, '/');
        if (relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)) oldFile = relative;
      }
      const featureSetting = features['json'];
      const currentFeatureFile =
        typeof featureSetting === 'string' && featureSetting.trim() !== ''
          ? normalizeRelative(featureSetting)
          : featureTarget().file;
      if (oldFile !== null) {
        const oldRelative = normalizeRelative(oldFile);
        if (oldRelative !== currentFeatureFile) {
          const oldVirtual = `/${oldRelative}`;
          if (project.fs.exists(oldVirtual) && !project.fs.isDirectory(oldVirtual)) {
            const bytes = project.fs.readBytes(oldVirtual);
            if (jsonTextEqual(bytes, jsonBytes)) project.fs.remove(oldVirtual);
          }
        }
      }
      return true;
    };

    for (const name of Object.keys(vendorMap)) {
      if (name.toLowerCase() !== 'json') continue;
      convertVendorJson(name);
    }

    // Move legacy `project.extensions` into vendor or the bundled json feature.
    let extensionsChanged = false;
    if (projectConfig['extensions'] !== undefined && projectConfig['extensions'] !== null) {
      const rawExtensions = projectConfig['extensions'];
      let list: string[];
      if (Array.isArray(rawExtensions)) {
        list = rawExtensions.map(String);
      } else if (typeof rawExtensions === 'string' || typeof rawExtensions === 'number') {
        list = [String(rawExtensions)];
        extensionsChanged = true;
      } else {
        warnings.push('"project.extensions" is not a list; left unchanged.');
        list = [];
      }
      if (list.length > 0 || Array.isArray(rawExtensions)) {
        const remaining: string[] = [];
        for (const rawSource of list) {
          const source = rawSource.trim();
          if (source === '') continue;
          if (isBuiltinExtension(source)) {
            extensionsChanged = true;
            continue;
          }
          if (/^data:/iu.test(source)) {
            warnings.push(`Could not migrate data URI extension ${source.slice(0, 40)}…; left in project.extensions.`);
            remaining.push(source);
            continue;
          }
          let resolved: ResolvedLegacySource;
          try {
            resolved = await resolveLegacySource(project, source, lockExtensions);
          } catch (error) {
            warnings.push(`Could not vendor ${source}: ${(error as Error).message}; left in project.extensions.`);
            remaining.push(source);
            continue;
          }

          let inspectedId: string | null = null;
          let requiresUnsandboxed = false;
          try {
            const inspected = await inspectExtension({ bytes: resolved.bytes }, { path: source });
            const info = inspected.infos[0];
            if (info?.id) inspectedId = String(info.id);
            requiresUnsandboxed = Boolean(inspected.requiresUnsandboxed);
          } catch (error) {
            warnings.push(`Could not inspect ${source}: ${(error as Error).message}; used the file name.`);
          }

          const stem = defaultNameFromSource(source);
          const isJson = inspectedId?.toLowerCase() === 'json' || stem.toLowerCase() === 'json';
          if (isJson) {
            if (activateJsonFeature()) {
              for (const vendorName of Object.keys(vendorMap)) {
                if (vendorName.toLowerCase() !== 'json') continue;
                const entry = vendorMap[vendorName];
                const entrySource = vendorSource(entry);
                if (entrySource !== null) {
                  const locked = lockMatchesSource(lockExtensions, entrySource);
                  if (locked) {
                    delete lockExtensions[locked.name];
                    lockTouched = true;
                  }
                }
                delete vendorMap[vendorName];
                vendorTouched = true;
              }
              extensionsChanged = true;
              configChanged = true;
              continue;
            }
          }

          if (inspectedId !== null && isBuiltinExtension(inspectedId)) {
            extensionsChanged = true;
            configChanged = true;
            continue;
          }

          if (Object.values(vendorMap).some((entry) => vendorSource(entry) === source)) {
            extensionsChanged = true;
            configChanged = true;
            continue;
          }

          const sourceLock = resolved.local ? null : lockMatchesSource(lockExtensions, source);
          const reservedNames = new Set(usedNames);
          for (const lockName of Object.keys(lockExtensions)) {
            if (lockName !== sourceLock?.name) reservedNames.add(lockName);
          }
          const name = uniqueName(sourceLock?.name ?? inspectedId ?? stem, reservedNames);
          usedNames.add(name);

          let fileRel: string;
          const normalizedSource = normalizeRelative(source);
          if (
            resolved.local &&
            resolved.virtualSource !== null &&
            normalizedSource.startsWith(`${vendorDir}/`) &&
            !usedFiles.has(normalizedSource)
          ) {
            fileRel = normalizedSource;
          } else {
            const stemName = vendorFileStem(name);
            let candidate = vendorDir ? `${vendorDir}/${stemName}.js` : `${stemName}.js`;
            if (usedFiles.has(candidate) || project.fs.exists(`/${candidate}`)) {
              for (let suffix = 2; ; suffix += 1) {
                const attempt = vendorDir ? `${vendorDir}/${stemName}-${suffix}.js` : `${stemName}-${suffix}.js`;
                if (!usedFiles.has(attempt) && !project.fs.exists(`/${attempt}`)) {
                  candidate = attempt;
                  break;
                }
              }
            }
            fileRel = candidate;
            project.fs.writeBytes(`/${fileRel}`, resolved.bytes);
          }
          usedFiles.add(fileRel);

          const entrySource = resolved.local && resolved.virtualSource === null ? fileRel : resolved.sourceForVendor;
          vendorMap[name] = requiresUnsandboxed ? { url: entrySource, unsandboxed: true } : entrySource;
          if (sourceLock && isPlainObject(sourceLock.entry) && !resolved.local) {
            const existingFile =
              typeof sourceLock.entry['file'] === 'string' ? normalizeRelative(sourceLock.entry['file']) : '';
            if (existingFile === fileRel) {
              delete lockExtensions[sourceLock.name];
              lockExtensions[name] = {
                ...sourceLock.entry,
                source: entrySource,
                file: fileRel,
                sha256: sha256(resolved.bytes),
                fetched: sourceLock.entry['fetched'] ?? new Date().toISOString(),
              };
            } else {
              lockExtensions[name] = {
                source: entrySource,
                file: fileRel,
                sha256: sha256(resolved.bytes),
                fetched: new Date().toISOString(),
              };
            }
          } else {
            lockExtensions[name] = {
              source: entrySource,
              file: fileRel,
              sha256: sha256(resolved.bytes),
              fetched: new Date().toISOString(),
            };
          }
          lockTouched = true;
          vendorTouched = true;
          extensionsChanged = true;
          configChanged = true;
          migratedExtensions.push({ name, source, file: fileRel });
          if (requiresUnsandboxed) {
            const list = Array.isArray(projectConfig['unsandboxed'])
              ? projectConfig['unsandboxed'].map(String)
              : projectConfig['unsandboxed'] == null
                ? []
                : [String(projectConfig['unsandboxed'])];
            if (!list.includes(name)) list.push(name);
            projectConfig['unsandboxed'] = list;
            projectTouched = true;
          }
        }

        if (list.length > 0 || Array.isArray(rawExtensions)) {
          if (remaining.length > 0) projectConfig['extensions'] = remaining;
          else delete projectConfig['extensions'];
          if (extensionsChanged || list.length === 0) {
            projectTouched = true;
            configChanged = true;
          }
        }
      }
    }

    // Preserve Fx 2 unsandboxed trust under the Fx 3 project + security model.
    const trustList: string[] = [];
    if (projectConfig['unsandboxed'] !== undefined && projectConfig['unsandboxed'] !== null) {
      const raw = projectConfig['unsandboxed'];
      const values = Array.isArray(raw) ? raw.map(String) : [String(raw)];
      if (!Array.isArray(raw)) {
        projectTouched = true;
        configChanged = true;
      }
      for (const value of values) {
        if (value !== '' && !trustList.includes(value)) trustList.push(value);
      }
    }
    for (const [name, entry] of Object.entries(vendorMap)) {
      if (!isPlainObject(entry)) continue;
      const flag = entry['unsandboxed'];
      const enabled = flag === true || (typeof flag === 'string' && flag.trim() !== '');
      if (!enabled) continue;
      if (!trustList.includes(name)) {
        trustList.push(name);
        projectTouched = true;
        configChanged = true;
      }
    }
    if (trustList.length > 0) {
      const previous = projectConfig['unsandboxed'];
      if (
        !Array.isArray(previous) ||
        previous.length !== trustList.length ||
        previous.some((value, index) => String(value) !== trustList[index])
      ) {
        projectConfig['unsandboxed'] = trustList;
        projectTouched = true;
        configChanged = true;
      }
      const security = isPlainObject(fx['security']) ? { ...fx['security'] } : {};
      if (security['extensions'] !== 'unsandboxed') {
        security['extensions'] = 'unsandboxed';
        fx['security'] = security;
        fxTouched = true;
        configChanged = true;
        securityChanged = true;
      }
    }

    if (vendorTouched || hadVendor) {
      if (Object.keys(vendorMap).length > 0) doc['vendor'] = vendorMap;
      else delete doc['vendor'];
    }
    if (lockTouched) writeLockDoc(project, lockExtensions);

    // Fx 2 product metadata is not used by Fx 3 projects.
    for (const name of ['product.yml', 'product.yaml']) {
      if (project.fs.exists(`/${name}`)) {
        project.fs.remove(`/${name}`);
        removedMetadata.push(name);
      }
    }

    if (hadProject || projectTouched) {
      doc['project'] = projectConfig;
    }
    if (hadFx || fxTouched || doc['fx'] !== undefined) {
      doc['fx'] = fx;
    }

    const needsConfigWrite = configChanged || !hadConfig || (existingPath === '/fx.yml' && !canonicalExists);
    if (hadConfig && existingPath === '/fx.yaml' && canonicalExists && project.fs.exists('/fx.yml')) {
      warnings.push('Both fx.yaml and fx.yml exist; kept fx.yaml. Remove the old fx.yml file.');
    }
    if (needsConfigWrite) {
      const text = dump(doc, { lineWidth: 120, noRefs: true });
      if (!hadConfig) {
        project.fs.writeText('/fx.yaml', text);
      } else if (existingPath === '/fx.yml' && !canonicalExists) {
        project.fs.writeText('/fx.yaml', text);
        project.fs.remove('/fx.yml');
        renamedTo = 'fx.yaml';
      } else if (existingPath !== null) {
        project.fs.writeText(existingPath, text);
      }
    }

    const planned = projectDiff(project);
    if (!dryRun && (planned.changed.length > 0 || planned.removed.length > 0)) {
      commitProject(project);
    }

    const migratedFeatureList = [...migratedFeatures];
    if (dryRun) ctx.log.info('Dry run: no files were written.');
    for (const name of removedMetadata) ctx.log.info(`Removed ${name}.`);
    if (renamedTo !== null) ctx.log.info('Renamed fx.yml to fx.yaml.');
    if (versionFrom !== null) ctx.log.info(`Updated fx.version from ${versionFrom} to ${FX_VERSION}.`);
    if (migratedFeatureList.length > 0) {
      ctx.log.ok(`Migrated feature settings: ${migratedFeatureList.join(', ')}.`);
    }
    for (const extension of migratedExtensions) {
      ctx.log.info(`Vendored ${extension.name} -> ${extension.file}.`);
    }
    if (jsonFeature) ctx.log.info('Moved the json extension to fx.features.json.');
    if (securityChanged) ctx.log.info('Set fx.security.extensions to unsandboxed to keep project trust.');
    for (const warning of warnings) {
      ctx.diagnostic({ severity: 'warning', code: 'W_MIGRATE', message: warning });
    }
    for (const conflict of conflicts) {
      ctx.diagnostic({ severity: 'warning', code: 'W_MIGRATE', message: `Conflict: ${conflict}` });
    }

    const changedCount = planned.changed.length + planned.removed.length;
    const report = {
      dryRun,
      changed: planned.changed,
      removed: planned.removed,
      removedMetadata,
      migratedFeatures: migratedFeatureList,
      migratedExtensions,
      conflicts,
      warnings,
      renamed: renamedTo,
      version: versionFrom === null ? null : { from: versionFrom, to: FX_VERSION },
      jsonFeature,
      security: securityChanged,
    };
    ctx.summary({
      durationMs: Date.now() - started,
      files: planned.changed.length,
      errors: 0,
      warnings: conflicts.length + warnings.length,
      ok: true,
      message: dryRun
        ? 'Dry run complete; no files were written.'
        : changedCount > 0
          ? `Done! Project updated for Fx 3. Changed ${plural(changedCount, 'file')}.`
          : 'Project is already in the Fx 3 format.',
      meta: report,
    });
    return 0;
  },
});
