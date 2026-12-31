import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { CliError } from '@triflarejs/libconsole';
import type * as FxCore from '@triflarejs/fx-core';
import type { FileSet, ProjectFileSet, ProjectOperationOptions } from '@triflarejs/fx-core';

import { PRODUCT } from '../generated/product.ts';

let fxCorePromise: Promise<typeof FxCore> | null = null;
let fxRuntimeNodePromise: Promise<typeof import('@triflarejs/fx-core/runtime/node')> | null = null;

/** Load Fx Core on first use and set the CLI product metadata. */
export function loadFxCore(): Promise<typeof FxCore> {
  fxCorePromise ??= import('@triflarejs/fx-core').then((core) => {
    core.setProduct(PRODUCT);
    return core;
  });
  return fxCorePromise;
}

/** Load Node-only Fx Core helpers such as the file compile cache. */
export function loadFxRuntimeNode(): Promise<typeof import('@triflarejs/fx-core/runtime/node')> {
  fxRuntimeNodePromise ??= import('@triflarejs/fx-core/runtime/node');
  return fxRuntimeNodePromise;
}

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  '.fx',
  'build',
  'dist',
  'coverage',
  '.cache',
]);

export interface LoadedProject {
  root: string;
  cwd: string;
  input: string | undefined;
  inputFile: string | undefined;
  configPath: string | null;
  files: Array<{ path: string; bytes: Uint8Array }>;
  fs: ProjectFileSet['fs'];
  paths: string[];
  snapshot: Map<string, Uint8Array>;
}

export function findConfigFile(start: string): string | null {
  let dir = path.resolve(start);
  for (;;) {
    for (const name of ['fx.yaml', 'fx.yml']) {
      const candidate = path.join(dir, name);
      try {
        if (statSync(candidate).isFile()) return candidate;
      } catch {
        // keep looking
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function walkFiles(root: string): Array<{ path: string; bytes: Uint8Array }> {
  const files: Array<{ path: string; bytes: Uint8Array }> = [];
  const visit = (dir: string, prefix: string) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.gitignore') continue;
      const full = path.join(dir, entry.name);
      const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        if (IGNORED_DIRECTORIES.has(entry.name)) continue;
        visit(full, relative);
      } else if (entry.isFile()) {
        try {
          files.push({ path: relative.replace(/\\/gu, '/'), bytes: new Uint8Array(readFileSync(full)) });
        } catch {
          // Skip unreadable files.
        }
      }
    }
  };
  visit(root, '');
  return files;
}

export async function loadProject(cwd: string, input?: string, config?: string): Promise<LoadedProject> {
  const cwdAbs = path.resolve(cwd);
  let root: string;
  let inputFile: string | undefined;

  let explicitConfig: string | null = null;
  if (config !== undefined && config !== '') {
    explicitConfig = path.resolve(cwdAbs, config);
    if (!existsSync(explicitConfig) || !statSync(explicitConfig).isFile()) {
      throw CliError.runtime(`We couldn't find your config file at ${config}.`, { code: 'E_CONFIG' });
    }
  }

  const cwdConfig = explicitConfig ?? findConfigFile(cwdAbs);
  const cwdProjectRoot = cwdConfig !== null ? path.dirname(cwdConfig) : cwdAbs;

  if (input !== undefined && input !== '') {
    const target = path.resolve(cwdAbs, input);
    if (!existsSync(target)) {
      throw CliError.runtime(`Input not found: ${input}`, { code: 'E_INPUT' });
    }
    if (statSync(target).isDirectory()) {
      const directConfig = findConfigFile(target);
      // A directory argument with its own config is the project root.
      if (explicitConfig !== null) root = path.dirname(explicitConfig);
      else if (directConfig !== null && path.dirname(directConfig) === target) root = target;
      else if (cwdConfig !== null) root = cwdProjectRoot;
      else root = target;
    } else {
      const relativeToCwd = path.relative(cwdAbs, target);
      const insideCwd = relativeToCwd !== '' && !relativeToCwd.startsWith('..') && !path.isAbsolute(relativeToCwd);
      if (explicitConfig !== null) root = path.dirname(explicitConfig);
      else if (insideCwd && cwdConfig !== null) root = cwdProjectRoot;
      else if (insideCwd) root = cwdAbs;
      else {
        const found = findConfigFile(path.dirname(target));
        root = found !== null ? path.dirname(found) : path.dirname(target);
      }
      inputFile = path.relative(root, target).replace(/\\/gu, '/');
    }
  } else {
    root = cwdConfig !== null ? path.dirname(cwdConfig) : cwdAbs;
  }

  const { createProjectFileSet } = await loadFxCore();
  const files = walkFiles(root);
  const configPath =
    explicitConfig ??
    ['fx.yaml', 'fx.yml'].map((name) => path.join(root, name)).find((candidate) => existsSync(candidate)) ??
    null;
  const fileSet = createProjectFileSet(files);
  const snapshot = new Map<string, Uint8Array>();
  for (const file of files) snapshot.set(file.path, new Uint8Array(file.bytes));
  return {
    root,
    cwd: cwdAbs,
    input,
    inputFile,
    configPath,
    files,
    fs: fileSet.fs,
    paths: fileSet.paths,
    snapshot,
  };
}

export async function projectTrustOptions(project: LoadedProject): Promise<{ trustedExtensions: string[] }> {
  const { loadConfigFrom } = await loadFxCore();
  const trusted = new Set<string>();
  try {
    const loaded = loadConfigFrom(project.fs, '/');
    for (const value of loaded.project?.unsandboxed ?? []) trusted.add(String(value));
    for (const entry of loaded.vendor ?? []) {
      if (entry?.unsandboxed) trusted.add(String(entry.name));
    }
  } catch {
    // Let the runtime report the config error in its normal format.
  }
  return { trustedExtensions: [...trusted] };
}

export async function projectNetworkEnabled(project: LoadedProject): Promise<boolean> {
  const { loadConfigFrom } = await loadFxCore();
  try {
    const loaded = loadConfigFrom(project.fs, '/');
    return Boolean(loaded.fx?.security?.network);
  } catch {
    // Let the runtime report the config error in its normal format.
    return false;
  }
}

export function projectOptions(project: LoadedProject): ProjectOperationOptions {
  if (project.inputFile !== undefined) {
    const file = `/${project.inputFile}`;
    const options: ProjectOperationOptions = {
      path: project.inputFile,
    };
    if (project.fs.exists(file) && !project.fs.isDirectory(file)) {
      options.source = project.fs.readText(file);
    }
    return options;
  }
  return {};
}

export function projectFileSet(project: LoadedProject): FileSet {
  return project.files;
}

export interface CompileFlagOptions {
  'no-cache'?: boolean;
  timings?: boolean;
}

/** Build options with the project cache, timings, or a custom cache store. */
export async function projectCompileOptions(
  project: LoadedProject,
  flags: CompileFlagOptions = {},
  cacheStore?: ProjectOperationOptions['cache'],
): Promise<ProjectOperationOptions> {
  const options = projectOptions(project);
  if (flags.timings) options.timings = true;
  if (flags['no-cache']) {
    options.noCache = true;
    return options;
  }
  if (cacheStore !== undefined) {
    options.cache = cacheStore;
    return options;
  }
  const { createFileCompileCache } = await loadFxRuntimeNode();
  options.cache = createFileCompileCache(project.root);
  return options;
}

/** Write changed files and remove deleted files from the project root. */
export function commitProject(project: LoadedProject): { changed: string[]; removed: string[] } {
  const changed: string[] = [];
  const removed: string[] = [];
  const current = new Map<string, Uint8Array>();
  for (const file of project.fs.listFiles('/')) {
    const relative = file.replace(/^\/+/u, '');
    current.set(relative, project.fs.readBytes(file));
  }
  for (const [relative, bytes] of current) {
    const before = project.snapshot.get(relative);
    if (before !== undefined && Buffer.compare(Buffer.from(before), Buffer.from(bytes)) === 0) continue;
    const destination = path.join(project.root, relative);
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, bytes);
    project.snapshot.set(relative, new Uint8Array(bytes));
    changed.push(relative);
  }
  for (const relative of [...project.snapshot.keys()]) {
    if (current.has(relative)) continue;
    rmSync(path.join(project.root, relative), { force: true });
    project.snapshot.delete(relative);
    removed.push(relative);
  }
  return { changed, removed };
}

export function relativeDisplay(root: string, file: string): string {
  const relative = path.relative(root, file);
  return relative === '' ? '.' : relative.replace(/\\/gu, '/');
}

export function ensureConfigFileName(project: LoadedProject): string {
  if (project.configPath !== null) return path.basename(project.configPath);
  return 'fx.yaml';
}
