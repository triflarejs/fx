import path from 'node:path';

import { defineCommand } from '@triflarejs/libconsole';

import { configFlag } from '../flags.ts';
import { commitProject, loadFxCore, loadProject } from '../project.ts';
import type { LoadedProject } from '../project.ts';
import { productDefaults } from '../product.ts';
import { plural, reportDiagnostics, reportError } from './helpers.ts';

function isLintDiagnostic(diagnostic: any): boolean {
  if (diagnostic.ruleId) return true;
  // Keep extension/config errors from checkProject that have no lint ruleId.
  return /^FX7\d\d$/u.test(String(diagnostic.code ?? ''));
}

function normalizeFile(file: string): string {
  return file.replace(/^\/+/u, '');
}

function applyLintFixes(project: LoadedProject, diagnostics: readonly any[]): number {
  const inserts = new Map<string, Map<string, { line: number; column: number; names: Set<string>; indent: string }>>();
  let fixed = 0;
  for (const diagnostic of diagnostics) {
    const fix = diagnostic.fix;
    if (!fix || fix.kind !== 'declare-variable' || !diagnostic.file) continue;
    const diagnosticFile = normalizeFile(diagnostic.file);
    const fixFile = normalizeFile(fix.file ?? diagnosticFile);
    if (diagnosticFile !== fixFile) continue;
    if (!Number.isInteger(fix.line) || !Number.isInteger(fix.column)) continue;
    const byPosition =
      inserts.get(diagnosticFile) ??
      new Map<string, { line: number; column: number; names: Set<string>; indent: string }>();
    const key = `${fix.line}:${fix.column}`;
    const insert = byPosition.get(key) ?? {
      line: fix.line,
      column: fix.column,
      names: new Set<string>(),
      indent: fix.indent ?? '    ',
    };
    insert.names.add(`${insert.indent}let ${fix.name} = 0;`);
    byPosition.set(key, insert);
    inserts.set(diagnosticFile, byPosition);
    fixed += 1;
  }

  for (const [file, byPosition] of inserts) {
    const virtual = `/${file}`;
    if (!project.fs.exists(virtual)) continue;
    const text = project.fs.readText(virtual);
    const newline = text.includes('\r\n') ? '\r\n' : '\n';
    const lines = text.split(/\r?\n/u);
    const ordered = [...byPosition.values()].sort((a, b) => b.line - a.line || b.column - a.column);
    for (const { line, column, names } of ordered) {
      const index = Math.min(Math.max(0, line - 1), lines.length - 1);
      const current = lines[index] ?? '';
      const offset = Math.min(Math.max(0, column), current.length);
      const insert = [...names].map((declaration) => `${newline}${declaration}`).join('');
      lines[index] = current.slice(0, offset) + insert + current.slice(offset);
    }
    project.fs.writeText(virtual, lines.join(newline));
  }
  return fixed;
}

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
    const project = await loadProject(ctx.cwd, ctx.args.input, ctx.flags.config);
    const { checkProject } = await loadFxCore();
    const extension = productDefaults().sourceExtension.toLowerCase();
    const allSources = project.paths.filter((file) => file.toLowerCase().endsWith(extension)).map(normalizeFile);
    const sourceSet = new Set(allSources);
    const targets =
      project.inputFile !== undefined
        ? [normalizeFile(project.inputFile)]
        : ctx.args.input
          ? (() => {
              const resolved = path.resolve(ctx.cwd, ctx.args.input);
              const relative = path.relative(project.root, resolved).replace(/\\/gu, '/');
              return allSources.filter(
                (file) => relative === '' || file === relative || file.startsWith(`${relative}/`),
              );
            })()
          : allSources;
    const selected = new Set(targets);
    const inScope = (diagnostic: any): boolean => {
      if (!diagnostic.file) return true;
      const file = normalizeFile(diagnostic.file);
      return selected.has(file) || !sourceSet.has(file);
    };
    const analyze = async (current: LoadedProject) => {
      const result = await checkProject(current.files, { sources: allSources });
      return result.diagnostics.filter((item) => isLintDiagnostic(item) && inScope(item));
    };

    let diagnostics: any[];
    try {
      diagnostics = await analyze(project);
    } catch (error) {
      reportError(ctx, 'E_LINT', error);
      return 1;
    }

    const files = targets.length;
    let fixed = 0;

    if (ctx.flags.fix && diagnostics.some((item) => item.fixable && item.fix)) {
      fixed = applyLintFixes(project, diagnostics);
      if (fixed > 0) {
        commitProject(project);
        try {
          const fresh = await loadProject(ctx.cwd, ctx.args.input, ctx.flags.config);
          diagnostics = await analyze(fresh);
        } catch (error) {
          reportError(ctx, 'E_LINT', error);
          return 1;
        }
      }
    }

    const normalized = diagnostics.map((item) => ({
      severity: item.severity === 'error' ? 'error' : 'warning',
      code: String(item.ruleId ?? item.code ?? 'FX'),
      message: String(item.message ?? ''),
      file: item.file ? normalizeFile(item.file) : undefined,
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
      files,
      errors,
      warnings,
      ok: errors === 0,
      message:
        errors > 0
          ? `${plural(errors, 'error')} found in ${plural(files, 'file')}.`
          : `${plural(files, 'file')} linted — everything looks good!`,
      meta: { fixed, diagnostics: normalized },
    });
    return errors === 0 ? 0 : 1;
  },
});
