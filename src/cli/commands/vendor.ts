import { readFileSync, existsSync as existsOnDisk } from 'node:fs';
import path from 'node:path';

import { CliError, defineCommand } from '@triflarejs/libconsole';

import { readConfigDoc, readLockDoc, vendorDirOf, writeConfigDoc, writeLockDoc } from '../config-edit.ts';
import { configFlag } from '../flags.ts';
import { logLayoutWidth } from '../layout.ts';
import { commitProject, loadFxCore, loadProject } from '../project.ts';
import { slugify } from '../product.ts';
import type { LoadedProject } from '../project.ts';
import { plural, reportError, usageError } from './helpers.ts';

async function readSource(source: string, cwd: string): Promise<{ bytes: Uint8Array; source: string }> {
  if (/^https?:\/\//iu.test(source)) {
    let response: Response;
    try {
      response = await fetch(source);
    } catch (error) {
      throw CliError.runtime(`Could not fetch ${source}: ${(error as Error).message}`, { code: 'E_VENDOR_FETCH' });
    }
    if (!response.ok) {
      throw CliError.runtime(`Could not fetch ${source}: HTTP ${response.status}`, { code: 'E_VENDOR_FETCH' });
    }
    return { bytes: new Uint8Array(await response.arrayBuffer()), source };
  }
  const target = path.resolve(cwd, source);
  if (!existsOnDisk(target)) {
    throw CliError.runtime(`Vendor source not found: ${source}`, { code: 'E_VENDOR_SOURCE' });
  }
  return { bytes: new Uint8Array(readFileSync(target)), source };
}

async function vendorEntries(project: LoadedProject): Promise<Record<string, any>> {
  const doc = await readConfigDoc(project);
  const raw = doc['vendor'];
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw as Record<string, any>;
}

async function fileFor(project: LoadedProject, name: string, configuredFile: unknown): Promise<string> {
  if (typeof configuredFile === 'string' && configuredFile.trim() !== '') return configuredFile.trim();
  return `${vendorDirOf(await readConfigDoc(project))}/${slugify(name)}.js`;
}

export const vendorCommand = defineCommand({
  name: 'vendor',
  description: 'Manage vendored extensions',
  args: {
    action: {
      type: 'string',
      description: 'add, install, update, outdated, verify, remove, list, or migrate',
      required: false,
      default: 'list',
    },
    source: { type: 'string', description: 'Extension source (file or URL) or extension name', required: false },
  },
  flags: {
    config: configFlag(),
    name: { type: 'string', description: 'Extension name' },
    force: { type: 'boolean', description: 'Overwrite an existing file' },
    'dry-run': { type: 'boolean', description: 'Report changes without writing' },
  },
  examples: ['fx vendor list', 'fx vendor add ./ext.js --name math', 'fx vendor verify', 'fx vendor remove math'],
  async run(ctx) {
    const action = String(ctx.args.action ?? 'list').toLowerCase();
    const {
      OPTIONAL_FEATURES,
      loadConfigFrom,
      migrateOptionalFeatureConfig,
      optionalFeatureEnabled,
      optionalFeatureNames,
      readLock,
      sha256,
      updateOptionalFeature,
      verifyLockHash,
    } = await loadFxCore();
    const project = await loadProject(ctx.cwd, undefined, ctx.flags.config);

    if (action === 'list') {
      const lock = readLock(project.fs, '/');
      const entries = Object.entries(lock.extensions).map(([name, entry]) => ({
        name,
        file: entry.file ?? null,
        source: entry.source ?? null,
        sha256: entry.sha256 ?? null,
      }));
      if (entries.length === 0) {
        ctx.log.info('No vendored extensions.', { meta: { entries } });
        return 0;
      }
      const table = ctx.table({
        width: logLayoutWidth(),
        columns: [
          { key: 'name', header: 'Name' },
          { key: 'file', header: 'File' },
          { key: 'source', header: 'Source' },
        ],
        rows: entries.map((entry) => ({
          name: entry.name,
          file: entry.file ?? '(none)',
          source: entry.source ?? '(none)',
        })),
      });
      ctx.log.info(table, { meta: { entries } });
      return 0;
    }

    if (action === 'add') {
      const source = ctx.args.source;
      if (source === undefined) usageError('fx vendor add needs a file path or URL.');
      const fetched = await readSource(source, ctx.cwd);
      const name = ctx.flags.name ?? path.basename(source.replace(/[?#].*$/u, ''), '.js');
      if (name === '') usageError('Could not derive an extension name; pass --name.');
      const doc = await readConfigDoc(project);
      const vendor = { ...(await vendorEntries(project)) };
      const existingLock = await readLockDoc(project);
      const file = existingLock.extensions[name]?.file ?? (await fileFor(project, name, undefined));
      const virtual = `/${file}`;
      if (project.fs.exists(virtual) && !ctx.flags.force) {
        throw CliError.runtime(`${file} already exists; pass --force to overwrite.`, { code: 'E_VENDOR_EXISTS' });
      }
      project.fs.writeBytes(virtual, fetched.bytes);
      const hash = sha256(fetched.bytes);
      const now = new Date().toISOString();
      vendor[name] = { url: fetched.source, file };
      doc['vendor'] = vendor;
      await writeConfigDoc(project, doc);
      const lock = { ...existingLock.extensions };
      lock[name] = { source: fetched.source, file, sha256: hash, fetched: now };
      writeLockDoc(project, lock);
      commitProject(project);
      ctx.log.ok(`Added ${name} -> ${file}.`, {
        meta: { name, file, source: fetched.source, sha256: hash },
      });
      return 0;
    }

    if (action === 'install' || action === 'update' || action === 'outdated') {
      const doc = await readConfigDoc(project);
      const vendor = await vendorEntries(project);
      const existingLock = await readLockDoc(project);
      const lock = { ...existingLock.extensions };
      const results: Array<{ name: string; status: string; file: string | null }> = [];
      let changedCount = 0;
      let vendorChangedCount = 0;
      for (const [name, rawEntry] of Object.entries(vendor)) {
        const source =
          typeof rawEntry === 'string'
            ? rawEntry
            : typeof rawEntry?.url === 'string'
              ? rawEntry.url
              : typeof rawEntry?.source === 'string'
                ? rawEntry.source
                : typeof rawEntry?.file === 'string'
                  ? rawEntry.file
                  : null;
        if (source === null) continue;
        const remote = /^https?:\/\//iu.test(source);
        const file = await fileFor(project, name, existingLock.extensions[name]?.file ?? rawEntry?.file);
        const virtual = `/${file}`;
        if (!remote) {
          const exists = project.fs.exists(virtual);
          results.push({ name, status: exists ? 'present' : 'missing', file });
          continue;
        }
        if (ctx.flags['dry-run'] && action !== 'outdated') {
          results.push({ name, status: 'dry-run', file });
          continue;
        }
        const fetched = await readSource(source, ctx.cwd);
        const hash = sha256(fetched.bytes);
        const previous = lock[name]?.sha256 ?? null;
        const exists = project.fs.exists(virtual);
        const differs = !exists || previous !== hash;
        if (action === 'outdated') {
          results.push({ name, status: differs ? 'outdated' : 'current', file });
          continue;
        }
        if (action === 'update' && !differs) {
          results.push({ name, status: 'current', file });
          continue;
        }
        if (differs) {
          project.fs.writeBytes(virtual, fetched.bytes);
          lock[name] = { source, file, sha256: hash, fetched: new Date().toISOString() };
          changedCount += 1;
          vendorChangedCount += 1;
        }
        results.push({ name, status: differs ? (action === 'update' ? 'updated' : 'installed') : 'current', file });
      }
      if (action === 'install') {
        const dryRun = Boolean(ctx.flags['dry-run']);
        const loaded = loadConfigFrom(project.fs, '/');
        for (const featureName of optionalFeatureNames()) {
          const feature = OPTIONAL_FEATURES[featureName] as any;
          if (!feature || feature.kind !== 'extension') continue;
          if (!optionalFeatureEnabled(loaded, featureName)) continue;
          const entry = loaded.features.find((item) => item.name === featureName);
          if (!entry) continue;
          const featureFile = String(entry.file).replace(/^\.\//u, '');
          if (project.fs.exists(`/${featureFile}`)) {
            results.push({ name: featureName, status: 'current', file: featureFile });
            continue;
          }
          const updated = updateOptionalFeature(project.fs, { name: featureName, configDir: '/', dryRun });
          const status = dryRun ? 'dry-run' : 'installed';
          if (!dryRun) changedCount += 1;
          results.push({ name: featureName, status, file: updated.file });
        }
      }
      if (action !== 'outdated' && vendorChangedCount > 0) {
        writeLockDoc(project, lock);
        await writeConfigDoc(project, doc);
      }
      if (action !== 'outdated' && changedCount > 0 && !ctx.flags['dry-run']) commitProject(project);
      if (action === 'outdated') {
        const outdated = results.filter((entry) => entry.status === 'outdated');
        if (outdated.length === 0) {
          ctx.log.ok('Everything is up to date.', { meta: { entries: results, outdated: [] } });
        } else {
          for (const entry of outdated) {
            ctx.diagnostic({ severity: 'warning', code: 'W_VENDOR_OUTDATED', message: `${entry.name} is outdated.` });
          }
          ctx.log.info(`${plural(outdated.length, 'extension')} outdated.`, {
            meta: { entries: results, outdated: outdated.map((entry) => entry.name) },
          });
        }
        return 0;
      }
      for (const entry of results) {
        if (entry.status === 'missing') {
          ctx.diagnostic({
            severity: 'warning',
            code: 'W_VENDOR_MISSING',
            message: `${entry.name}: file ${entry.file ?? '(none)'} is missing.`,
          });
        }
      }
      const dryRun = Boolean(ctx.flags['dry-run']);
      const meta = { entries: results, changed: changedCount, dryRun };
      if (changedCount > 0) {
        const verb = action === 'install' ? 'Installed' : 'Updated';
        ctx.log.ok(`${verb} ${plural(changedCount, 'extension')}.`, { meta });
      } else if (dryRun) {
        ctx.log.info('Dry run complete; no files were written.', { meta });
      } else {
        ctx.log.ok('Everything is up to date.', { meta });
      }
      return 0;
    }

    if (action === 'verify') {
      const lock = readLock(project.fs, '/');
      const entries: Array<{
        name: string;
        file: string | null;
        ok: boolean;
        expected: string | null;
        actual: string;
      }> = [];
      const problems: string[] = [];
      for (const [name, entry] of Object.entries(lock.extensions)) {
        const file = typeof entry.file === 'string' ? entry.file : null;
        if (file === null || !project.fs.exists(`/${file}`)) {
          problems.push(`${name}: file ${file ?? '(none)'} is missing.`);
          entries.push({ name, file, ok: false, expected: entry.sha256 ?? null, actual: '' });
          continue;
        }
        const bytes = project.fs.readBytes(`/${file}`);
        const check = verifyLockHash(lock, name, bytes);
        entries.push({ name, file, ok: check.ok, expected: check.expected, actual: check.actual });
        if (!check.ok) problems.push(`${name}: sha256 mismatch.`);
      }
      if (problems.length > 0) {
        ctx.log.error("We found a few things to fix. Here's what we noticed:");
        for (const problem of problems) {
          ctx.diagnostic({ severity: 'error', code: 'E_VENDOR_VERIFY', message: problem });
        }
        ctx.log.info('Verification failed.', { meta: { ok: false, entries, problems } });
        return 1;
      }
      ctx.log.ok(`Verified ${plural(entries.length, 'extension')} against fx.lock.`, {
        meta: { ok: true, entries, problems: [] },
      });
      return 0;
    }

    if (action === 'remove') {
      const name = ctx.args.source;
      if (name === undefined) usageError('fx vendor remove needs an extension name.');
      const doc = await readConfigDoc(project);
      const vendor = { ...(await vendorEntries(project)) };
      const lockDoc = await readLockDoc(project);
      const lock = { ...lockDoc.extensions };
      const file =
        lock[name]?.file ?? (vendor[name] && typeof vendor[name]?.file === 'string' ? vendor[name].file : null);
      if (!(name in vendor) && !(name in lock)) {
        throw CliError.runtime(`No vendored extension named ${name}.`, { code: 'E_VENDOR_NOT_FOUND' });
      }
      delete vendor[name];
      delete lock[name];
      if (file !== null && project.fs.exists(`/${file}`)) project.fs.remove(`/${file}`);
      if (Object.keys(vendor).length > 0) doc['vendor'] = vendor;
      else delete doc['vendor'];
      await writeConfigDoc(project, doc);
      writeLockDoc(project, lock);
      commitProject(project);
      ctx.log.ok(`Removed ${name}.`, { meta: { name, file, removed: true } });
      return 0;
    }

    if (action === 'migrate') {
      let result;
      try {
        result = migrateOptionalFeatureConfig(project.fs, { configDir: '/' });
      } catch (error) {
        reportError(ctx, 'E_VENDOR_MIGRATE', error);
        return 1;
      }
      for (const conflict of result.conflicts ?? []) {
        ctx.diagnostic({ severity: 'warning', code: 'W_VENDOR_MIGRATE', message: `Conflict: ${conflict}` });
      }
      if (result.changed) commitProject(project);
      ctx.log.ok(result.changed ? 'Vendor and feature configuration migrated.' : 'No vendor changes needed.', {
        meta: { changed: result.changed, migrated: result.migrated ?? [], conflicts: result.conflicts ?? [] },
      });
      return 0;
    }

    usageError(
      `Unknown vendor action "${action}". Use add, install, update, outdated, verify, remove, list, or migrate.`,
      { code: 'E_VENDOR_ACTION' },
    );
  },
});
