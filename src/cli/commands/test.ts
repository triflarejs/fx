import { defineCommand } from '@triflarejs/libconsole';

import { configFlag } from '../flags.ts';
import { loadFxCore, loadProject, projectNetworkEnabled, projectTrustOptions } from '../project.ts';
import { formatDuration } from '../product.ts';
import { runtimeOptions, startHeadlessVmProgress } from '../runtime.ts';
import { plural, reportError } from './helpers.ts';

function exitCode(value: unknown): 0 | 1 | 2 | 130 {
  if (value === 0 || value === 1 || value === 2 || value === 130) return value;
  return 1;
}

export const testCommand = defineCommand({
  name: 'test',
  description: 'Run your project tests',
  args: {
    files: { type: 'string', variadic: true, description: 'Test files relative to the project', required: false },
  },
  flags: {
    config: configFlag(),
    filter: { type: 'string', alias: 't', description: 'Only run tests whose name or file contains text' },
    timeout: { type: 'number', description: 'Per-test timeout in milliseconds' },
    seed: { type: 'number', description: 'Seed the random generator' },
    'ticks-per-second': { type: 'number', description: 'Frames per second of simulated project time' },
    slow: { type: 'boolean', description: 'Run tests asynchronously' },
    'allow-project-extensions': { type: 'boolean', description: "Trust this project's extensions for this run" },
    'allow-external-io': { type: 'boolean', description: 'Allow network access during tests' },
  },
  examples: ['fx test', 'fx test test/score.test.tfx', 'fx test --filter score'],
  async run(ctx) {
    const started = Date.now();
    const project = await loadProject(ctx.cwd, undefined, ctx.flags.config);
    const options: Record<string, unknown> = { ...runtimeOptions() };
    if (ctx.flags.filter !== undefined) options['filter'] = ctx.flags.filter;
    if (ctx.flags.timeout !== undefined) options['timeout'] = ctx.flags.timeout;
    if (ctx.flags.seed !== undefined) options['seed'] = ctx.flags.seed;
    if (ctx.flags['ticks-per-second'] !== undefined) options['ticksPerSecond'] = ctx.flags['ticks-per-second'];
    if (ctx.flags.slow) options['slow'] = true;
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

    let result: any;
    const progress = startHeadlessVmProgress(ctx);
    let vmStarted = false;
    options['onEvent'] = (event: any) => {
      if (event?.event === 'test-result') {
        vmStarted = true;
        progress.complete();
      } else if (event?.event === 'run-end' && !vmStarted) {
        progress.cancel();
      }
    };
    try {
      const { test: runProjectTests } = await loadFxCore();
      result = await runProjectTests(project.files, options);
    } catch (error) {
      progress.fail();
      reportError(ctx, 'E_TEST', error);
      return 1;
    }
    if (!vmStarted) progress.cancel();

    for (const diagnostic of result.diagnostics ?? []) {
      const input: any = {
        severity: 'error',
        code: String(diagnostic.code ?? 'E_TEST'),
        message: String(diagnostic.message ?? diagnostic),
      };
      if (diagnostic.file) {
        input.location = {
          file: diagnostic.file,
          line: diagnostic.line ?? 1,
          column: diagnostic.column ?? 1,
        };
      }
      ctx.diagnostic(input);
    }
    for (const file of result.files ?? []) {
      ctx.log.info(String(file.file));
      for (const item of file.tests ?? []) {
        const label = `  ${item.name} (${formatDuration(item.durationMs ?? 0)})`;
        if (item.status === 'passed') ctx.log.ok(label);
        else if (item.status === 'failed' || item.status === 'error') {
          const message = item.error?.message ? `: ${item.error.message}` : '';
          ctx.log.error(`${label}${message}`);
          if (Array.isArray(item.generated) && item.generated.length > 0) {
            const values = item.generated
              .map((value: unknown) => (typeof value === 'string' ? JSON.stringify(value) : String(value)))
              .join(', ');
            ctx.log.info(`    Generated: ${values}`);
          }
          if (item.seed !== undefined) {
            const replay = `fx test ${String(file.file)} --filter ${JSON.stringify(String(item.name))} --seed ${item.seed}`;
            ctx.log.info(`    Replay with: ${replay}`);
          }
        } else {
          ctx.log.info(`${label} ${item.status}`);
        }
      }
    }
    for (const warning of result.warnings ?? []) {
      ctx.diagnostic({ severity: 'warning', code: 'W_TEST', message: String(warning) });
    }

    const counts = result.counts ?? {};
    const failed = Number(counts.failed ?? 0) + Number(counts.errors ?? 0);
    const passed = Number(counts.passed ?? 0);
    const warnings = (result.warnings ?? []).length;
    const durationMs = Number(result.durationMs ?? Date.now() - started);
    const startedAt = result.startTime ?? new Date().toISOString();
    const ok = Boolean(result.ok);
    const mappedFiles = (result.files ?? []).map((file: any) => ({
      file: file.file,
      status: file.status,
      tests: (file.tests ?? []).map((item: any) => ({
        name: item.name,
        status: item.status,
        durationMs: item.durationMs,
        ...(item.ticks === undefined ? {} : { ticks: item.ticks }),
        ...(item.seed === undefined ? {} : { seed: item.seed }),
        ...(item.generatorVersion === undefined ? {} : { generatorVersion: item.generatorVersion }),
        ...(item.generated === undefined ? {} : { generated: item.generated }),
        ...(item.generatedCount === undefined ? {} : { generatedCount: item.generatedCount }),
        ...(item.error === undefined ? {} : { error: item.error }),
        ...(item.status === 'failed' || item.status === 'error'
          ? item.seed === undefined
            ? {}
            : {
                replay: `fx test ${String(file.file)} --filter ${JSON.stringify(String(item.name))} --seed ${item.seed}`,
              }
          : {}),
      })),
    }));

    ctx.summary({
      durationMs,
      files: mappedFiles.length,
      errors: failed,
      warnings,
      ok,
      message: ok ? `All ${plural(passed, 'test')} passed.` : `${plural(failed, 'test')} failed.`,
      meta: {
        ok,
        counts,
        files: mappedFiles,
        diagnostics: result.diagnostics ?? [],
        startedAt,
        durationMs,
        ...(result.seed === undefined ? {} : { seed: result.seed }),
        ...(result.generatorVersion === undefined ? {} : { generatorVersion: result.generatorVersion }),
      },
    });
    return exitCode(result.exitCode);
  },
});
