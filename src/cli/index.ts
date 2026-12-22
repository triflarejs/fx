import { createCli } from '@triflarejs/libconsole';
import type { Command } from '@triflarejs/libconsole';
import type { RawWriter } from './commands/completion.ts';

import { FX_VERSION, PRODUCT } from '../generated/product.ts';
import type { ExitCode } from '../launcher/errors.ts';
import { buildCommand } from './commands/build.ts';
import { catalogCommand } from './commands/catalog.ts';
import { checkCommand } from './commands/check.ts';
import { completeCommand, completionCommand } from './commands/completion.ts';
import { decompileCommand } from './commands/decompile.ts';
import { devCommand } from './commands/dev.ts';
import { featureCommand } from './commands/feature.ts';
import { fmtCommand } from './commands/fmt.ts';
import { initCommand } from './commands/init.ts';
import { lintCommand } from './commands/lint.ts';
import { migrateCommand } from './commands/migrate.ts';
import { openCommand } from './commands/open.ts';
import { packageCommand } from './commands/package.ts';
import { runCommand } from './commands/run.ts';
import { selfCommand } from './commands/self.ts';
import { spriteCommand } from './commands/sprite.ts';
import { testCommand } from './commands/test.ts';
import { vendorCommand } from './commands/vendor.ts';

export interface RunCliOptions {
  stdout?: NodeJS.WritableStream;
  stderr?: NodeJS.WritableStream;
  cwd?: string;
  exit?: (code: ExitCode) => void;
}

function buildCommands(binary: string, output: RawWriter = (text) => process.stdout.write(text)): Command[] {
  let commands: readonly Command[] = [];
  const complete = completeCommand(() => commands, output);
  commands = [
    initCommand,
    devCommand,
    buildCommand,
    checkCommand,
    lintCommand,
    fmtCommand,
    testCommand,
    runCommand,
    openCommand,
    packageCommand,
    decompileCommand,
    catalogCommand,
    vendorCommand,
    spriteCommand,
    featureCommand,
    migrateCommand,
    completionCommand(binary, output),
    selfCommand,
    complete,
  ];
  return [...commands];
}

export async function runCli(
  argv: readonly string[] = process.argv.slice(2),
  options: RunCliOptions = {},
): Promise<ExitCode> {
  const rawArgv = [...argv];
  if (rawArgv[0] === 'self') {
    const { forwardSelf } = await import('./self.ts');
    const code = await forwardSelf(rawArgv.slice(1));
    options.exit?.(code);
    return code;
  }
  const binary = PRODUCT.command ?? 'fx';
  const colors = {
    ...(PRODUCT.theme.accent === undefined ? {} : { primary: PRODUCT.theme.accent }),
    ...(PRODUCT.theme.accentSecondary === undefined ? {} : { secondary: PRODUCT.theme.accentSecondary }),
  };
  const cli = createCli({
    name: binary,
    version: FX_VERSION,
    description: PRODUCT.tagline ?? '',
    packageName: PRODUCT.name,
    branding: {
      name: PRODUCT.name,
      binary,
      version: FX_VERSION,
      ...(PRODUCT.tagline === undefined ? {} : { tagline: PRODUCT.tagline }),
      ...(Object.keys(colors).length === 0 ? {} : { colors }),
    },
    commands: buildCommands(binary, (text) => {
      if (options.stdout === undefined) process.stdout.write(text);
      else options.stdout.write(text);
    }),
    ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
    stdout: options.stdout ?? process.stdout,
    stderr: options.stderr ?? process.stderr,
  });
  const code = await cli.run(rawArgv);
  options.exit?.(code);
  return code;
}

export { buildCommands };
