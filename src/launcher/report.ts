import { createReporter } from '@triflarejs/libconsole';
import type { Reporter } from '@triflarejs/libconsole';
import { scanGlobals } from '@triflarejs/libconsole/cli';

import { FX_VERSION, PRODUCT } from '../generated/product.ts';

export type LineWriter = (line: string) => void;

export interface LauncherReporterOptions {
  argv?: readonly string[];
  stdout?: LineWriter;
  stderr?: LineWriter;
}

interface WritableLineStream {
  readonly isTTY: boolean;
  readonly columns: number;
  write(chunk: string, callback?: (error?: Error | null) => void): boolean;
}

function lineStream(write: LineWriter, columns: number): WritableLineStream {
  let pending = '';
  return {
    isTTY: false,
    columns,
    write(chunk: string, callback?: (error?: Error | null) => void): boolean {
      pending += String(chunk);
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) write(line);
      callback?.();
      return true;
    },
  };
}

export function createLauncherReporter(options: LauncherReporterOptions = {}): Reporter {
  const argv = options.argv ?? [];
  const globals = scanGlobals(argv);
  const columns = process.stdout.columns ?? 80;
  const colors = {
    ...(PRODUCT.theme.accent === undefined ? {} : { primary: PRODUCT.theme.accent }),
    ...(PRODUCT.theme.accentSecondary === undefined ? {} : { secondary: PRODUCT.theme.accentSecondary }),
  };
  return createReporter({
    ...(globals.mode === undefined ? {} : { mode: globals.mode }),
    ...(globals.color === undefined ? {} : { color: globals.color }),
    ...(globals.verbose ? { debug: true } : {}),
    branding: {
      name: PRODUCT.name,
      binary: PRODUCT.command ?? 'fx',
      version: FX_VERSION,
      ...(PRODUCT.tagline === undefined ? {} : { tagline: PRODUCT.tagline }),
      ...(Object.keys(colors).length === 0 ? {} : { colors }),
    },
    stdout: options.stdout === undefined ? process.stdout : lineStream(options.stdout, columns),
    stderr: options.stderr === undefined ? process.stderr : lineStream(options.stderr, columns),
  });
}
