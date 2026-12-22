import { defineCommand } from '@triflarejs/libconsole';

import { configFlag } from '../flags.ts';
import { commitProject, loadFxCore, loadProject } from '../project.ts';
import { productDefaults } from '../product.ts';
import { plural, reportDiagnostics, reportError } from './helpers.ts';

export const lintCommand = defineCommand({
  name: 'lint',
  description: 'Lint your sources for common problems',
  args: {
    input: { type: 'string', description: 'Source file or project directory', required: false },
  },
  flags: {
    config: configFlag(),
    fix: { type: 'boolean', description: 'Apply safe fixes' },
  },
  examples: ['fx lint', 'fx lint src/main.tfx', 'fx lint --fix'],
  async run(ctx) {
    const started = Date.now();
    const { fixSource, lintSource, parseConfigText } = await loadFxCore();
    const project = await loadProject(ctx.cwd, ctx.args.input, ctx.flags.config);
    const extension = productDefaults().sourceExtension.toLowerCase();
    let config: any = null;
    for (const name of ['fx.yaml', 'fx.yml']) {
      if (project.fs.exists(`/${name}`)) {
        try {
          config = parseConfigText(project.fs.readText(`/${name}`));
        } catch {
          config = null;
        }
        break;
      }
    }
    const targets =
      project.inputFile !== undefined
        ? [project.inputFile]
        : project.paths
            .filter((file) => file.toLowerCase().endsWith(extension))
            .map((file) => file.replace(/^\/+/u, ''));
    const diagnostics: any[] = [];
    let fixed = 0;

    try {
      for (const relative of targets) {
        const virtual = `/${relative}`;
        if (!project.fs.exists(virtual)) continue;
        let source = project.fs.readText(virtual);
        const first = lintSource(
          { text: source, path: relative },
          { config, ...(config?.fx?.lint === undefined ? {} : { lintConfig: config.fx.lint }) },
        );
        if (ctx.flags.fix && first.some((item: any) => item.fixable)) {
          const next = fixSource({ text: source, path: relative }, { config });
          if (next !== source) {
            project.fs.writeText(virtual, next);
            source = next;
            fixed += 1;
            const after = lintSource({ text: source, path: relative }, { config });
            diagnostics.push(...after);
            continue;
          }
        }
        diagnostics.push(...first);
      }
    } catch (error) {
      reportError(ctx, 'E_LINT', error);
      return 1;
    }
    if (fixed > 0) commitProject(project);

    const normalized = diagnostics.map((item: any) => ({
      severity: item.severity === 'error' ? 'error' : 'warning',
      code: String(item.ruleId ?? item.code ?? 'FX'),
      message: String(item.message ?? ''),
      file: item.file ? String(item.file).replace(/^\/+/u, '') : undefined,
      line: item.line,
      column: item.column,
    }));
    const errors = normalized.filter((item) => item.severity === 'error').length;
    const warnings = normalized.filter((item) => item.severity !== 'error').length;
    if (errors > 0) {
      ctx.log.error("We found a few things to fix. Here's what we noticed:");
    }
    reportDiagnostics(ctx, normalized as any);
    ctx.summary({
      durationMs: Date.now() - started,
      files: targets.length,
      errors,
      warnings,
      ok: errors === 0,
      message:
        errors > 0
          ? `${plural(errors, 'error')} found in ${plural(targets.length, 'file')}.`
          : `${plural(targets.length, 'file')} linted — everything looks good!`,
      meta: { fixed, diagnostics: normalized },
    });
    return errors === 0 ? 0 : 1;
  },
});
