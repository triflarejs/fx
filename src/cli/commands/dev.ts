import { watch } from 'node:fs';
import path from 'node:path';

import { defineCommand } from '@triflarejs/libconsole';

import { serverFlags } from '../flags.ts';
import { loadFxCore, loadProject, projectCompileOptions } from '../project.ts';
import { formatDuration, productDefaults, slugify } from '../product.ts';
import { startProjectServer } from '../serve.ts';
import { openBrowser, waitForShutdown } from './open.ts';
import { reportError } from './helpers.ts';

export const devCommand = defineCommand({
  name: 'dev',
  description: 'Preview your project as you make changes',
  args: {
    input: { type: 'string', description: 'Source file or project directory', required: false },
  },
  flags: serverFlags(productDefaults()),
  examples: ['fx dev', 'fx dev --port 4000', 'fx dev --no-open'],
  async run(ctx) {
    const { buildProject, MemoryCompileCache } = await loadFxCore();
    const project = await loadProject(ctx.cwd, ctx.args.input, ctx.flags.config);
    const host = ctx.flags.lan ? '0.0.0.0' : (ctx.flags.host ?? '127.0.0.1');
    const memoryCache = ctx.flags['no-cache'] ? undefined : new MemoryCompileCache();
    const reportTimings = (result: any) => {
      if (!ctx.flags.timings || !result.timings) return;
      const stages = Object.entries(result.timings.stages)
        .map(([stage, ms]) => `${stage} ${formatDuration(Number(ms))}`)
        .join(', ');
      ctx.log.info(`Compile timings: ${stages}; total ${formatDuration(result.timings.totalMs)}`);
    };

    const build = async () => {
      const options = await projectCompileOptions(project, ctx.flags, memoryCache);
      const result = await buildProject(project.files, options);
      reportTimings(result);
      return { archive: result.archive, name: result.config.name };
    };
    let built;
    try {
      built = await build();
    } catch (error) {
      reportError(ctx, 'E_DEV', error);
      return 1;
    }
    const filename = `${slugify(built.name || path.basename(project.root))}.pmp`;
    let server;
    try {
      server = await startProjectServer({
        data: built.archive,
        filename,
        host,
        port: ctx.flags.port,
        strictPort: Boolean(ctx.flags['strict-port']),
      });
    } catch (error) {
      reportError(ctx, 'E_SERVER', error);
      return 1;
    }

    ctx.log.ok(`Preview ready at ${server.editorUrl}`, {
      meta: {
        event: 'start',
        url: server.editorUrl,
        projectUrl: server.projectUrl,
        port: server.port,
        filename,
      },
    });
    ctx.log.info(`Project: ${server.projectUrl}`);
    if (ctx.flags.open && ctx.interactive) {
      if (!openBrowser(server.editorUrl)) {
        ctx.diagnostic({
          severity: 'warning',
          code: 'W_BROWSER',
          message: 'Could not launch a browser; open the editor link above.',
        });
      }
    }
    ctx.log.step("Watching for changes. Press Ctrl+C when you're done.");

    let timer: NodeJS.Timeout | null = null;
    let building = false;
    let pending = false;
    const rebuild = async () => {
      if (building) {
        pending = true;
        return;
      }
      building = true;
      try {
        const fresh = await loadProject(ctx.cwd, ctx.args.input, ctx.flags.config);
        const options = await projectCompileOptions(fresh, ctx.flags, memoryCache);
        const result = await buildProject(fresh.files, options);
        reportTimings(result);
        server.update(result.archive);
        ctx.log.ok(`Rebuilt ${filename}.`, { meta: { event: 'rebuild', filename, port: server.port } });
      } catch (error) {
        reportError(ctx, 'E_DEV_BUILD', error);
      } finally {
        building = false;
        if (pending) {
          pending = false;
          void rebuild();
        }
      }
    };
    let watcher: ReturnType<typeof watch> | null = null;
    try {
      watcher = watch(project.root, { recursive: true }, (_event, changed) => {
        if (!changed) return;
        const name = String(changed).replace(/\\/gu, '/');
        if (/node_modules|(^|\/)(build|dist|\.git)(\/|$)/u.test(name)) return;
        const extension = productDefaults().sourceExtension.toLowerCase();
        if (!name.toLowerCase().endsWith(extension) && !/\.ya?ml$/iu.test(name) && !name.startsWith('assets/')) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          void rebuild();
        }, 100);
      });
    } catch (error) {
      ctx.diagnostic({
        severity: 'warning',
        code: 'W_WATCH',
        message: `Could not watch for changes: ${(error as Error).message}`,
      });
    }

    await waitForShutdown();
    if (timer) clearTimeout(timer);
    watcher?.close();
    await server.close();
    return 0;
  },
});
