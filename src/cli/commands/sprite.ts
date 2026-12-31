import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { CliError, defineCommand } from '@triflarejs/libconsole';

import { compileFlags, configFlag, outFlag } from '../flags.ts';
import { logLayoutWidth } from '../layout.ts';
import { commitProject, loadFxCore, loadProject, projectCompileOptions } from '../project.ts';
import { productDefaults, slugify } from '../product.ts';
import type { LoadedProject } from '../project.ts';
import { reportError, usageError } from './helpers.ts';

interface SpriteEntry {
  name: string;
  file: string;
}

function findSprites(project: LoadedProject): SpriteEntry[] {
  const extension = productDefaults().sourceExtension.toLowerCase();
  const found: SpriteEntry[] = [];
  for (const file of project.files) {
    if (file.path.startsWith('assets/')) continue;
    if (!file.path.toLowerCase().endsWith(extension)) continue;
    const text = new TextDecoder().decode(file.bytes);
    const regex = /\bsprite\s+"([^"]+)"/gu;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      found.push({ name: match[1] as string, file: file.path });
    }
  }
  return found;
}

export const spriteCommand = defineCommand({
  name: 'sprite',
  description: 'Manage sprites in your project',
  args: {
    action: { type: 'string', description: 'add, build, list, or remove', required: false, default: 'list' },
    value: { type: 'string', description: 'Sprite name or archive path', required: false },
  },
  flags: {
    config: configFlag(),
    name: { type: 'string', description: 'Override the sprite name' },
    out: outFlag,
    force: { type: 'boolean', description: 'Overwrite an existing file' },
    ...compileFlags,
  },
  examples: ['fx sprite list', 'fx sprite add robot.sprite3', 'fx sprite build Cat -o cat.pms', 'fx sprite remove Cat'],
  async run(ctx) {
    const action = String(ctx.args.action ?? 'list').toLowerCase();
    const { buildProject, decompileProjectFiles, parse } = await loadFxCore();
    const project = await loadProject(ctx.cwd, undefined, ctx.flags.config);

    if (action === 'list') {
      const sprites = findSprites(project);
      if (sprites.length === 0) {
        ctx.log.info('No sprites declared.', { meta: { sprites } });
        return 0;
      }
      const table = ctx.table({
        width: logLayoutWidth(),
        columns: [
          { key: 'name', header: 'Name' },
          { key: 'file', header: 'File' },
        ],
        rows: sprites.map((entry) => ({ name: entry.name, file: entry.file })),
      });
      ctx.log.info(table, { meta: { sprites } });
      return 0;
    }

    if (action === 'add') {
      const input = ctx.args.value;
      if (input === undefined) usageError('fx sprite add needs a sprite archive path.', { code: 'E_SPRITE_INPUT' });
      const archivePath = path.resolve(ctx.cwd, input);
      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(readFileSync(archivePath));
      } catch (error) {
        throw CliError.runtime(`Could not read ${input}: ${(error as Error).message}`, { code: 'E_SPRITE_INPUT' });
      }
      let source: string;
      try {
        source = await decompileProjectFiles(bytes);
      } catch (error) {
        throw CliError.runtime(`Could not read sprite archive ${input}: ${(error as Error).message}`, {
          code: 'E_SPRITE_INPUT',
        });
      }
      const { default: JSZip } = await import('jszip');
      const zip = await JSZip.loadAsync(bytes);
      const projectJsonText = await zip.file('project.json')?.async('string');
      let spriteName = ctx.flags.name;
      if (spriteName === undefined && projectJsonText !== undefined) {
        try {
          const parsed = JSON.parse(projectJsonText);
          const targets = Array.isArray(parsed.targets) ? parsed.targets : [];
          const sprite = targets.find((target: any) => !target.isStage);
          if (typeof sprite?.name === 'string') spriteName = sprite.name;
        } catch {
          // Fall back to the file name.
        }
      }
      spriteName = spriteName ?? path.basename(input, path.extname(input));
      const sourceDir = productDefaults().sourceDirectory;
      const extension = productDefaults().sourceExtension;
      const target = `${sourceDir}/${slugify(spriteName)}${extension}`;
      if (project.fs.exists(`/${target}`) && !ctx.flags.force) {
        throw CliError.runtime(`${target} already exists; pass --force to overwrite.`, { code: 'E_SPRITE_EXISTS' });
      }
      const assets: string[] = [];
      for (const [name, entry] of Object.entries(zip.files)) {
        if (entry.dir || name === 'project.json' || name.endsWith('/')) continue;
        const relative = name.replace(/^\/+/u, '');
        const assetPath = `assets/${relative}`;
        const data = await entry.async('uint8array');
        project.fs.writeBytes(`/${assetPath}`, data);
        assets.push(assetPath);
      }
      project.fs.mkdir(`/${sourceDir}`);
      project.fs.writeText(`/${target}`, source);
      commitProject(project);
      ctx.log.ok(`Added sprite ${spriteName} -> ${target}.`, { meta: { name: spriteName, file: target, assets } });
      return 0;
    }

    if (action === 'build') {
      const name = ctx.args.value;
      if (name === undefined) usageError('fx sprite build needs a sprite name.', { code: 'E_SPRITE_NAME' });
      let result;
      try {
        result = await buildProject(project.files, await projectCompileOptions(project, ctx.flags));
      } catch (error) {
        reportError(ctx, 'E_SPRITE_BUILD', error);
        return 1;
      }
      const stage = result.project.targets.find((target) => target.isStage);
      const sprite = result.project.targets.find((target) => !target.isStage && target.name === name);
      if (!sprite) {
        const available = result.project.targets.filter((target) => !target.isStage).map((target) => target.name);
        throw CliError.runtime(
          `No sprite named ${JSON.stringify(name)}. ${available.length ? `Available: ${available.join(', ')}` : 'The project has no sprites.'}`,
          { code: 'E_SPRITE_NOT_FOUND' },
        );
      }
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const single = { ...result.project, targets: stage ? [stage, sprite] : [sprite], monitors: [] };
      zip.file('project.json', JSON.stringify(single));
      for (const [assetName, data] of result.assets) zip.file(assetName, data);
      const output =
        ctx.flags.out !== undefined
          ? path.resolve(ctx.cwd, ctx.flags.out)
          : path.join(ctx.cwd, productDefaults().outputDirectory, `${slugify(name)}.pms`);
      mkdirSync(path.dirname(output), { recursive: true });
      writeFileSync(output, await zip.generateAsync({ type: 'nodebuffer' }));
      const display = path.relative(ctx.cwd, output).replace(/\\/gu, '/');
      ctx.log.ok(`Built sprite ${name} -> ${display}.`, { meta: { name, output } });
      return 0;
    }

    if (action === 'remove') {
      const name = ctx.args.value;
      if (name === undefined) usageError('fx sprite remove needs a sprite name.', { code: 'E_SPRITE_NAME' });
      const matches = findSprites(project).filter((entry) => entry.name === name);
      if (matches.length === 0) {
        throw CliError.runtime(`No sprite named ${JSON.stringify(name)}.`, { code: 'E_SPRITE_NOT_FOUND' });
      }
      const files = [...new Set(matches.map((entry) => entry.file))];
      for (const file of files) {
        const source = project.fs.readText(`/${file}`);
        let ast: any;
        try {
          ast = parse(source, file);
        } catch (error) {
          throw CliError.runtime(`${file} could not be parsed: ${(error as Error).message}`, {
            code: 'E_SPRITE_SHARED_FILE',
          });
        }
        const sprites = ast.sprites ?? [];
        const onlyThis =
          sprites.length > 0 &&
          sprites.every((sprite: any) => sprite.name === name) &&
          (ast.topItems?.length ?? 0) === 0 &&
          !ast.stage;
        if (!onlyThis) {
          throw CliError.runtime(`${file} also declares other code; remove the sprite block by hand.`, {
            code: 'E_SPRITE_SHARED_FILE',
          });
        }
      }
      for (const file of files) project.fs.remove(`/${file}`);
      commitProject(project);
      ctx.log.ok(`Removed sprite ${name} (${files.join(', ')}).`, { meta: { name, files } });
      return 0;
    }

    usageError(`Unknown sprite action "${action}". Use add, build, list, or remove.`, { code: 'E_SPRITE_ACTION' });
  },
});
