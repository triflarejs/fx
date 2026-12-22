import { defineCommand } from '@triflarejs/libconsole';
import type { Command } from '@triflarejs/libconsole';

import { bashCompletion } from '../completion/bash.ts';
import { fishCompletion } from '../completion/fish.ts';
import { completionCandidates, isShell, SHELLS } from '../completion/index.ts';
import { zshCompletion } from '../completion/zsh.ts';

export type RawWriter = (text: string) => void;

function writeRaw(output: RawWriter, text: string): void {
  output(text.endsWith('\n') ? text : `${text}\n`);
}

export function completionCommand(binary: string, output: RawWriter = (text) => process.stdout.write(text)): Command {
  return defineCommand({
    name: 'completion',
    description: 'Print a shell completion script',
    args: {
      shell: { type: 'string', description: 'Shell to generate completion for' },
    },
    examples: [
      'fx completion bash >> ~/.bashrc',
      'fx completion zsh > ~/.zfunc/_fx',
      'fx completion fish > ~/.config/fish/completions/fx.fish',
    ],
    run(ctx) {
      const shell = ctx.args.shell;
      if (!isShell(shell)) {
        ctx.diagnostic({
          severity: 'error',
          code: 'E_COMPLETION_SHELL',
          message: `completion requires one of: ${SHELLS.join(', ')}`,
        });
        return 2;
      }
      const script =
        shell === 'bash' ? bashCompletion(binary) : shell === 'zsh' ? zshCompletion(binary) : fishCompletion(binary);
      if (ctx.mode === 'json') {
        ctx.log.info('completion', { meta: { shell, script } });
      } else if (ctx.mode !== 'quiet') {
        writeRaw(output, script.trimEnd());
      }
      return 0;
    },
  });
}

export function completeCommand(
  getCommands: () => readonly Command[],
  output: RawWriter = (text) => process.stdout.write(text),
): Command {
  return defineCommand({
    name: '__complete',
    hidden: true,
    description: 'Internal shell completion protocol',
    args: {
      words: { type: 'string', variadic: true, description: 'Words typed on the command line' },
    },
    run(ctx) {
      const list = ctx.args.words ?? [];
      // The generated shell scripts pass their own name first as a marker.
      const input = isShell(list[0]) ? list.slice(1) : list;
      const candidates = completionCandidates(getCommands(), input);
      if (ctx.mode === 'json') {
        ctx.log.info('complete', { meta: { candidates } });
      } else if (candidates.length > 0 && ctx.mode !== 'quiet') {
        writeRaw(output, candidates.join('\n'));
      }
      return 0;
    },
  });
}
