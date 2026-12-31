import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { defineCommand } from '@triflarejs/libconsole';

import { compileFlags, configFlag, outFlag } from '../flags.ts';
import { formatDuration, productDefaults, slugify } from '../product.ts';
import { loadFxCore, loadProject, projectCompileOptions } from '../project.ts';
import { displayPath, reportError } from './helpers.ts';

export const buildCommand = defineCommand({
  name: 'build',
  aliases: ['b'],
  description: 'Compile your project into a .pmp archive',
  args: {
    input: { type: 'string', description: 'Source file or project directory', required: false },
  },
  flags: {
    config: configFlag(),
    out: outFlag,
    ...compileFlags,
  },
  examples: ['fx build', 'fx build src/main.tfx -o build/game.pmp'],
  async run(ctx) {
    const started = Date.now();
    const spinner = ctx.spinner({ text: 'Building your project...' });
    spinner.start();

    let project;
    let result;
    try {
      const { buildProject } = await loadFxCore();
      project = await loadProject(ctx.cwd, ctx.args.input, ctx.flags.config);
      result = await buildProject(project.files, await projectCompileOptions(project, ctx.flags));
    } catch (error) {
      spinner.fail('Build failed.');
      reportError(ctx, 'E_BUILD', error);
      return 1;
    }

    for (const warning of result.warnings) {
      ctx.diagnostic({ severity: 'warning', code: 'W_BUILD', message: warning });
    }

    const extension = productDefaults().sourceExtension;
    let output: string;
    if (ctx.flags.out !== undefined) {
      output = path.resolve(ctx.cwd, ctx.flags.out);
    } else if (project.inputFile !== undefined) {
      const base = project.inputFile.toLowerCase().endsWith(extension.toLowerCase())
        ? project.inputFile.slice(0, -extension.length)
        : project.inputFile;
      output = path.resolve(project.root, `${base}.pmp`);
    } else {
      output = path.join(
        project.root,
        productDefaults().outputDirectory,
        `${slugify(result.config.name || path.basename(project.root))}.pmp`,
      );
    }
    mkdirSync(path.dirname(output), { recursive: true });
    writeFileSync(output, result.archive);

    const blockCount = result.project.targets.reduce((sum, target) => sum + Object.keys(target.blocks).length, 0);
    const durationMs = Date.now() - started;
    const name = result.config.name || path.basename(project.root);
    const display = displayPath(ctx.cwd, output);
    spinner.succeed(`Built ${name}.`);
    if (ctx.flags.timings && result.timings) {
      const stages = Object.entries(result.timings.stages)
        .map(([stage, ms]) => `${stage} ${formatDuration(Number(ms))}`)
        .join(', ');
      ctx.log.info(`Compile timings: ${stages}; total ${formatDuration(result.timings.totalMs)}`);
    }
    ctx.summary({
      durationMs,
      files: result.files.length,
      errors: 0,
      warnings: result.warnings.length,
      message: `Done! Your project is ready at ${display}.`,
      meta: {
        output,
        sources: result.files,
        targets: result.project.targets.length,
        blocks: blockCount,
        assets: result.assets.size,
        extensions: result.project.extensions,
        warnings: result.warnings,
        ...(result.timings === undefined ? {} : { timings: result.timings }),
        ...(result.cache === undefined ? {} : { cache: result.cache }),
        durationMs,
      },
    });
    return 0;
  },
});
