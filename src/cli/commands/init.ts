import { existsSync, lstatSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { defineCommand } from '@triflarejs/libconsole';
import { FX_VERSION } from '../../generated/product.ts';
import { productDefaults } from '../product.ts';
import { logLayoutWidth } from '../layout.ts';
import { usageError } from './helpers.ts';

const CAT_ASSET = `<svg xmlns="http://www.w3.org/2000/svg" width="95" height="101" viewBox="0 0 95 101">
  <ellipse cx="47" cy="60" rx="35" ry="35" fill="#ffab19" stroke="#cf8b17" stroke-width="4"/>
  <circle cx="35" cy="50" r="6" fill="#000"/>
  <circle cx="60" cy="50" r="6" fill="#000"/>
</svg>
`;

const CAT_SOURCE = `sprite "Cat" {
    costumes: {
        cat: "../assets/cat.svg"
    };

    let score = 0;

    when greenFlag {
        motion.goToXY(0, 0);
        control.forever {
            motion.turnRight(1);
        }
    }

    when keyPressed("space") {
        score += 1;
        looks.sayForSecs(operators.join("Score: ", score), 1);
    }
}
`;

const EMPTY_SOURCE = `// Your project starts here.
when greenFlag {
    looks.say("Hello, world!");
}
`;

const BLANK_SOURCE = `// Your project starts here.
`;

function configText(name: string, width: number, height: number): string {
  return [
    'project:',
    `  name: ${JSON.stringify(name)}`,
    '  fps: 60',
    `  width: ${width}`,
    `  height: ${height}`,
    '  turbo: false',
    '  interpolation: true',
    'fx:',
    `  version: ${JSON.stringify(FX_VERSION)}`,
    '  features:',
    '    partialSprites: false',
    '',
  ].join('\n');
}

function isSymlink(target: string): boolean {
  try {
    return lstatSync(target).isSymbolicLink();
  } catch {
    return false;
  }
}

function parentDirs(dir: string, rel: string): string[] {
  const out: string[] = [];
  let parent = path.dirname(path.join(dir, rel));
  while (parent !== dir) {
    out.push(parent);
    parent = path.dirname(parent);
  }
  return out;
}

export const initCommand = defineCommand({
  name: 'init',
  aliases: ['i'],
  description: 'Create a new Fx project',
  args: {
    directory: { type: 'string', description: 'Directory for the new project', required: false },
  },
  flags: {
    name: { type: 'string', description: 'Project name' },
    template: {
      type: 'string',
      choices: ['cat', 'empty', 'blank'],
      default: 'cat',
      description: 'Starter template',
    },
    size: { type: 'string', default: '480x360', description: 'Stage size' },
    force: { type: 'boolean', alias: 'f', description: 'Overwrite existing files' },
  },
  examples: ['fx init', 'fx init examples/demo', 'fx init --template blank'],
  run(ctx) {
    const dir = path.resolve(ctx.cwd, ctx.args.directory ?? '.');
    const defaults = productDefaults();
    const name = ctx.flags.name?.trim() || path.basename(dir) || 'my-project';
    const template = ctx.flags.template;
    const match = /^(\d+)x(\d+)$/iu.exec(ctx.flags.size.trim());
    if (!match) usageError('--size must look like 480x360.');
    const width = Number(match[1]);
    const height = Number(match[2]);

    let existing = dir;
    while (!existsSync(existing)) {
      const parent = path.dirname(existing);
      if (parent === existing) break;
      existing = parent;
    }
    if (!statSync(existing).isDirectory()) {
      ctx.diagnostic({
        severity: 'error',
        code: 'E_INIT_TARGET',
        message: `We can't set up your project in ${path.relative(ctx.cwd, existing) || existing} because it's not a directory.`,
      });
      return 1;
    }

    const files: Record<string, () => string> = {
      [defaults.configFilename]: () => configText(name, width, height),
      [`${defaults.sourceDirectory}/main${defaults.sourceExtension}`]: () =>
        template === 'cat' ? CAT_SOURCE : template === 'empty' ? EMPTY_SOURCE : BLANK_SOURCE,
    };
    if (template === 'cat') files['assets/cat.svg'] = () => CAT_ASSET;

    const conflicts: string[] = [];
    const nonRegular: string[] = [];
    for (const rel of Object.keys(files)) {
      const destination = path.join(dir, rel);
      if (!existsSync(destination)) continue;
      let stats;
      try {
        stats = lstatSync(destination);
      } catch {
        nonRegular.push(rel);
        continue;
      }
      if (!stats.isFile()) nonRegular.push(rel);
      else if (!ctx.flags.force) conflicts.push(rel);
    }
    const blockedParents = new Set<string>();
    for (const rel of Object.keys(files)) {
      for (const parent of parentDirs(dir, rel)) {
        if (existsSync(parent) && !statSync(parent).isDirectory()) blockedParents.add(parent);
      }
    }
    if (conflicts.length > 0 || nonRegular.length > 0 || blockedParents.size > 0) {
      for (const rel of nonRegular) {
        ctx.diagnostic({
          severity: 'error',
          code: 'E_INIT_CONFLICT',
          message: `We can't use ${path.relative(ctx.cwd, path.resolve(dir, rel))} because it's not a regular file.`,
        });
      }
      for (const rel of conflicts) {
        ctx.diagnostic({
          severity: 'error',
          code: 'E_INIT_CONFLICT',
          message: `We found an existing file at ${path.relative(ctx.cwd, path.resolve(dir, rel))}.`,
        });
      }
      for (const parent of blockedParents) {
        ctx.diagnostic({
          severity: 'error',
          code: 'E_INIT_PARENT',
          message: `We can't use ${path.relative(ctx.cwd, parent)} because it's not a directory.`,
        });
      }
      if (conflicts.length > 0) {
        ctx.log.info("If you'd like to replace them, run this again with --force.");
      }
      return 1;
    }

    if (isSymlink(dir)) {
      ctx.diagnostic({
        severity: 'error',
        code: 'E_INIT_SYMLINK',
        message: `We couldn't use ${path.relative(ctx.cwd, dir)} because it's a symbolic link.`,
      });
      return 1;
    }
    for (const rel of Object.keys(files)) {
      let component = dir;
      for (const part of rel.split('/')) {
        component = path.join(component, part);
        if (isSymlink(component)) {
          ctx.diagnostic({
            severity: 'error',
            code: 'E_INIT_SYMLINK',
            message: `We couldn't use ${path.relative(ctx.cwd, component)} because it's a symbolic link.`,
          });
          return 1;
        }
      }
    }

    ctx.log.step('Creating your Fx project');
    mkdirSync(dir, { recursive: true });
    const created: string[] = [];
    for (const [rel, render] of Object.entries(files)) {
      const destination = path.resolve(dir, rel);
      mkdirSync(path.dirname(destination), { recursive: true });
      writeFileSync(destination, render(), 'utf8');
      created.push(path.relative(ctx.cwd, destination).replace(/\\/gu, '/'));
    }
    ctx.log.info(
      ctx.table({
        width: logLayoutWidth(),
        columns: [{ key: 'file', header: 'Created' }],
        rows: created.map((file) => ({ file })),
      }),
    );
    const display = path.relative(ctx.cwd, dir).replace(/\\/gu, '/') || '.';
    ctx.log.ok(`All set! Your new Fx project is ready in ${display}.`, {
      meta: { directory: dir, name, template, files: Object.keys(files) },
    });
    return 0;
  },
});
