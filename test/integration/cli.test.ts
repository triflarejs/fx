import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Writable } from 'node:stream';

import { optionalFeatureSource } from '@triflarejs/fx-core';
import { load } from 'js-yaml';
import { expect, test } from 'rstack/test';

import { runCli } from '../../src/cli/index.ts';
import { FX_VERSION } from '../../src/generated/product.ts';

class CaptureStream extends Writable {
  columns = 100;
  isTTY = false;
  private chunks: string[] = [];
  override _write(chunk: any, _encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    this.chunks.push(String(chunk));
    callback();
  }
  text(): string {
    return this.chunks.join('');
  }
}

async function run(cwd: string, argv: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  const stdout = new CaptureStream();
  const stderr = new CaptureStream();
  const code = await runCli(argv, { cwd, stdout, stderr });
  return { code, stdout: stdout.text(), stderr: stderr.text() };
}

function events(text: string): any[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as Record<string, any>);
}

test('help lists every command and uses LibConsole layout', async () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-cli-'));
  try {
    const result = await run(base, ['--help']);
    expect(result.code).toBe(0);
    for (const command of ['init', 'dev', 'build', 'check', 'test', 'run', 'self', 'completion']) {
      expect(result.stdout).toContain(command);
    }
    expect(result.stdout).toContain(`Triflare Fx ${FX_VERSION}`);
    expect(result.stdout).toContain('--json');
    expect(result.stdout).toContain('-v, --version');
    expect(result.stdout).not.toContain(`Triflare Fx v${FX_VERSION}`);
    expect(result.stdout).not.toContain('Core Commands:');

    const buildHelp = await run(base, ['build', '--help']);
    expect(buildHelp.code).toBe(0);
    expect(buildHelp.stdout).toContain('-c, --config');
    expect(buildHelp.stdout).toContain('-o, --out');

    for (const flag of ['--version', '-v']) {
      const version = await run(base, [flag]);
      expect(version.code).toBe(0);
      expect(version.stdout.trim()).toBe(FX_VERSION);
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('completion prints scripts and completes commands, flags, and actions', async () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-cli-'));
  try {
    const script = await run(base, ['completion', 'bash']);
    expect(script.code).toBe(0);
    expect(script.stdout).toMatch(/__complete bash/);

    const candidates = await run(base, ['__complete', 'bash', '--', 'b']);
    expect(candidates.code).toBe(0);
    expect(candidates.stdout).toMatch(/^build$/m);

    const flags = await run(base, ['__complete', 'bash', '--', 'build', '--']);
    expect(flags.code).toBe(0);
    expect(flags.stdout).toMatch(/^--out$/m);
    expect(flags.stdout).toMatch(/^--config$/m);
    expect(flags.stdout).toMatch(/^--json$/m);

    const shells = await run(base, ['__complete', 'bash', '--', 'completion', '']);
    expect(shells.code).toBe(0);
    expect(shells.stdout).toMatch(/^bash$/m);

    const vendor = await run(base, ['__complete', 'bash', '--', 'vendor', '']);
    expect(vendor.code).toBe(0);
    expect(vendor.stdout).toMatch(/^verify$/m);
    expect(vendor.stdout).toMatch(/^outdated$/m);

    const bad = await run(base, ['completion', 'sh']);
    expect(bad.code).toBe(2);
    expect(bad.stderr).toContain('E_COMPLETION_SHELL');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('init, fmt, check, build, catalog, package, and decompile work on a new project', async () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-cli-'));
  try {
    let result = await run(base, ['init', 'app', '--template', 'empty', '--name', 'Demo']);
    expect(result.code).toBe(0);
    const project = path.join(base, 'app');
    expect(existsSync(path.join(project, 'fx.yaml'))).toBe(true);
    expect(existsSync(path.join(project, 'src', 'main.tfx'))).toBe(true);

    result = await run(project, ['fmt']);
    expect(result.code).toBe(0);
    result = await run(project, ['fmt', '--check']);
    expect(result.code).toBe(0);

    result = await run(project, ['check']);
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/1 file checked/u);
    expect(result.stdout).toContain('everything looks good');
    expect(result.stdout).not.toContain('Triflare Fx v');

    const pmp = path.join(project, 'build', 'demo.pmp');
    result = await run(project, ['build', '--json']);
    expect(result.code).toBe(0);
    const built = events(result.stdout).find((event) => event.type === 'summary');
    expect(built).toBeTruthy();
    expect(built.ok).toBe(true);
    expect(built.meta.output).toBe(pmp);
    expect(built.meta.durationMs).toEqual(expect.any(Number));
    expect(existsSync(pmp)).toBe(true);
    expect(readFileSync(pmp).subarray(0, 2).toString()).toBe('PK');

    result = await run(project, ['catalog', 'motion', '--json']);
    expect(result.code).toBe(0);
    const catalog = events(result.stdout).find((event) => event.type === 'log' && event.meta?.blocks);
    expect(catalog).toBeTruthy();
    expect(catalog.meta.count).toBeGreaterThan(0);
    expect(catalog.meta.blocks.length).toBe(catalog.meta.count);

    result = await run(project, ['package', '--target', 'zip', '-o', 'dist/demo.zip']);
    expect(result.code).toBe(0);
    expect(existsSync(path.join(project, 'dist', 'demo.zip'))).toBe(true);

    const decompiled = path.join(project, 'decompiled.tfx');
    result = await run(project, ['decompile', pmp, '-o', decompiled]);
    expect(result.code).toBe(0);
    expect(readFileSync(decompiled, 'utf8').length).toBeGreaterThan(0);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('feature list and vendor add, verify, list, remove, and migrate work', async () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-cli-'));
  try {
    await run(base, ['init', 'app', '--template', 'blank']);
    const project = path.join(base, 'app');

    let result = await run(project, ['feature', 'list', '--json']);
    expect(result.code).toBe(0);
    const features = events(result.stdout).find((event) => event.type === 'log' && event.meta?.features);
    expect(features).toBeTruthy();
    expect(features.meta.features.length).toBeGreaterThan(0);

    writeFileSync(path.join(project, 'ext.js'), '// vendor test\nexport const value = 1;\n');
    result = await run(project, ['vendor', 'add', './ext.js', '--name', 'ext', '--json']);
    expect(result.code).toBe(0);
    const added = events(result.stdout).find((event) => event.type === 'log' && event.meta?.sha256);
    expect(added).toBeTruthy();
    expect(added.meta.name).toBe('ext');
    expect(added.meta.sha256.length).toBe(64);

    result = await run(project, ['vendor', 'verify', '--json']);
    expect(result.code).toBe(0);
    const verified = events(result.stdout).find((event) => event.type === 'log' && event.meta?.ok === true);
    expect(verified).toBeTruthy();

    result = await run(project, ['vendor', 'list', '--json']);
    expect(result.code).toBe(0);
    const listed = events(result.stdout).find((event) => event.type === 'log' && event.meta?.entries);
    expect(listed.meta.entries.map((entry: any) => entry.name)).toContain('ext');

    result = await run(project, ['vendor', 'remove', 'ext']);
    expect(result.code).toBe(0);

    result = await run(project, ['migrate', '--dry-run', '--json']);
    expect(result.code).toBe(0);
    const migrated = events(result.stdout).find((event) => event.type === 'summary');
    expect(migrated.meta.dryRun).toBe(true);

    result = await run(project, ['missing-command', '--json']);
    expect(result.code).toBe(2);
    const failure = events(result.stderr).at(-1);
    expect(failure?.type).toBe('diagnostic');
    expect(failure?.code).toBe('E_UNKNOWN_COMMAND');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('test runs a project test in the runtime and emits a summary event', async () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-cli-'));
  try {
    await run(base, ['init', 'app', '--template', 'blank']);
    const project = path.join(base, 'app');
    mkdirSync(path.join(project, 'test'), { recursive: true });
    writeFileSync(
      path.join(project, 'test', 'score.test.tfx'),
      `test "adds numbers" {\n    start();\n    step(2);\n    expect 1 + 1 == 2;\n}\n`,
    );
    const result = await run(project, ['test', '--json']);
    expect(result.code).toBe(0);
    const summary = events(result.stdout).find((event) => event.type === 'summary');
    expect(summary).toBeTruthy();
    expect(summary.ok).toBe(true);
    expect(summary.meta.ok).toBe(true);
    expect(summary.meta.counts.passed).toBe(1);
    expect(summary.meta.counts.failed).toBe(0);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('migrate converts an Fx 2 project to the Fx 3 config and builds it', async () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-cli-'));
  const hardExtension = `
if (!Scratch.extensions.unsandboxed) throw new Error("need unsandboxed");
class Hard { getInfo() { return { id: "hard", name: "Hard", blocks: [] }; } }
Scratch.extensions.register(new Hard());
`;
  const oldExtension = `
class Old { getInfo() { return { id: "old", name: "Old", blocks: [{ opcode: "hello", blockType: "reporter", text: "hello" }] }; } hello() { return "ok"; } }
Scratch.extensions.register(new Old());
`;
  try {
    const project = path.join(base, 'app');
    mkdirSync(path.join(project, 'src'), { recursive: true });
    mkdirSync(path.join(project, 'extensions'), { recursive: true });
    writeFileSync(
      path.join(project, 'fx.yml'),
      `name: Legacy
fps: 60
width: 640
height: 360
turbo: true
interpolate: true
hqPen: true
vendorDir: deps/ext
project:
  extensions:
    - ./ext.js
    - pen
  unsandboxed:
    - signals
fx:
  version: ^2.3.1
  tests: true
  run:
    seed: 1
features:
  temporaryvariables: ./extensions/fx-tempvars.js
vendor:
  json: ./extensions/json.js
  old:
    url: ./vendor-old.js
    unsandboxed: true
`,
    );
    writeFileSync(path.join(project, 'product.yml'), 'name: Legacy Product\n');
    writeFileSync(path.join(project, 'src', 'main.tfx'), 'when greenFlag {\n    looks.say("hello");\n}\n');
    writeFileSync(path.join(project, 'ext.js'), hardExtension);
    writeFileSync(path.join(project, 'vendor-old.js'), oldExtension);
    writeFileSync(path.join(project, 'extensions', 'json.js'), optionalFeatureSource('json'));
    writeFileSync(path.join(project, 'extensions', 'fx-tempvars.js'), optionalFeatureSource('temporaryvariables'));

    let result = await run(project, ['migrate', '--dry-run', '--json']);
    expect(result.code).toBe(0);
    let summary = events(result.stdout).find((event) => event.type === 'summary');
    expect(summary.meta.dryRun).toBe(true);
    expect(summary.meta.renamed).toBe('fx.yaml');
    expect(summary.meta.migratedFeatures).toContain('temporaryvariables');
    expect(summary.meta.migratedExtensions).toEqual([
      expect.objectContaining({ name: 'hard', source: './ext.js', file: 'deps/ext/hard.js' }),
    ]);
    expect(existsSync(path.join(project, 'fx.yml'))).toBe(true);
    expect(existsSync(path.join(project, 'fx.yaml'))).toBe(false);
    expect(existsSync(path.join(project, 'product.yml'))).toBe(true);
    expect(existsSync(path.join(project, 'deps', 'ext', 'hard.js'))).toBe(false);

    result = await run(project, ['migrate', '--json']);
    expect(result.code).toBe(0);
    summary = events(result.stdout).find((event) => event.type === 'summary');
    expect(summary.meta.renamed).toBe('fx.yaml');
    expect(summary.meta.version).toEqual({ from: '^2.3.1', to: FX_VERSION });
    expect(summary.meta.jsonFeature).toBe(true);
    expect(summary.meta.security).toBe(true);

    expect(existsSync(path.join(project, 'fx.yml'))).toBe(false);
    expect(existsSync(path.join(project, 'product.yml'))).toBe(false);
    expect(existsSync(path.join(project, 'extensions', 'json.js'))).toBe(false);
    expect(existsSync(path.join(project, 'deps', 'ext', 'hard.js'))).toBe(true);
    expect(existsSync(path.join(project, 'deps', 'ext', 'fx-json.js'))).toBe(true);

    const config: any = load(readFileSync(path.join(project, 'fx.yaml'), 'utf8'));
    expect(config.project.name).toBe('Legacy');
    expect(config.project.fps).toBe(60);
    expect(config.project.width).toBe(640);
    expect(config.project.height).toBe(360);
    expect(config.project.turbo).toBe(true);
    expect(config.project.interpolation).toBe(true);
    expect(config.project.hq).toBe(true);
    expect(config.project.extensions).toBeUndefined();
    expect(config.project.unsandboxed).toEqual(['signals', 'hard', 'old']);
    expect(config.vendorDir).toBeUndefined();
    expect(config.fx.vendorDir).toBe('deps/ext');
    expect(config.fx.version).toBe(FX_VERSION);
    expect(config.fx.features.tests).toBe(true);
    expect(config.fx.features.run).toEqual({ seed: 1 });
    expect(config.fx.features.temporaryvariables).toBe('./extensions/fx-tempvars.js');
    expect(config.fx.features.json).toBe('./deps/ext/fx-json.js');
    expect(config.fx.security.extensions).toBe('unsandboxed');
    expect(config.vendor.json).toBeUndefined();
    expect(config.vendor.old).toEqual({ url: './vendor-old.js', unsandboxed: true });
    expect(config.vendor.hard).toEqual({ url: './ext.js', unsandboxed: true });

    const lock: any = JSON.parse(readFileSync(path.join(project, 'fx.lock'), 'utf8'));
    expect(lock.extensions.json).toBeUndefined();
    expect(lock.extensions.hard.source).toBe('./ext.js');
    expect(lock.extensions.hard.file).toBe('deps/ext/hard.js');
    expect(lock.extensions.hard.sha256).toHaveLength(64);

    result = await run(project, ['migrate', '--json']);
    expect(result.code).toBe(0);
    summary = events(result.stdout).find((event) => event.type === 'summary');
    expect(summary.meta.changed).toEqual([]);
    expect(summary.meta.removed).toEqual([]);

    result = await run(project, ['build', '--json']);
    expect(result.code).toBe(0);
    const built = events(result.stdout).find((event) => event.type === 'summary');
    expect(built.meta.extensions).toEqual(expect.arrayContaining(['hard', 'json', 'old', 'fxTempVars']));
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('test --allow-project-extensions trusts project unsandboxed extensions', async () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-cli-'));
  const hardExtension = `
if (!Scratch.extensions.unsandboxed) throw new Error("need unsandboxed");
class Hard {
  getInfo() { return { id: "hard", name: "Hard", blocks: [{ opcode: "value", blockType: "reporter", text: "value" }] }; }
  value() { return "ok"; }
}
Scratch.extensions.register(new Hard());
`;
  try {
    const project = path.join(base, 'app');
    mkdirSync(path.join(project, 'src'), { recursive: true });
    mkdirSync(path.join(project, 'test'), { recursive: true });
    writeFileSync(
      path.join(project, 'fx.yaml'),
      `project:
  name: Hard Test
  extensions:
    - ./ext.js
  unsandboxed:
    - hard
fx:
  version: ${FX_VERSION}
  features:
    tests: true
`,
    );
    writeFileSync(path.join(project, 'ext.js'), hardExtension);
    writeFileSync(
      path.join(project, 'src', 'main.tfx'),
      'sprite "Cat" {\n    let msg = "";\n    when greenFlag { msg = hard.value(); }\n}\n',
    );
    writeFileSync(
      path.join(project, 'test', 'ext.test.tfx'),
      'test "hard ext works" {\n    start();\n    step(2);\n    expect state.variable("msg") == "ok";\n}\n',
    );

    let result = await run(project, ['test', '--json']);
    expect(result.code).toBe(2);
    let summary = events(result.stdout).find((event) => event.type === 'summary');
    expect(summary.ok).toBe(false);
    expect(summary.meta.diagnostics[0].message).toMatch(/requires unsandboxed mode/u);

    result = await run(project, ['test', '--allow-project-extensions', '--json']);
    expect(result.code).toBe(0);
    summary = events(result.stdout).find((event) => event.type === 'summary');
    expect(summary.ok).toBe(true);
    expect(summary.meta.counts.passed).toBe(1);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('fx run reads run.prompt answers from piped stdin', async () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-cli-'));
  try {
    await run(base, ['init', 'app', '--template', 'blank']);
    const project = path.join(base, 'app');
    const configPath = path.join(project, 'fx.yaml');
    writeFileSync(
      configPath,
      readFileSync(configPath, 'utf8').replace('partialSprites: false', 'partialSprites: false\n    run: true'),
    );
    mkdirSync(path.join(project, 'run'), { recursive: true });
    writeFileSync(
      path.join(project, 'run', 'main.run.tfx'),
      `let name = "";\n\nfunction main() {\n    name = run.prompt("Name? ");\n    run.print(operators.join("Hello, ", name));\n}\n`,
    );
    const mainFile = path.resolve(import.meta.dirname, '..', '..', 'src', 'main.ts');
    const result = spawnSync(process.execPath, [mainFile, 'run', '--json'], {
      cwd: project,
      input: 'Alice\n',
      encoding: 'utf8',
      env: { ...process.env, FX_LAUNCHED: '1', FX_NO_PROMPT: '1' },
    });
    expect(result.status).toBe(0);
    const summary = events(result.stdout).find((event) => event.type === 'summary');
    expect(summary?.ok).toBe(true);
    expect(summary?.meta.prints).toContain('Hello, Alice');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('--config selects the project root and init refuses to overwrite files', async () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'fx-cli-'));
  try {
    await run(base, ['init', 'app', '--template', 'blank']);
    const project = path.join(base, 'app');

    let result = await run(base, ['check', '--config', path.join(project, 'fx.yaml')]);
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/1 file checked/u);

    result = await run(base, ['check', '--config', path.join(base, 'missing.yaml')]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('E_CONFIG');
    expect(result.stderr).toMatch(/couldn't find your config file/i);

    result = await run(base, ['init', 'app', '--template', 'blank']);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('E_INIT_CONFLICT');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
