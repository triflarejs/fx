import { spawn } from 'node:child_process';
import os from 'node:os';

import { LauncherError, notInstalled } from './errors.ts';
import type { ExitCode } from './errors.ts';

export function signalExitCode(signal: NodeJS.Signals | null): number {
  if (!signal) return 1;
  const number = os.constants.signals[signal];
  return typeof number === 'number' ? 128 + number : 1;
}

export function handoffToVersion(
  version: string,
  binaryPath: string,
  argv: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(binaryPath, argv, {
      stdio: 'inherit',
      env: {
        ...env,
        FX_LAUNCHED: '1',
        FX_CURRENT_VERSION: version,
      },
    });

    let settled = false;
    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      process.removeListener('SIGTERM', onTerm);
      process.removeListener('SIGHUP', onHup);
      resolve(code);
    };
    const forward = (signal: NodeJS.Signals) => {
      if (child.exitCode === null && child.signalCode === null) {
        try {
          child.kill(signal);
        } catch {
          // The child may already be gone.
        }
      }
    };
    const onTerm = () => forward('SIGTERM');
    const onHup = () => forward('SIGHUP');
    process.on('SIGTERM', onTerm);
    process.on('SIGHUP', onHup);

    child.on('error', (error: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      process.removeListener('SIGTERM', onTerm);
      process.removeListener('SIGHUP', onHup);
      if (error.code === 'ENOENT') {
        reject(notInstalled(version));
        return;
      }
      reject(new LauncherError('FX_E_LAUNCHER', `Could not run Fx ${version}: ${error.message}`));
    });

    child.on('exit', (code, signal) => {
      if (code !== null) finish(code);
      else finish(signalExitCode(signal));
    });
  });
}

export async function runCliInProcess(argv: readonly string[]): Promise<ExitCode> {
  const cli = await import('../cli/index.ts');
  return cli.runCli(argv);
}

export function spawnLauncherCommand(
  launcherPath: string,
  argv: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const childEnv: NodeJS.ProcessEnv = { ...env };
    delete childEnv['FX_LAUNCHED'];
    const child = spawn(launcherPath, argv, { stdio: 'inherit', env: childEnv });
    child.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        reject(new LauncherError('FX_E_LAUNCHER', `Launcher not found: ${launcherPath}`));
        return;
      }
      reject(new LauncherError('FX_E_LAUNCHER', error.message));
    });
    child.on('exit', (code, signal) => {
      resolve(code ?? signalExitCode(signal));
    });
  });
}
