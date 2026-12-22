import { defineCommand } from '@triflarejs/libconsole';

import { readConfigDoc } from '../config-edit.ts';
import { configFlag } from '../flags.ts';
import { logLayoutWidth } from '../layout.ts';
import { commitProject, loadFxCore, loadProject } from '../project.ts';
import { reportError, usageError } from './helpers.ts';

export const featureCommand = defineCommand({
  name: 'feature',
  aliases: ['features'],
  description: 'List or change optional features',
  args: {
    action: {
      type: 'string',
      description: 'list, enable, disable, update, or migrate',
      required: false,
      default: 'list',
    },
    name: { type: 'string', description: 'Feature name', required: false },
  },
  flags: {
    config: configFlag(),
    'dry-run': { type: 'boolean', description: 'Show changes without writing' },
  },
  examples: ['fx feature list', 'fx feature enable tests', 'fx feature disable json', 'fx feature update tests'],
  async run(ctx) {
    const action = String(ctx.args.action ?? 'list').toLowerCase();
    const {
      OPTIONAL_FEATURES,
      disableOptionalFeature,
      enableOptionalFeature,
      migrateOptionalFeatureConfig,
      optionalFeatureEnabled,
      optionalFeatureNames,
      updateOptionalFeature,
    } = await loadFxCore();
    const project = await loadProject(ctx.cwd, undefined, ctx.flags.config);
    if (action === 'list') {
      const config = await readConfigDoc(project);
      const list = optionalFeatureNames().map((name) => {
        const feature = OPTIONAL_FEATURES[name] as any;
        return {
          name,
          title: feature.title,
          kind: feature.kind,
          core: Boolean(feature.core),
          enabled: optionalFeatureEnabled(config, name),
          summary: feature.summary,
        };
      });
      const table = ctx.table({
        width: logLayoutWidth(),
        columns: [
          { key: 'name', header: 'Name' },
          { key: 'state', header: 'State' },
          { key: 'summary', header: 'Summary' },
        ],
        rows: list.map((entry) => ({
          name: entry.name,
          state: entry.enabled ? 'enabled' : 'disabled',
          summary: entry.summary,
        })),
      });
      ctx.log.info(table, { meta: { features: list } });
      return 0;
    }
    const name = ctx.args.name;
    if (action !== 'migrate' && (name === undefined || name === '')) {
      usageError(`fx feature ${action} needs a feature name.`, { code: 'E_FEATURE_NAME' });
    }
    if (action === 'migrate') {
      const dryRun = Boolean(ctx.flags['dry-run']);
      let result;
      try {
        result = migrateOptionalFeatureConfig(project.fs, { configDir: '/', dryRun });
      } catch (error) {
        reportError(ctx, 'E_FEATURE_MIGRATE', error);
        return 1;
      }
      if (!dryRun && result.changed) commitProject(project);
      for (const item of result.migrated) ctx.log.info(`Migrated ${item}.`);
      for (const item of result.conflicts) {
        ctx.diagnostic({ severity: 'warning', code: 'W_FEATURE_MIGRATE', message: `Conflict: ${item}` });
      }
      const message = !result.changed
        ? 'No feature config changes needed.'
        : dryRun
          ? 'Dry run complete; no files were written.'
          : 'Feature configuration migrated.';
      ctx.log.ok(message, {
        meta: { changed: result.changed, migrated: result.migrated ?? [], conflicts: result.conflicts ?? [], dryRun },
      });
      return 0;
    }
    if (action === 'enable') {
      let result;
      try {
        result = enableOptionalFeature(project.fs, { name: name as string, configDir: '/' });
      } catch (error) {
        reportError(ctx, 'E_FEATURE', error);
        return 1;
      }
      commitProject(project);
      ctx.log.ok(`Enabled ${result.feature.title}.`, {
        meta: { name: result.name, enabled: true, file: result.file, changed: result.changed },
      });
      return 0;
    }
    if (action === 'disable') {
      let result;
      try {
        result = disableOptionalFeature(project.fs, { name: name as string, configDir: '/' });
      } catch (error) {
        reportError(ctx, 'E_FEATURE', error);
        return 1;
      }
      commitProject(project);
      ctx.log.ok(`Disabled ${result.feature.title}.`, {
        meta: { name: result.name, enabled: false, file: result.file, changed: result.changed },
      });
      return 0;
    }
    if (action === 'update') {
      const dryRun = Boolean(ctx.flags['dry-run']);
      let result;
      try {
        result = updateOptionalFeature(project.fs, { name: name as string, configDir: '/', dryRun });
      } catch (error) {
        reportError(ctx, 'E_FEATURE', error);
        return 1;
      }
      if (!dryRun && result.changed) commitProject(project);
      const message = !result.changed
        ? `${result.feature.title} is already up to date.`
        : dryRun
          ? `Dry run: ${result.name} would change.`
          : `Updated ${result.name}.`;
      ctx.log.ok(message, { meta: { name: result.name, changed: result.changed, dryRun } });
      return 0;
    }
    usageError(`Unknown feature action "${action}". Use list, enable, disable, update, or migrate.`, {
      code: 'E_FEATURE_ACTION',
    });
  },
});
