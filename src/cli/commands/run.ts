import { defineCommand, isCancel } from '@triflarejs/libconsole';

import { configFlag } from '../flags.ts';
import { loadFxCore, loadProject, projectNetworkEnabled, projectTrustOptions } from '../project.ts';
import { runtimeOptions, startHeadlessVmProgress } from '../runtime.ts';
import { createStdinPrompt } from '../stdin-prompt.ts';
import type { StdinPrompt } from '../stdin-prompt.ts';
import { reportError } from './helpers.ts';

function exitCode(value: unknown): 0 | 1 | 2 | 130 {
  if (value === 0 || value === 1 || value === 2 || value === 130) return value;
  return 1;
}

export const runCommand = defineCommand({
  name: 'run',
  description: 'Run your project in a headless VM',
  args: {
    files: { type: 'string', variadic: true, description: 'Run files relative to the project', required: false },
  },
  flags: {
    config: configFlag(),
    timeout: { type: 'number', description: 'Wall-clock budget for the whole run in milliseconds' },
    seed: { type: 'number', description: 'Seed the random generator' },
    'ticks-per-second': { type: 'number', description: 'Frames per second of simulated project time' },
    'allow-project-extensions': { type: 'boolean', description: "Trust this project's extensions for this run" },
    'allow-external-io': { type: 'boolean', description: 'Allow network access during a run' },
  },
  examples: ['fx run', 'fx run run/main.run.tfx', 'fx run --timeout 10000'],
  async run(ctx) {
    const started = Date.now();
    const project = await loadProject(ctx.cwd, undefined, ctx.flags.config);
    const options: Record<string, unknown> = { ...runtimeOptions() };
    if (ctx.flags.timeout !== undefined) options['timeout'] = ctx.flags.timeout;
    if (ctx.flags.seed !== undefined) options['seed'] = ctx.flags.seed;
    if (ctx.flags['ticks-per-second'] !== undefined) options['ticksPerSecond'] = ctx.flags['ticks-per-second'];
    if (ctx.flags['allow-project-extensions']) Object.assign(options, await projectTrustOptions(project));
    if (ctx.flags['allow-external-io']) {
      options['allowExternalIO'] = true;
      options['security'] = { network: true };
    } else if (await projectNetworkEnabled(project)) {
      options['allowExternalIO'] = true;
    }
    if (Array.isArray(ctx.args.files) && ctx.args.files.length > 0) {
      options['files'] = ctx.args.files.map((file: string) => file.replace(/^\.?\//u, ''));
    }
    let stdinPrompt: StdinPrompt | null = null;
    if (ctx.interactive) {
      options['prompt'] = async (message: string) => {
        const answer = await ctx.prompt.text(message);
        if (isCancel(answer)) throw new Error('Prompt cancelled');
        return String(answer);
      };
    } else {
      const prompt = createStdinPrompt((message) => {
        if (ctx.mode === 'compact' || ctx.mode === 'guided') process.stderr.write(message);
      });
      stdinPrompt = prompt;
      options['prompt'] = (message: string) => prompt.prompt(message);
    }

    let result: any;
    const progress = startHeadlessVmProgress(ctx);
    let runStarted = false;
    let vmStarted = false;
    options['onEvent'] = (event: any) => {
      if (event?.event === 'run-start') {
        runStarted = true;
      } else if (event?.event === 'output') {
        vmStarted = true;
        progress.complete();
      } else if (event?.event === 'run-end' && !vmStarted) {
        vmStarted = runStarted;
        if (runStarted) progress.complete();
        else progress.cancel();
      }
    };
    try {
      const { run: runProject } = await loadFxCore();
      result = await runProject(project.files, options);
    } catch (error) {
      progress.fail();
      reportError(ctx, 'E_RUN', error);
      return 1;
    } finally {
      stdinPrompt?.close();
    }
    if (!vmStarted) progress.cancel();

    for (const line of result.prints ?? []) {
      const text = typeof line === 'string' ? line : String(line.text ?? line.message ?? '');
      if (ctx.mode === 'compact' || ctx.mode === 'guided') {
        process.stdout.write(`${text}\n`);
      }
    }
    const warnings = result.warnings ?? [];
    for (const warning of warnings) {
      ctx.diagnostic({ severity: 'warning', code: 'W_RUN', message: String(warning) });
    }
    const errors = result.errors ?? [];
    for (const error of errors) {
      ctx.log.error(String(error));
    }
    const ok = Boolean(result.ok);
    if (!ok) {
      const message = result.error
        ? `${result.error.name ?? 'Error'}: ${result.error.message ?? 'run failed'}`
        : (errors[0] ?? 'Run failed');
      ctx.diagnostic({ severity: 'error', code: 'E_RUN', message: String(message) });
    }
    const durationMs = Number(result.durationMs ?? Date.now() - started);
    ctx.summary({
      durationMs,
      errors: ok ? 0 : Math.max(1, errors.length),
      warnings: warnings.length,
      ok,
      message: ok ? 'Run finished.' : 'Run failed.',
      meta: {
        ok,
        prints: result.prints ?? [],
        errors,
        warnings,
        ticks: result.ticks ?? 0,
        seed: result.seed ?? 0,
        durationMs,
      },
    });
    return ok ? 0 : exitCode(result.exitCode ?? 1);
  },
});
