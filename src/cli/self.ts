import { existsSync } from 'node:fs';
import path from 'node:path';
import { isSea } from 'node:sea';

import { spawnLauncherCommand } from '../launcher/handoff.ts';
import type { ExitCode } from '../launcher/errors.ts';
import { ensureBinLauncher, getFxHome, storePaths } from '../launcher/store.ts';

function cliBinaryPath(): string {
  if (isSea()) return process.execPath;
  return process.argv[1] ? path.resolve(process.argv[1]) : process.execPath;
}

export async function forwardSelf(argv: readonly string[]): Promise<ExitCode> {
  const home = getFxHome(process.env);
  const paths = storePaths(home);
  const selfPath = cliBinaryPath();
  const existed = existsSync(paths.binPath);
  if (!existed) ensureBinLauncher(home, selfPath);
  const same = existsSync(paths.binPath) && path.resolve(paths.binPath) === path.resolve(selfPath);
  if (existsSync(paths.binPath) && !same && (existed || isSea())) {
    return (await spawnLauncherCommand(paths.binPath, ['self', ...argv], process.env)) as ExitCode;
  }
  const { runSelf } = await import('../launcher/self.ts');
  return runSelf(argv, {
    home,
    env: process.env,
    cwd: process.cwd(),
    selfPath,
  });
}
