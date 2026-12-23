import { existsSync } from 'node:fs';
import path from 'node:path';
import { isSea } from 'node:sea';

import type { Spinner } from '@triflarejs/libconsole';

import { FX_VERSION } from '../generated/product.ts';
import { LauncherError, notInstalled } from './errors.ts';
import type { ExitCode } from './errors.ts';
import { handoffToVersion, runCliInProcess, spawnLauncherCommand } from './handoff.ts';
import type { ForwardedStreams } from './handoff.ts';
import {
  binaryPathForVersion,
  cleanupOldBinaries,
  ensureBinLauncher,
  getFxHome,
  isInstalled,
  listInstalled,
  readConfig,
  releaseUrlFor,
  storePaths,
  writeConfig,
} from './store.ts';

export interface LauncherContext {
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  selfPath?: string;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
}

function ownBinaryPath(): string {
  if (isSea()) return process.execPath;
  const script = process.argv[1];
  return script ? path.resolve(script) : process.execPath;
}

function printLine(text: string, stream: (text: string) => void = (line) => process.stdout.write(`${line}\n`)): void {
  stream(text);
}

function isInteractive(env: NodeJS.ProcessEnv, argv: readonly string[]): boolean {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return false;
  if (argv.includes('--json') || argv.includes('--quiet')) return false;
  const ci = env['CI'];
  if (ci !== undefined && ci !== '' && ci !== 'false') return false;
  const noPrompt = env['FX_NO_PROMPT'];
  if (noPrompt !== undefined && noPrompt !== '' && noPrompt !== '0' && noPrompt !== 'false') return false;
  return true;
}

function cliStreams(ctx: LauncherContext): ForwardedStreams {
  return {
    ...(ctx.stdout === undefined ? {} : { stdout: ctx.stdout }),
    ...(ctx.stderr === undefined ? {} : { stderr: ctx.stderr }),
  };
}

function available(home: string, version: string): boolean {
  return version === FX_VERSION || isInstalled(home, version);
}

async function installedMatching(home: string, range: string): Promise<string | null> {
  const { default: semver } = await import('semver');
  const includePrerelease = /-/u.test(range);
  const candidates = listInstalled(home)
    .map((entry) => entry.version)
    .filter((version) => semver.satisfies(version, range, { includePrerelease }))
    .sort((left, right) => semver.rcompare(left, right));
  const chosen = candidates[0] ?? null;
  if (chosen !== null) return chosen;
  if (semver.satisfies(FX_VERSION, range, { includePrerelease })) return FX_VERSION;
  return null;
}

async function firstRun(
  home: string,
  env: NodeJS.ProcessEnv,
  argv: readonly string[],
  stdout?: (text: string) => void,
  stderr?: (text: string) => void,
): Promise<string> {
  if (!isInteractive(env, argv)) {
    throw new LauncherError(
      'FX_E_NO_VERSION',
      'No Fx version selected. Set fx.version in fx.yaml or run: fx self default <v>',
    );
  }
  const [{ isCancel }, { createLauncherReporter }, { loadManifest, resolveRelease }, { installRelease }] =
    await Promise.all([
      import('@triflarejs/libconsole'),
      import('./report.ts'),
      import('./manifest.ts'),
      import('./install.ts'),
    ]);
  const reporter = createLauncherReporter({
    argv,
    ...(stdout === undefined ? {} : { stdout }),
    ...(stderr === undefined ? {} : { stderr }),
  });
  const answer = await reporter.prompt.confirm('Install the latest Fx version?');
  if (isCancel(answer) || answer !== true) {
    throw new LauncherError('FX_E_NO_VERSION', 'No Fx version selected. Run: fx self install', 1);
  }
  const base = releaseUrlFor(home, env);
  const { manifest, url } = await loadManifest(base, { env });
  const release = resolveRelease(manifest, 'latest');
  const result = await installRelease(home, release, url.href, {
    env,
    spinner: reporter.spinner(),
  });
  const config = readConfig(home);
  writeConfig(home, { ...config, default: result.version });
  return result.version;
}

interface ResolvedSelection {
  version: string;
  fromFlag: boolean;
}

async function resolveWithNetwork(
  home: string,
  env: NodeJS.ProcessEnv,
  selector: string,
  autoInstall: boolean,
  spinner?: Spinner,
): Promise<ResolvedSelection> {
  const { loadManifest, resolveRelease } = await import('./manifest.ts');
  const base = releaseUrlFor(home, env);
  const { manifest, url } = await loadManifest(base, { env });
  const release = resolveRelease(manifest, selector);
  if (!available(home, release.version)) {
    if (!autoInstall) throw notInstalled(release.version);
    const { installRelease } = await import('./install.ts');
    await installRelease(home, release, url.href, {
      env,
      ...(spinner === undefined ? {} : { spinner }),
    });
  }
  return { version: release.version, fromFlag: autoInstall };
}

async function selectVersion(
  home: string,
  env: NodeJS.ProcessEnv,
  cwd: string,
  selector: string | undefined,
  argv: readonly string[],
  stdout?: (text: string) => void,
  stderr?: (text: string) => void,
  spinner?: Spinner,
): Promise<ResolvedSelection> {
  const [
    { default: semver },
    { findProjectPin },
    { assertSelector },
    { isSupportedExactVersion, unsupportedVersionError },
    { isPrereleaseChannel, isVersionChannel },
  ] = await Promise.all([
    import('semver'),
    import('./pin.ts'),
    import('./selector.ts'),
    import('./version.ts'),
    import('./version.ts'),
  ]);
  if (selector !== undefined) {
    if (selector === 'latest' || (isVersionChannel(selector) && isPrereleaseChannel(selector))) {
      return resolveWithNetwork(home, env, selector, true, spinner);
    }
    if (semver.valid(selector) !== null) {
      if (available(home, selector)) return { version: selector, fromFlag: true };
      return resolveWithNetwork(home, env, selector, true, spinner);
    }
    const match = await installedMatching(home, selector);
    if (match !== null) return { version: match, fromFlag: true };
    return resolveWithNetwork(home, env, selector, true, spinner);
  }

  const fromEnv = env['FX_VERSION'];
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') {
    const value = assertSelector(fromEnv.trim(), true);
    if (value === 'latest' || (isVersionChannel(value) && isPrereleaseChannel(value))) {
      return resolveWithNetwork(home, env, value, false);
    }
    if (semver.valid(value) !== null) {
      if (available(home, value)) return { version: value, fromFlag: false };
      throw notInstalled(value);
    }
    const match = await installedMatching(home, value);
    if (match !== null) return { version: match, fromFlag: false };
    return resolveWithNetwork(home, env, value, false);
  }

  const pin = await findProjectPin(cwd);
  if (pin !== null) {
    if (semver.valid(pin.version) !== null) {
      if (available(home, pin.version)) return { version: pin.version, fromFlag: false };
      throw notInstalled(pin.version);
    }
    if (isVersionChannel(pin.version) && isPrereleaseChannel(pin.version)) {
      return resolveWithNetwork(home, env, pin.version, false);
    }
    const match = await installedMatching(home, pin.version);
    if (match !== null) return { version: match, fromFlag: false };
    return resolveWithNetwork(home, env, pin.version, false);
  }

  const config = readConfig(home);
  if (config.default !== undefined) {
    if (!isSupportedExactVersion(config.default)) throw unsupportedVersionError(config.default);
    if (!available(home, config.default)) throw notInstalled(config.default);
    return { version: config.default, fromFlag: false };
  }

  return { version: await firstRun(home, env, argv, stdout, stderr), fromFlag: false };
}

async function dispatchInsideStore(
  home: string,
  selfPath: string,
  storeVersion: string,
  argv: readonly string[],
  ctx: LauncherContext,
): Promise<ExitCode> {
  const paths = storePaths(home);
  const env = ctx.env ?? process.env;
  if (argv[0] === 'self' && env['FX_FORCE_LAUNCHER'] !== '1') {
    try {
      ensureBinLauncher(home, selfPath);
    } catch {
      // A read-only store can still list and run installed versions.
    }
    if (path.resolve(paths.binPath) !== path.resolve(selfPath) && existsSync(paths.binPath)) {
      return (await spawnLauncherCommand(paths.binPath, argv, env)) as ExitCode;
    }
  }
  const { parseSelector } = await import('./selector.ts');
  const parsed = parseSelector(argv);
  process.env['FX_CURRENT_VERSION'] = storeVersion;
  return runCliInProcess(parsed.argv, cliStreams(ctx));
}

export async function main(
  argv: readonly string[] = process.argv.slice(2),
  ctx: LauncherContext = {},
): Promise<ExitCode> {
  const env = ctx.env ?? process.env;
  const cwd = path.resolve(ctx.cwd ?? process.cwd());
  const selfPath = ctx.selfPath ?? ownBinaryPath();
  const home = getFxHome(env);
  const out = ctx.stdout ?? ((line: string) => process.stdout.write(`${line}\n`));

  cleanupOldBinaries(home);

  if (argv[0] === '--launcher-version') {
    printLine(FX_VERSION, out);
    return 0;
  }
  if (env['FX_LAUNCHED'] === '1') {
    return runCliInProcess(argv, cliStreams(ctx));
  }

  const versionsDir = path.resolve(storePaths(home).versionsDir);
  const resolvedSelf = path.resolve(selfPath);
  const insideStore = resolvedSelf.startsWith(`${versionsDir}${path.sep}`);
  if (insideStore) {
    const storeVersion = path.relative(versionsDir, resolvedSelf).split(path.sep)[0] ?? '';
    if (storeVersion !== '') {
      return dispatchInsideStore(home, selfPath, storeVersion, argv, ctx);
    }
  }

  try {
    try {
      ensureBinLauncher(home, selfPath);
    } catch {
      // Normal commands must run from a read-only home or root filesystem.
    }

    const first = argv[0];
    if (first === 'self') {
      const { runSelf } = await import('./self.ts');
      return await runSelf(argv.slice(1), {
        home,
        env,
        cwd,
        selfPath,
        ...(ctx.stdout === undefined ? {} : { stdout: ctx.stdout }),
        ...(ctx.stderr === undefined ? {} : { stderr: ctx.stderr }),
      });
    }
    if (first === '--version' || first === '-v') {
      printLine(FX_VERSION, out);
      return 0;
    }
    if (first === '--help' || first === '-h') {
      return runCliInProcess(argv, cliStreams(ctx));
    }

    const { parseSelector } = await import('./selector.ts');
    const parsed = parseSelector(argv);
    const { createLauncherReporter } = await import('./report.ts');
    const progressReporter = createLauncherReporter({
      argv,
      ...(ctx.stdout === undefined ? {} : { stdout: ctx.stdout }),
      ...(ctx.stderr === undefined ? {} : { stderr: ctx.stderr }),
    });
    const selected = await selectVersion(
      home,
      env,
      cwd,
      parsed.selector,
      parsed.argv,
      ctx.stdout,
      ctx.stderr,
      progressReporter.spinner(),
    );
    process.env['FX_CURRENT_VERSION'] = selected.version;
    if (selected.version === FX_VERSION) {
      return runCliInProcess(parsed.argv, cliStreams(ctx));
    }
    const binary = binaryPathForVersion(home, selected.version);
    return (await handoffToVersion(selected.version, binary, parsed.argv, env, cliStreams(ctx))) as ExitCode;
  } catch (error) {
    const { createLauncherReporter } = await import('./report.ts');
    const reporter = createLauncherReporter({
      argv,
      ...(ctx.stdout === undefined ? {} : { stdout: ctx.stdout }),
      ...(ctx.stderr === undefined ? {} : { stderr: ctx.stderr }),
    });
    if (error instanceof LauncherError) {
      reporter.diagnostic({ severity: 'error', code: error.code, message: error.message });
      return error.exitCode;
    }
    const message = error instanceof Error ? error.message : String(error);
    reporter.diagnostic({ severity: 'error', code: 'FX_E_INTERNAL', message });
    return 1;
  }
}

export function resolveInstalledBinary(home: string, version: string): string {
  const record = listInstalled(home).find((entry) => entry.version === version);
  return record?.binaryPath ?? binaryPathForVersion(home, version);
}
