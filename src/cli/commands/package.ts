import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { CliError, defineCommand } from '@triflarejs/libconsole';

import { compileFlags, configFlag, outFlag } from '../flags.ts';
import { loadFxCore, loadProject, projectCompileOptions } from '../project.ts';
import { formatDuration, productDefaults, slugify } from '../product.ts';
import { reportError } from './helpers.ts';

export const packageCommand = defineCommand({
  name: 'package',
  aliases: ['pack'],
  description: 'Package your project to share',
  args: {
    input: { type: 'string', description: 'Source, directory, or .pmp archive', required: false },
  },
  flags: {
    config: configFlag(),
    out: outFlag,
    target: {
      type: 'string',
      choices: ['zip', 'html', 'none'],
      default: 'zip',
      description: 'Packaging target',
    },
    ...compileFlags,
  },
  examples: ['fx package', 'fx package --target zip', 'fx package build/game.pmp -o dist/game.zip'],
  async run(ctx) {
    const started = Date.now();
    const target = ctx.flags.target;
    let archive: Uint8Array;
    let name: string;
    let warnings: string[] = [];
    if (ctx.args.input !== undefined && ctx.args.input.toLowerCase().endsWith('.pmp')) {
      try {
        archive = new Uint8Array(readFileSync(path.resolve(ctx.cwd, ctx.args.input)));
      } catch (error) {
        throw CliError.runtime(`Could not read ${ctx.args.input}: ${(error as Error).message}`, { code: 'E_INPUT' });
      }
      name = path.basename(ctx.args.input, '.pmp');
    } else {
      const project = await loadProject(ctx.cwd, ctx.args.input, ctx.flags.config);
      let result;
      try {
        const { buildProject } = await loadFxCore();
        result = await buildProject(project.files, await projectCompileOptions(project, ctx.flags));
      } catch (error) {
        reportError(ctx, 'E_BUILD', error);
        return 1;
      }
      for (const warning of result.warnings) {
        ctx.diagnostic({ severity: 'warning', code: 'W_BUILD', message: warning });
      }
      if (ctx.flags.timings && result.timings) {
        const stages = Object.entries(result.timings.stages)
          .map(([stage, ms]) => `${stage} ${formatDuration(Number(ms))}`)
          .join(', ');
        ctx.log.info(`Compile timings: ${stages}; total ${formatDuration(result.timings.totalMs)}`);
      }
      warnings = result.warnings;
      archive = result.archive;
      name = slugify(result.config.name || path.basename(project.root));
    }
    if (target === 'none') {
      ctx.log.ok('No package target selected; nothing was written.', {
        meta: { target: 'none', output: null, warnings },
      });
      return 0;
    }
    const directory = path.join(ctx.cwd, productDefaults().outputDirectory);
    if (target === 'zip') {
      const output =
        ctx.flags.out !== undefined ? path.resolve(ctx.cwd, ctx.flags.out) : path.join(directory, `${name}.zip`);
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      zip.file(`${name}.pmp`, archive);
      zip.file('README.txt', `Packaged with Triflare Fx.\nLoad ${name}.pmp in the PenguinMod editor.\n`);
      mkdirSync(path.dirname(output), { recursive: true });
      writeFileSync(output, await zip.generateAsync({ type: 'nodebuffer' }));
      const display = path.relative(ctx.cwd, output).replace(/\\/gu, '/');
      ctx.summary({
        durationMs: Date.now() - started,
        files: 2,
        errors: 0,
        warnings: warnings.length,
        message: `Done! Your project is ready at ${display}.`,
        meta: { target, output, files: [`${name}.pmp`, 'README.txt'], warnings },
      });
      return 0;
    }
    const output =
      ctx.flags.out !== undefined ? path.resolve(ctx.cwd, ctx.flags.out) : path.join(directory, `${name}.html`);
    const base64 = Buffer.from(archive).toString('base64');
    const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${name}</title></head>
<body>
<h1>${name}</h1>
<p>Download the project and open it in the PenguinMod editor.</p>
<p><a download="${name}.pmp" href="data:application/octet-stream;base64,${base64}">Download ${name}.pmp</a></p>
</body>
</html>
`;
    mkdirSync(path.dirname(output), { recursive: true });
    writeFileSync(output, html);
    const display = path.relative(ctx.cwd, output).replace(/\\/gu, '/');
    ctx.summary({
      durationMs: Date.now() - started,
      files: 1,
      errors: 0,
      warnings: warnings.length,
      message: `Done! Your project is ready at ${display}.`,
      meta: { target, output, bytes: html.length, warnings },
    });
    return 0;
  },
});
