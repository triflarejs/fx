import { existsSync, realpathSync } from 'node:fs';
import { isSea, getAsset } from 'node:sea';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { CommandContext } from '@triflarejs/libconsole';

let cachedVmBundle: string | null = null;

function vmBundleSource(): string {
  if (cachedVmBundle !== null) return cachedVmBundle;
  cachedVmBundle = new TextDecoder().decode(getAsset('scratch-vm.js'));
  return cachedVmBundle;
}

function addNodeModulesAncestors(target: string, roots: Set<string>): void {
  let dir = target;
  for (;;) {
    if (path.basename(dir) === 'node_modules') roots.add(dir);
    const parent = path.dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
}

/** Node module roots that the fx-core runtime child must read to load. */
function nodeRuntimeReadPaths(): string[] {
  const roots = new Set<string>();
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (;;) {
    const candidate = path.join(dir, 'node_modules', '@triflarejs', 'fx-core', 'package.json');
    if (existsSync(candidate)) {
      roots.add(path.join(dir, 'node_modules'));
      let resolved = path.dirname(candidate);
      try {
        resolved = realpathSync(resolved);
      } catch {
        // Keep the unresolved path.
      }
      addNodeModulesAncestors(resolved, roots);
      break;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return [...roots];
}

/** Options that let test and run use the Node runtime in Node and SEA binaries. */
export function runtimeOptions(): Record<string, unknown> {
  if (!isSea()) {
    const fsRead = nodeRuntimeReadPaths();
    return fsRead.length === 0 ? {} : { child: { fsRead } };
  }
  const binaryDir = path.dirname(process.execPath);
  return {
    child: {
      execPath: process.execPath,
      spawn: true,
      env: { FX_RUNTIME_CHILD: '1' },
      fsRead: [binaryDir],
    },
    vmBundle: vmBundleSource(),
    vmBundlePath: path.join(binaryDir, 'scratch-vm.js'),
  };
}

const PROGRESS_BAR_WIDTH = 20;
const PROGRESS_BAR_FILL = 6;
const PROGRESS_INTERVAL_MS = 90;

function headlessVmBar(step: number): string {
  let bar = '';
  for (let index = 0; index < PROGRESS_BAR_WIDTH; index += 1) {
    const offset = (index - step + PROGRESS_BAR_WIDTH) % PROGRESS_BAR_WIDTH;
    bar += offset < PROGRESS_BAR_FILL ? '█' : '░';
  }
  return `Starting headless VM [${bar}]`;
}

export interface HeadlessVmProgress {
  complete(): void;
  fail(): void;
  cancel(): void;
}

/** Show a progress bar while a command sets up a headless Scratch VM. */
export function startHeadlessVmProgress(ctx: CommandContext<any, any>): HeadlessVmProgress {
  if (ctx.mode === 'json' || ctx.mode === 'quiet') {
    return { complete() {}, fail() {}, cancel() {} };
  }
  const spinner = ctx.spinner();
  let step = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  let finished = false;
  const stopTimer = () => {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
  };
  spinner.start(headlessVmBar(step));
  if (ctx.interactive) {
    timer = setInterval(() => {
      step += 1;
      spinner.text(headlessVmBar(step));
    }, PROGRESS_INTERVAL_MS);
    timer.unref();
  }
  return {
    complete() {
      if (finished) return;
      finished = true;
      stopTimer();
      spinner.succeed('Headless VM ready.');
    },
    fail() {
      if (finished) return;
      finished = true;
      stopTimer();
      spinner.fail('Headless VM failed to start.');
    },
    cancel() {
      if (finished) return;
      finished = true;
      stopTimer();
      spinner.stop('Headless VM did not start.');
    },
  };
}
