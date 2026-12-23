import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync, rmSync } from 'node:fs';
import path from 'node:path';

import { defineCommand } from '@triflarejs/libconsole';
import type { Command, Reporter } from '@triflarejs/libconsole';
import { commandHelp, formatHelp, rootHelp } from '@triflarejs/libconsole/cli';
import type { HelpContext } from '@triflarejs/libconsole/cli';

import { FX_VERSION, PRODUCT } from '../generated/product.ts';
import { LauncherError, usageError } from './errors.ts';
import type { ExitCode } from './errors.ts';
import { installLocalDev, linkLocalDev, resolveDevBinary } from './dev.ts';
import { installRelease, installedBinary } from './install.ts';
import { loadManifest, resolveRelease } from './manifest.ts';
import { createLauncherReporter } from './report.ts';
import type { LineWriter } from './report.ts';
import { assertSelector, isExactVersion } from './selector.ts';
import { isSupportedExactVersion, isVersionChannel, unsupportedVersionError } from './version.ts';
import {
  cleanupOldBinaries,
  ensureBinLauncher,
  getFxHome,
  isInstalled,
  listInstalled,
  readConfig,
  releaseUrlFor,
  replaceBinLauncher,
  rollbackBinLauncher,
  storePaths,
  trimTrailingSlashes,
  versionDir,
  writeConfig,
} from './store.ts';

export interface SelfOptions {
  home?: string;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  selfPath?: string;
  stdout?: LineWriter;
  stderr?: LineWriter;
}

const GLOBAL_FLAGS = new Set(['--json', '--quiet', '--no-color', '--verbose']);

const SELF_COMMANDS: readonly Command[] = [
  defineCommand({
    name: 'install',
    description: 'Install a version from the release manifest or a local dev build',
    args: {
      version: {
        type: 'string',
        required: false,
        description: 'Version, range, channel, or local binary path with --dev',
      },
    },
    flags: {
      default: { type: 'boolean', description: 'Set this version as the default' },
      force: { type: 'boolean', description: 'Replace an installed version' },
      dev: { type: 'boolean', description: 'Install a local dev build (copies the binary)' },
      channel: { type: 'string', description: 'Release channel: latest, beta, alpha, or dev' },
    },
    examples: [
      'fx self install 3.0.0 --default',
      'fx self install latest',
      'fx self install dev',
      'fx self install --dev ./dist-binaries/fx-3.0.0-linux-x64',
    ],
    run: () => 0,
  }),
  defineCommand({
    name: 'link',
    description: 'Link a local dev build so rebuilds run without reinstalling',
    args: {
      path: { type: 'string', required: false, description: 'Local binary path' },
    },
    flags: {
      default: { type: 'boolean', description: 'Set this dev version as the default' },
      force: { type: 'boolean', description: 'Replace an installed version' },
    },
    examples: ['fx self link', 'fx self link ./dist/main.js', 'fx self link ./dist-binaries/fx-3.0.0-linux-x64'],
    run: () => 0,
  }),
  defineCommand({
    name: 'uninstall',
    description: 'Remove an installed version',
    args: {
      version: { type: 'string', required: true, description: 'Exact installed version' },
    },
    examples: ['fx self uninstall 3.0.0'],
    run: () => 0,
  }),
  defineCommand({
    name: 'list',
    description: 'List installed versions',
    examples: ['fx self list'],
    run: () => 0,
  }),
  defineCommand({
    name: 'default',
    description: 'Show or set the default version',
    args: {
      version: { type: 'string', required: false, description: 'Exact installed version' },
    },
    flags: {
      clear: { type: 'boolean', description: 'Clear the default version' },
    },
    examples: ['fx self default 3.0.0', 'fx self default --clear'],
    run: () => 0,
  }),
  defineCommand({
    name: 'update',
    description: 'Install the latest version',
    flags: {
      default: { type: 'boolean', description: 'Set the installed version as the default' },
      channel: { type: 'string', description: 'Release channel: latest, beta, alpha, or dev' },
      dev: { type: 'boolean', description: 'Use the dev channel' },
    },
    examples: ['fx self update --default', 'fx self update --channel dev'],
    run: () => 0,
  }),
  defineCommand({
    name: 'launcher',
    description: 'Update or roll back the launcher (update, use <version>, rollback)',
    usage: 'fx self launcher update | use <version> | rollback',
    examples: ['fx self launcher update', 'fx self launcher use 3.0.0', 'fx self launcher rollback'],
    run: () => 0,
  }),
  defineCommand({
    name: 'repair',
    description: 'Restore the launcher binary',
    examples: ['fx self repair'],
    run: () => 0,
  }),
  defineCommand({
    name: 'config',
    description: 'Show or change settings (set release-url <url>, get)',
    usage: 'fx self config set release-url <url> | get',
    examples: ['fx self config set release-url https://example.com/releases', 'fx self config get'],
    run: () => 0,
  }),
];

function helpContext(reporter: Reporter): HelpContext {
  return {
    name: 'fx self',
    packageName: PRODUCT.name,
    version: FX_VERSION,
    description: 'Manage Fx versions and the launcher.',
    footer: undefined,
    columns: reporter.columns,
    render: { style: reporter.style, spacing: reporter.theme.spacing },
  };
}

function writeText(text: string, options: SelfOptions): void {
  if (options.stdout === undefined) {
    process.stdout.write(text);
    return;
  }
  const lines = text.endsWith('\n') ? text.slice(0, -1).split('\n') : text.split('\n');
  for (const line of lines) options.stdout(line);
}

interface ParsedArgs {
  positionals: string[];
  flags: Set<string>;
  values: Map<string, string>;
}

function parseFlags(
  argv: readonly string[],
  allowed: readonly string[],
  valueFlags: readonly string[] = [],
): ParsedArgs {
  const positionals: string[] = [];
  const flags = new Set<string>();
  const values = new Map<string, string>();
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index] ?? '';
    if (token.startsWith('--')) {
      const equals = token.indexOf('=');
      const name = equals < 0 ? token : token.slice(0, equals);
      const inline = equals < 0 ? undefined : token.slice(equals + 1);
      if (valueFlags.includes(name)) {
        let value = inline;
        if (value === undefined) {
          value = argv[index + 1];
          if (value === undefined || value === '') throw usageError(`Missing value for ${name}.`);
          index += 1;
        }
        if (value === '') throw usageError(`Missing value for ${name}.`);
        values.set(name, value);
        continue;
      }
      if (!allowed.includes(name) || inline !== undefined) throw usageError(`Unknown flag "${token}".`);
      flags.add(name);
      continue;
    }
    if (token.startsWith('-') && token.length > 1) {
      throw usageError(`Unknown flag "${token}".`);
    }
    positionals.push(token);
  }
  return { positionals, flags, values };
}

function assertChannel(value: string): string {
  if (!isVersionChannel(value)) {
    throw new LauncherError('FX_E_BAD_VERSION', `Invalid channel: ${value}. Use latest, beta, alpha, or dev.`, 2);
  }
  return value;
}

function runningVersion(home: string, options: SelfOptions): string | null {
  const fromEnv = options.env?.['FX_CURRENT_VERSION'];
  if (typeof fromEnv === 'string' && fromEnv !== '') return fromEnv;
  const selfPath = path.resolve(options.selfPath ?? '');
  const versionsDir = path.resolve(storePaths(home).versionsDir);
  if (selfPath.startsWith(`${versionsDir}${path.sep}`)) {
    return path.relative(versionsDir, selfPath).split(path.sep)[0] ?? null;
  }
  return null;
}

function smokeTest(candidate: string, env: NodeJS.ProcessEnv): boolean {
  try {
    const result = spawnSync(candidate, ['--launcher-version'], {
      env: { ...env, FX_LAUNCHER_SMOKE: '1' },
      timeout: 10_000,
      stdio: 'ignore',
    });
    return result.status === 0;
  } catch {
    return false;
  }
}

function updateDefault(home: string, version: string): void {
  const config = readConfig(home);
  writeConfig(home, { ...config, default: version });
}

function clearDefault(home: string): void {
  const config = readConfig(home);
  const next = { ...config };
  delete next.default;
  writeConfig(home, next);
}

export async function runSelf(argv: readonly string[], options: SelfOptions = {}): Promise<ExitCode> {
  const home = options.home ?? getFxHome(options.env);
  const env = options.env ?? process.env;
  const reporter = createLauncherReporter({
    argv,
    ...(options.stdout === undefined ? {} : { stdout: options.stdout }),
    ...(options.stderr === undefined ? {} : { stderr: options.stderr }),
  });
  const selfPath = options.selfPath ?? (process.argv[1] ? path.resolve(process.argv[1]) : process.execPath);
  const paths = storePaths(home);
  const rest = argv.filter((token) => !GLOBAL_FLAGS.has(token));

  try {
    cleanupOldBinaries(home);
    const command = rest[0];
    if (rest.includes('--version') || rest.includes('-v')) {
      writeText(`${FX_VERSION}\n`, options);
      return 0;
    }
    if (command === undefined) throw usageError('Missing self command. Run: fx self --help');
    const wantsHelp = rest.includes('--help') || rest.includes('-h');
    if (wantsHelp || command === 'help' || command === '--help' || command === '-h') {
      const requested = command === 'help' ? rest[1] : command;
      const doc =
        requested === undefined || requested === '--help' || requested === '-h'
          ? undefined
          : SELF_COMMANDS.find((entry) => entry.name === requested || entry.aliases.includes(requested));
      const context = helpContext(reporter);
      const lines = doc === undefined ? rootHelp(context, SELF_COMMANDS) : commandHelp(context, doc);
      writeText(formatHelp(lines), options);
      return 0;
    }

    if (command === 'install') {
      const parsed = parseFlags(rest.slice(1), ['--default', '--force', '--dev'], ['--channel']);
      const channel = parsed.values.get('--channel');
      const localDev = parsed.flags.has('--dev');
      if (localDev && channel !== undefined) throw usageError('--dev and --channel cannot be used together.');
      if (localDev) {
        if (parsed.positionals.length > 1) throw usageError('fx self install --dev takes at most one binary path.');
        ensureBinLauncher(home, selfPath);
        const source = resolveDevBinary(options.cwd ?? process.cwd(), parsed.positionals[0], selfPath);
        const result = installLocalDev(home, source, { force: parsed.flags.has('--force'), env });
        if (parsed.flags.has('--default')) updateDefault(home, result.version);
        const isDefault = parsed.flags.has('--default') || readConfig(home).default === result.version;
        const meta = {
          version: result.version,
          target: result.target,
          installed: result.installed,
          default: isDefault,
          dev: true,
          source: result.source,
        };
        reporter.log.ok(`Installed dev build Fx ${result.version} from ${result.source}.`, { meta });
        if (isDefault && parsed.flags.has('--default')) {
          reporter.log.info(`Default version set to ${result.version}.`, { meta: { default: result.version } });
        }
        return 0;
      }
      if (parsed.positionals.length > 1) throw usageError('fx self install takes at most one version.');
      if (channel !== undefined && parsed.positionals.length > 0) {
        throw usageError('Pass either a version or --channel, not both.');
      }
      const selector =
        channel !== undefined ? assertChannel(channel) : assertSelector(parsed.positionals[0] ?? 'latest', true);
      ensureBinLauncher(home, selfPath);
      const base = releaseUrlFor(home, env);
      const { manifest, url } = await loadManifest(base, { env });
      const release = resolveRelease(manifest, selector);
      const result = await installRelease(home, release, url.href, {
        force: parsed.flags.has('--force'),
        env,
        spinner: reporter.spinner(),
      });
      if (parsed.flags.has('--default')) updateDefault(home, result.version);
      const isDefault = parsed.flags.has('--default') || readConfig(home).default === result.version;
      const meta = {
        version: result.version,
        target: result.target,
        installed: result.installed,
        default: isDefault,
        channel: release.channel ?? null,
      };
      if (result.installed) {
        reporter.log.ok(`Installed Fx ${result.version} (${result.target}).`, { meta });
      } else {
        reporter.log.ok(`Fx ${result.version} is already installed.`, { meta });
      }
      if (isDefault && parsed.flags.has('--default')) {
        reporter.log.info(`Default version set to ${result.version}.`, { meta: { default: result.version } });
      }
      return 0;
    }

    if (command === 'link') {
      const parsed = parseFlags(rest.slice(1), ['--default', '--force']);
      if (parsed.positionals.length > 1) throw usageError('fx self link takes at most one path.');
      ensureBinLauncher(home, selfPath);
      const source = resolveDevBinary(options.cwd ?? process.cwd(), parsed.positionals[0], selfPath);
      const result = linkLocalDev(home, source, { force: parsed.flags.has('--force'), env });
      if (parsed.flags.has('--default')) updateDefault(home, result.version);
      const isDefault = parsed.flags.has('--default') || readConfig(home).default === result.version;
      const meta = {
        version: result.version,
        target: result.target,
        linked: true,
        source: result.source,
        default: isDefault,
      };
      reporter.log.ok(`Linked dev build Fx ${result.version} from ${result.source}.`, { meta });
      if (isDefault && parsed.flags.has('--default')) {
        reporter.log.info(`Default version set to ${result.version}.`, { meta: { default: result.version } });
      }
      return 0;
    }

    if (command === 'uninstall') {
      const parsed = parseFlags(rest.slice(1), []);
      const target = parsed.positionals[0];
      if (target === undefined) throw usageError('fx self uninstall needs an exact version.');
      if (parsed.positionals.length > 1) throw usageError('fx self uninstall takes one version.');
      if (!isExactVersion(target)) throw new LauncherError('FX_E_BAD_VERSION', `Invalid version: ${target}.`, 2);
      if (!isInstalled(home, target)) {
        throw new LauncherError(
          'FX_E_NOT_INSTALLED',
          `Version ${target} is not installed. Run: fx self install ${target}`,
        );
      }
      if (readConfig(home).default === target) {
        throw new LauncherError('FX_E_UNINSTALL_RUNNING', `Cannot uninstall ${target}: it is the default version.`);
      }
      if (runningVersion(home, { ...options, selfPath }) === target) {
        throw new LauncherError('FX_E_UNINSTALL_RUNNING', `Cannot uninstall ${target}: it is running.`);
      }
      rmSync(versionDir(home, target), { recursive: true, force: true });
      reporter.log.ok(`Uninstalled Fx ${target}.`, { meta: { version: target, removed: true } });
      return 0;
    }

    if (command === 'list') {
      const parsed = parseFlags(rest.slice(1), []);
      if (parsed.positionals.length > 0) throw usageError('fx self list takes no arguments.');
      const config = readConfig(home);
      const running = runningVersion(home, { ...options, selfPath });
      const versions = listInstalled(home).map((entry) => ({
        ...entry,
        default: config.default === entry.version,
        running: running === entry.version,
      }));
      const meta = {
        default: config.default ?? null,
        running: running ?? null,
        versions: versions.map((entry) => ({
          version: entry.version,
          target: entry.target,
          installedAt: entry.installedAt,
          default: entry.default,
          running: entry.running,
          dev: entry.dev,
          linked: entry.link !== undefined,
          source: entry.source ?? entry.link ?? null,
        })),
      };
      if (versions.length === 0) {
        reporter.log.info('No Fx versions are installed. Run: fx self install', { meta });
      } else {
        const table = reporter.table({
          columns: [
            { key: 'version', header: 'Version' },
            { key: 'target', header: 'Target' },
            { key: 'default', header: 'Default' },
            { key: 'running', header: 'Running' },
          ],
          rows: versions.map((entry) => ({
            version: entry.version,
            target: entry.target,
            default: entry.default ? 'yes' : 'no',
            running: entry.running ? 'yes' : 'no',
          })),
        });
        reporter.log.info(table, { meta });
      }
      return 0;
    }

    if (command === 'default') {
      const parsed = parseFlags(rest.slice(1), ['--clear']);
      if (parsed.flags.has('--clear')) {
        if (parsed.positionals.length > 0) throw usageError('fx self default --clear takes no version.');
        clearDefault(home);
        reporter.log.ok('Default version cleared.', { meta: { default: null } });
        return 0;
      }
      const target = parsed.positionals[0];
      if (target === undefined) {
        const current = readConfig(home).default ?? null;
        reporter.log.info(`Default version: ${current ?? '(none)'}.`, { meta: { default: current } });
        return 0;
      }
      if (parsed.positionals.length > 1) throw usageError('fx self default takes one version.');
      if (!isExactVersion(target)) throw new LauncherError('FX_E_BAD_VERSION', `Invalid version: ${target}.`, 2);
      if (!isSupportedExactVersion(target)) throw unsupportedVersionError(target);
      if (!isInstalled(home, target)) {
        throw new LauncherError(
          'FX_E_NOT_INSTALLED',
          `Version ${target} is not installed. Run: fx self install ${target}`,
        );
      }
      updateDefault(home, target);
      reporter.log.ok(`Default version set to ${target}.`, { meta: { default: target } });
      return 0;
    }

    if (command === 'update') {
      const parsed = parseFlags(rest.slice(1), ['--default', '--dev'], ['--channel']);
      if (parsed.positionals.length > 0) throw usageError('fx self update takes no arguments.');
      const channel = parsed.values.get('--channel');
      const selector = channel !== undefined ? assertChannel(channel) : parsed.flags.has('--dev') ? 'dev' : 'latest';
      const base = releaseUrlFor(home, env);
      const { manifest, url } = await loadManifest(base, { env });
      const release = resolveRelease(manifest, selector);
      const result = await installRelease(home, release, url.href, {
        env,
        spinner: reporter.spinner(),
      });
      if (parsed.flags.has('--default')) updateDefault(home, result.version);
      const meta = {
        version: result.version,
        updated: result.installed,
        default: readConfig(home).default === result.version,
        channel: release.channel ?? null,
      };
      if (result.installed) {
        reporter.log.ok(`Updated Fx to ${result.version}.`, { meta });
      } else {
        reporter.log.ok(`Fx ${result.version} is already installed.`, { meta });
      }
      if (parsed.flags.has('--default')) {
        reporter.log.info(`Default version set to ${result.version}.`, { meta: { default: result.version } });
      }
      return 0;
    }

    if (command === 'launcher') {
      const sub = rest[1];
      if (sub === 'update') {
        parseFlags(rest.slice(2), []);
        const base = releaseUrlFor(home, env);
        const { manifest, url } = await loadManifest(base, { env });
        const release = resolveRelease(manifest, 'latest');
        await installRelease(home, release, url.href, { env, spinner: reporter.spinner() });
        const candidate = installedBinary(home, release.version);
        if (path.resolve(candidate) === path.resolve(paths.binPath)) {
          reporter.log.ok(`Launcher is already Fx ${release.version}.`, {
            meta: { version: release.version, changed: false },
          });
          return 0;
        }
        if (!smokeTest(candidate, env)) {
          throw new LauncherError('FX_E_LAUNCHER', `Launcher check failed for Fx ${release.version}.`);
        }
        replaceBinLauncher(home, candidate);
        reporter.log.ok(`Launcher updated to Fx ${release.version}.`, {
          meta: { version: release.version, changed: true },
        });
        return 0;
      }
      if (sub === 'use') {
        const parsed = parseFlags(rest.slice(2), []);
        const target = parsed.positionals[0];
        if (target === undefined) throw usageError('fx self launcher use needs an installed version.');
        if (parsed.positionals.length > 1) throw usageError('fx self launcher use takes one version.');
        if (!isExactVersion(target)) throw new LauncherError('FX_E_BAD_VERSION', `Invalid version: ${target}.`, 2);
        if (!isSupportedExactVersion(target)) throw unsupportedVersionError(target);
        if (!isInstalled(home, target)) {
          throw new LauncherError(
            'FX_E_NOT_INSTALLED',
            `Version ${target} is not installed. Run: fx self install ${target}`,
          );
        }
        const candidate = installedBinary(home, target);
        if (!smokeTest(candidate, env)) {
          throw new LauncherError('FX_E_LAUNCHER', `Launcher check failed for Fx ${target}.`);
        }
        replaceBinLauncher(home, candidate);
        reporter.log.ok(`Launcher set to Fx ${target}.`, { meta: { version: target, changed: true } });
        return 0;
      }
      if (sub === 'rollback') {
        parseFlags(rest.slice(2), []);
        rollbackBinLauncher(home);
        reporter.log.ok('Launcher rolled back.', { meta: { rolledBack: true } });
        return 0;
      }
      throw usageError(`Unknown self launcher command "${sub ?? ''}".`);
    }

    if (command === 'repair') {
      parseFlags(rest.slice(1), []);
      if (!existsSync(selfPath)) throw new LauncherError('FX_E_LAUNCHER', `Running binary was not found: ${selfPath}`);
      let same = false;
      try {
        same = existsSync(paths.binPath) && realpathSync(paths.binPath) === realpathSync(selfPath);
      } catch {
        same = path.resolve(paths.binPath) === path.resolve(selfPath);
      }
      if (!same) replaceBinLauncher(home, selfPath);
      reporter.log.ok(same ? 'Launcher is already in place.' : 'Launcher repaired.', {
        meta: { repaired: true, changed: !same },
      });
      return 0;
    }

    if (command === 'config') {
      const sub = rest[1];
      if (sub === 'set' && rest[2] === 'release-url') {
        const parsed = parseFlags(rest.slice(3), []);
        const url = parsed.positionals[0];
        if (url === undefined) throw usageError('fx self config set release-url needs a URL.');
        if (parsed.positionals.length > 1) throw usageError('fx self config set release-url takes one URL.');
        let valid = false;
        try {
          const parsedUrl = new URL(url);
          valid = parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'file:';
        } catch {
          valid = false;
        }
        if (!valid) throw new LauncherError('FX_E_BAD_VERSION', `Invalid release URL: ${url}.`, 2);
        const config = readConfig(home);
        const releaseUrl = trimTrailingSlashes(url);
        writeConfig(home, { ...config, releaseUrl });
        reporter.log.ok(`Release URL set to ${releaseUrl}.`, {
          meta: { releaseUrl },
        });
        return 0;
      }
      if (sub === 'get') {
        parseFlags(rest.slice(2), []);
        const config = readConfig(home);
        const effective = releaseUrlFor(home, env);
        reporter.log.info(`Default version: ${config.default ?? '(none)'}\nRelease URL: ${effective}`, {
          meta: {
            default: config.default ?? null,
            releaseUrl: effective,
            configuredReleaseUrl: config.releaseUrl ?? null,
          },
        });
        return 0;
      }
      throw usageError(`Unknown self config command "${sub ?? ''}".`);
    }

    throw usageError(`Unknown self command "${command}".`);
  } catch (error) {
    if (error instanceof LauncherError) {
      reporter.diagnostic({ severity: 'error', code: error.code, message: error.message });
      return error.exitCode;
    }
    const message = error instanceof Error ? error.message : String(error);
    reporter.diagnostic({ severity: 'error', code: 'FX_E_INTERNAL', message });
    return 1;
  }
}
