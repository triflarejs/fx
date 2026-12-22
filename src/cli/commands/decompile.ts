import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { CliError, defineCommand } from '@triflarejs/libconsole';

import { outFlag } from '../flags.ts';
import { loadFxCore } from '../project.ts';
import { productDefaults } from '../product.ts';

export const decompileCommand = defineCommand({
  name: 'decompile',
  description: 'Decompile a .pmp or .sb3 archive',
  args: {
    input: { type: 'string', description: 'Archive file (.pmp or .sb3)', required: true },
  },
  flags: {
    out: outFlag,
  },
  examples: ['fx decompile build/game.pmp', 'fx decompile game.sb3 -o src/game.tfx'],
  async run(ctx) {
    const input = path.resolve(ctx.cwd, ctx.args.input);
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(readFileSync(input));
    } catch (error) {
      throw CliError.runtime(`Could not read ${ctx.args.input}: ${(error as Error).message}`, { code: 'E_INPUT' });
    }
    let source: string;
    try {
      const { decompileProjectFiles } = await loadFxCore();
      source = await decompileProjectFiles(bytes);
    } catch (error) {
      throw CliError.runtime(`Could not decompile ${ctx.args.input}: ${(error as Error).message}`, {
        code: 'E_DECOMPILE',
      });
    }
    const output =
      ctx.flags.out !== undefined
        ? path.resolve(ctx.cwd, ctx.flags.out)
        : input.replace(/\.(pmp|sb3)$/iu, productDefaults().sourceExtension);
    mkdirSync(path.dirname(output), { recursive: true });
    writeFileSync(output, source);
    const display = path.relative(ctx.cwd, output).replace(/\\/gu, '/');
    ctx.log.ok(`Done! Wrote ${display || '.'}.`, {
      meta: { input: ctx.args.input, output, bytes: source.length },
    });
    return 0;
  },
});
