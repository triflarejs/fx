import path from 'node:path';

import { CliError } from '@triflarejs/libconsole';
import type { CommandContext } from '@triflarejs/libconsole';
import type { ProjectDiagnostic } from '@triflarejs/fx-core';

import type { LoadedProject } from '../project.ts';
import { productDefaults } from '../product.ts';

export function reportDiagnostics(ctx: CommandContext<any, any>, diagnostics: readonly ProjectDiagnostic[]): void {
  for (const diagnostic of diagnostics) {
    const input: any = {
      severity: diagnostic.severity === 'error' ? 'error' : 'warning',
      code: diagnostic.code,
      message: diagnostic.message,
    };
    if (diagnostic.file && diagnostic.line && diagnostic.column) {
      input.location = { file: diagnostic.file, line: diagnostic.line, column: diagnostic.column };
    } else if (diagnostic.file) {
      input.location = { file: diagnostic.file, line: diagnostic.line ?? 1, column: diagnostic.column ?? 1 };
    }
    ctx.diagnostic(input);
  }
}

export function reportError(ctx: CommandContext<any, any>, code: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  ctx.diagnostic({ severity: 'error', code, message });
}

export function usageError(message: string, options: { code?: string; hint?: string } = {}): never {
  throw CliError.usage(message, options);
}

export function sourceFiles(project: LoadedProject): string[] {
  const extension = productDefaults().sourceExtension.toLowerCase();
  return project.files
    .map((file) => file.path)
    .filter((file) => file.toLowerCase().endsWith(extension))
    .sort();
}

export function displayPath(root: string, file: string): string {
  const relative = path.relative(root, file).replace(/\\/gu, '/');
  return relative === '' ? '.' : relative;
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}
