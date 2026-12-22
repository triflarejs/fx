import { defineCommand } from '@triflarejs/libconsole';

import { configFlag } from '../flags.ts';
import { loadFxCore, loadProject, projectOptions } from '../project.ts';
import { plural, reportDiagnostics, reportError } from './helpers.ts';

export const checkCommand = defineCommand({
  name: 'check',
  aliases: ['c'],
  description: 'Check your project for errors',
  args: {
    input: { type: 'string', description: 'Source file or project directory', required: false },
  },
  flags: {
    config: configFlag(),
    strict: { type: 'boolean', description: 'Treat warnings as errors' },
  },
  examples: ['fx check', 'fx check src/main.tfx', 'fx check --strict'],
  async run(ctx) {
    const started = Date.now();
    const project = await loadProject(ctx.cwd, ctx.args.input, ctx.flags.config);
    let result;
    try {
      const { checkProject } = await loadFxCore();
      result = await checkProject(project.files, projectOptions(project));
    } catch (error) {
      reportError(ctx, 'E_CHECK', error);
      return 1;
    }

    const files = result.sources.length;
    const errors = result.diagnostics.filter((item) => item.severity === 'error').length;
    const warnings = result.diagnostics.filter((item) => item.severity !== 'error').length;
    const strict = ctx.flags.strict ?? false;
    const meta = {
      files: result.sources.map((source) => source.path),
      diagnostics: result.diagnostics,
      errors,
      warnings,
      strict,
    };

    if (!result.ok) {
      ctx.log.error("We found a few things to fix. Here's what we noticed:");
      reportDiagnostics(ctx, result.diagnostics);
      ctx.summary({
        durationMs: Date.now() - started,
        files,
        errors,
        warnings,
        ok: false,
        message: `${plural(errors, 'error')} found in ${plural(files, 'file')}.`,
        meta,
      });
      return 1;
    }

    if (strict && warnings > 0) {
      ctx.log.error("We found a few things to fix. Here's what we noticed:");
      reportDiagnostics(ctx, result.diagnostics);
      ctx.diagnostic({
        severity: 'error',
        code: 'E_CHECK_STRICT',
        message: `Strict mode treats ${plural(warnings, 'warning')} as errors.`,
      });
      ctx.summary({
        durationMs: Date.now() - started,
        files,
        errors: warnings,
        warnings,
        ok: false,
        message: `Strict mode failed because of ${plural(warnings, 'warning')}.`,
        meta,
      });
      return 1;
    }

    reportDiagnostics(ctx, result.diagnostics);
    ctx.summary({
      durationMs: Date.now() - started,
      files,
      errors: 0,
      warnings,
      message: `${plural(files, 'file')} checked — everything looks good!`,
      meta,
    });
    return 0;
  },
});
