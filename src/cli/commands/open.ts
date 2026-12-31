import { spawn } from 'node:child_process';
import path from 'node:path';

import { defineCommand } from '@triflarejs/libconsole';

import { serverFlags } from '../flags.ts';
import { loadFxCore, loadProject, projectCompileOptions } from '../project.ts';
import { formatDuration, productDefaults, slugify } from '../product.ts';
import { startProjectServer } from '../serve.ts';
import { reportError, usageError } from './helpers.ts';

export function openBrowser(url: string): boolean {
  try {
    const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
    const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
    const child = spawn(command, args, { stdio: 'ignore', detached: true });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

export async function waitForShutdown(): Promise<void> {
  await new Promise<void>((resolve) => {
    const done = () => {
      process.removeListener('SIGINT', done);
      process.removeListener('SIGTERM', done);
      resolve();
    };
    process.once('SIGINT', done);
    process.once('SIGTERM', done);
  });
}

export const openCommand = defineCommand({
  name: 'open',
  aliases: ['o'],
  description: 'Open your project in the PenguinMod editor',
  args: {
    input: { type: 'string', description: 'Source file or project directory', required: false },
  },
  flags: serverFlags(productDefaults()),
  examples: ['fx open', 'fx open --port 4000', 'fx open --no-open'],
  async run(ctx) {
    if (ctx.args.input !== undefined && ctx.args.input.toLowerCase().endsWith('.pmp')) {
      usageError('fx open needs .tfx sources or a directory, not a .pmp archive.', { code: 'E_INPUT' });
    }
    const project = await loadProject(ctx.cwd, ctx.args.input, ctx.flags.config);
    let result;
    try {
      const { buildProject } = await loadFxCore();
      result = await buildProject(project.files, await projectCompileOptions(project, ctx.flags));
    } catch (error) {
      reportError(ctx, 'E_BUILD', error);
      return 1;
    }
    if (ctx.flags.timings && result.timings) {
      const stages = Object.entries(result.timings.stages)
        .map(([stage, ms]) => `${stage} ${formatDuration(Number(ms))}`)
        .join(', ');
      ctx.log.info(`Compile timings: ${stages}; total ${formatDuration(result.timings.totalMs)}`);
    }
    const host = ctx.flags.lan ? '0.0.0.0' : (ctx.flags.host ?? '127.0.0.1');
    const filename = `${slugify(result.config.name || path.basename(project.root))}.pmp`;
    let server;
    try {
      server = await startProjectServer({
        data: result.archive,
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
    ctx.log.step("Press Ctrl+C when you're done.");
    await waitForShutdown();
    await server.close();
    return 0;
  },
});
