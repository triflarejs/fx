import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { CliError, defineCommand } from '@triflarejs/libconsole';

import { configFlag } from '../flags.ts';
import { loadFxCore, loadProject } from '../project.ts';
import { productDefaults } from '../product.ts';
import { plural, usageError } from './helpers.ts';

export const fmtCommand = defineCommand({
  name: 'fmt',
  aliases: ['format'],
  description: 'Format your sources',
  args: {
    input: { type: 'string', description: 'Source file or project directory', required: false },
  },
  flags: {
    config: configFlag(),
    check: { type: 'boolean', description: 'Do not write files; exit 1 if formatting is needed' },
    stdin: { type: 'boolean', description: 'Format source read from standard input' },
    stdout: { type: 'boolean', description: 'Write formatted source to standard output instead of files' },
  },
  examples: ['fx fmt', 'fx fmt src/main.tfx', 'fx fmt --check', 'fx fmt --stdin'],
  async run(ctx) {
    const { formatSource } = await loadFxCore();
    if (ctx.flags.stdin) {
      if (ctx.args.input !== undefined) usageError('--stdin does not take a file argument.');
      const source = readFileSync(0, 'utf8');
      const code = formatSource(source, '<stdin>');
      const changed = code !== source;
      if (ctx.flags.check) {
        if (changed) {
          ctx.diagnostic({ severity: 'error', code: 'E_FORMAT', message: 'Standard input is not formatted.' });
          return 1;
        }
        ctx.log.ok('Standard input is formatted.');
        return 0;
      }
      if (ctx.mode === 'json') {
        ctx.log.info('Formatted standard input.', { meta: { file: '<stdin>', changed, checked: false, code } });
      } else if (ctx.mode !== 'quiet') {
        process.stdout.write(code);
      }
      return 0;
    }

    const started = Date.now();
    const project = await loadProject(ctx.cwd, ctx.args.input, ctx.flags.config);
    const extension = productDefaults().sourceExtension.toLowerCase();
    const files =
      ctx.args.input !== undefined && project.inputFile !== undefined
        ? [project.inputFile]
        : project.files
            .map((file) => file.path)
            .filter((file) => file.toLowerCase().endsWith(extension))
            .sort();
    if (files.length === 0) {
      throw CliError.runtime(`No ${extension} files found.`, { code: 'E_NO_FILES' });
    }
    if (ctx.flags.stdout && ctx.flags.check) usageError('--stdout cannot be combined with --check.');
    if (ctx.flags.stdout && files.length !== 1) {
      usageError('--stdout requires a single file; pass one or use --stdin.');
    }

    const results: Array<{ file: string; changed: boolean }> = [];
    const parseIssues: Array<{ file: string; message: string }> = [];
    let changedCount = 0;
    let parseErrors = 0;
    let stdoutCode: string | null = null;

    for (const relative of files) {
      const absolute = path.resolve(project.root, relative);
      const source = readFileSync(absolute, 'utf8');
      try {
        const code = formatSource(source, relative);
        const changed = code !== source;
        results.push({ file: relative, changed });
        if (changed) changedCount += 1;
        if (ctx.flags.check) continue;
        if (ctx.flags.stdout) {
          stdoutCode = code;
          continue;
        }
        if (changed) writeFileSync(absolute, code);
      } catch (error) {
        parseErrors += 1;
        parseIssues.push({ file: relative, message: (error as Error).message });
      }
    }

    if (parseIssues.length > 0) {
      ctx.log.error("We found a few things to fix. Here's what we noticed:");
      for (const issue of parseIssues) {
        ctx.diagnostic({ severity: 'error', code: 'E_FORMAT', message: `${issue.file}: ${issue.message}` });
      }
    }

    if (ctx.flags.stdout) {
      if (stdoutCode !== null) {
        if (ctx.mode === 'json') {
          ctx.log.info('Formatted source.', {
            meta: { file: files[0], changed: changedCount > 0, checked: false, code: stdoutCode },
          });
        } else if (ctx.mode !== 'quiet') {
          process.stdout.write(stdoutCode);
        }
      }
      return parseErrors > 0 ? 1 : 0;
    }

    if (ctx.flags.check) {
      for (const entry of results) {
        if (entry.changed) {
          ctx.diagnostic({ severity: 'warning', code: 'W_FORMAT', message: `${entry.file} is not formatted.` });
        }
      }
      const ok = changedCount === 0 && parseErrors === 0;
      ctx.summary({
        durationMs: Date.now() - started,
        files: results.length,
        errors: parseErrors,
        warnings: changedCount,
        ok,
        message:
          parseErrors > 0
            ? `${plural(parseErrors, 'file')} could not be parsed.`
            : changedCount > 0
              ? `${plural(changedCount, 'file')} need formatting.`
              : `${plural(results.length, 'file')} checked — everything is formatted!`,
        meta: { files: results, changed: changedCount, checked: true, errors: parseErrors },
      });
      return ok ? 0 : 1;
    }

    const ok = parseErrors === 0;
    ctx.summary({
      durationMs: Date.now() - started,
      files: results.length,
      errors: parseErrors,
      warnings: 0,
      ok,
      message: !ok
        ? `${plural(parseErrors, 'file')} could not be parsed.`
        : changedCount > 0
          ? `Formatted ${plural(changedCount, 'file')}.`
          : 'All files are already formatted.',
      meta: { files: results, changed: changedCount, checked: false, errors: parseErrors },
    });
    return ok ? 0 : 1;
  },
});
