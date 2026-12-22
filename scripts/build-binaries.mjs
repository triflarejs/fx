#!/usr/bin/env node
// Bundle the entry point and build a Node SEA binary for the current host target.
//
// Targets: linux-x64, linux-x64-musl, linux-arm64, linux-arm64-musl,
// darwin-x64, darwin-arm64, win32-x64.
// Linux and Windows targets must be built on a runner with the same OS and CPU
// architecture. Linux can also build both macOS targets with Node's
// cross-platform SEA support, then sign them with ldid.
// Linux builds use portable Node base binaries with fewer shared library needs.
// Pass --prebuilt <dir> to reuse a bundle from --bundle-only and skip bundling.

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = String(packageJson.version);
const supported = [
  'linux-x64',
  'linux-x64-musl',
  'linux-arm64',
  'linux-arm64-musl',
  'darwin-x64',
  'darwin-arm64',
  'win32-x64',
];

// Pinned Linux Node bases from unofficial-builds.nodejs.org.
// These remove the libatomic/libstdc++ dependency from the x64 glibc build,
// lower its glibc floor to 2.17, and add musl builds for Alpine systems.
const NODE_BASE_VERSION = '26.14.0';
const NODE_BASE_ROOT = `https://unofficial-builds.nodejs.org/download/release/v${NODE_BASE_VERSION}`;
const NODE_RELEASE_ROOT = `https://nodejs.org/dist/v${NODE_BASE_VERSION}`;
const NODE_BASES = {
  'linux-x64': {
    filename: `node-v${NODE_BASE_VERSION}-linux-x64-glibc-217.tar.gz`,
    dir: `node-v${NODE_BASE_VERSION}-linux-x64-glibc-217`,
    sha256: '7246f95a8b7c15169886b10be73125aec216449e885afdb59e5fbc7ef052231c',
  },
  'linux-arm64': {
    filename: `node-v${NODE_BASE_VERSION}-linux-arm64-pointer-compression.tar.gz`,
    dir: `node-v${NODE_BASE_VERSION}-linux-arm64-pointer-compression`,
    sha256: 'e3a362e0a538d63e3d43c5828ff3b9f479050230dbd15cc342c8bd0d0912ccd1',
  },
  'linux-x64-musl': {
    filename: `node-v${NODE_BASE_VERSION}-linux-x64-musl.tar.gz`,
    dir: `node-v${NODE_BASE_VERSION}-linux-x64-musl`,
    sha256: 'fc9dc1fe503d016738415448e8514d163a2db632ba10a96185bfc618f401520c',
  },
  'linux-arm64-musl': {
    filename: `node-v${NODE_BASE_VERSION}-linux-arm64-musl.tar.gz`,
    dir: `node-v${NODE_BASE_VERSION}-linux-arm64-musl`,
    sha256: '3102e33c2381663ffe9fca5627d3ded194e3bb7aaf28ca23426155491baa1d69',
  },
  'darwin-x64': {
    root: NODE_RELEASE_ROOT,
    filename: `node-v${NODE_BASE_VERSION}-darwin-x64.tar.gz`,
    dir: `node-v${NODE_BASE_VERSION}-darwin-x64`,
    sha256: 'beb83702da2b17cef03a9b714ece776ccdc4cc424c21d6403e4f5d12d9a74ce8',
  },
  'darwin-arm64': {
    root: NODE_RELEASE_ROOT,
    filename: `node-v${NODE_BASE_VERSION}-darwin-arm64.tar.gz`,
    dir: `node-v${NODE_BASE_VERSION}-darwin-arm64`,
    sha256: '1c65aaa7d4f1a86e3448f09c536ea45f6e23e2ef472390eee080e9a8deb9a1fe',
  },
};

// ldid ad-hoc signs Mach-O binaries on Linux hosts.
const LDID_VERSION = 'v2.1.5-procursus8';
const LDID_ROOT = `https://github.com/ProcursusTeam/ldid/releases/download/${LDID_VERSION}`;
const LDID_BASES = {
  x64: { filename: 'ldid_linux_x86_64', sha256: 'd7d8c8b06ec913b2778e3e2e0306b5383e83fafe994a3f8acf25f4a525e2a9e9' },
  arm64: { filename: 'ldid_linux_aarch64', sha256: '8878c8fb918b4047df94e703346913ba92d5901054095e3d5b7dfa192f9a624e' },
};

function hostLibc() {
  if (process.platform !== 'linux') return null;
  try {
    const header = process.report.getReport().header;
    if (typeof header.glibcVersionRuntime === 'string' && header.glibcVersionRuntime !== '') return 'glibc';
  } catch {
    // Fall back to checking for musl files below.
  }
  if (existsSync('/etc/alpine-release')) return 'musl';
  for (const loader of ['/lib/ld-musl-x86_64.so.1', '/lib/ld-musl-aarch64.so.1']) {
    if (existsSync(loader)) return 'musl';
  }
  return 'glibc';
}

const args = process.argv.slice(2);
const bundleOnly = args.includes('--bundle-only');
const requestedTarget = args.includes('--target') ? args[args.indexOf('--target') + 1] : undefined;
if (args.includes('--target') && !requestedTarget) {
  console.error('--target needs a value');
  process.exit(1);
}
const prebuiltArg = args.includes('--prebuilt') ? args[args.indexOf('--prebuilt') + 1] : undefined;
if (args.includes('--prebuilt') && !prebuiltArg) {
  console.error('--prebuilt needs a value');
  process.exit(1);
}
const prebuiltDir = prebuiltArg ? path.resolve(root, prebuiltArg) : null;
const outDir = path.resolve(root, args.includes('--out') ? args[args.indexOf('--out') + 1] : 'dist-binaries');

const hostBase = `${process.platform}-${process.arch}`;
const hostTarget = process.platform === 'linux' && hostLibc() === 'musl' ? `${hostBase}-musl` : hostBase;
const target = requestedTarget ?? hostTarget;
if (!supported.includes(target)) {
  console.error(`Unsupported build target: ${target}`);
  process.exit(1);
}
const targetBase = target.endsWith('-musl') ? target.slice(0, -'-musl'.length) : target;
const crossDarwin = process.platform === 'linux' && target.startsWith('darwin-');
if (targetBase !== hostBase && !crossDarwin) {
  console.error(`This runner builds ${hostTarget}, not ${target}. Build each target on its native runner.`);
  process.exit(1);
}
if (process.platform === 'linux') {
  if (target.endsWith('-musl') && hostLibc() !== 'musl') {
    console.error(`Build ${target} inside a musl environment, for example an Alpine container.`);
    process.exit(1);
  }
  if (!target.endsWith('-musl') && hostLibc() === 'musl') {
    console.error(
      `This runner is ${hostBase}-musl, not ${target}. Use --target ${hostBase}-musl or build in a glibc environment.`,
    );
    process.exit(1);
  }
}

async function prepareNodeBase(name) {
  const override = process.env['FX_NODE_BASE'];
  if (typeof override === 'string' && override !== '') return path.resolve(override);
  const spec = NODE_BASES[name];
  if (!spec) return process.execPath;
  const cacheDir = path.join(root, 'node_modules', '.cache', 'fx-node-base', name);
  const binary = path.join(cacheDir, spec.dir, 'bin', 'node');
  if (existsSync(binary)) return binary;
  rmSync(cacheDir, { recursive: true, force: true });
  mkdirSync(cacheDir, { recursive: true });
  const url = `${spec.root ?? NODE_BASE_ROOT}/${spec.filename}`;
  console.log(`downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not download ${url}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== spec.sha256) throw new Error(`Checksum mismatch for ${spec.filename}.`);
  const extracted = spawnSync('tar', ['-xzf', '-', '-C', cacheDir], {
    input: bytes,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (extracted.error) throw new Error(`Could not extract ${spec.filename}: ${extracted.error.message}`);
  if (extracted.status !== 0) throw new Error(`Could not extract ${spec.filename}.`);
  if (!existsSync(binary)) throw new Error(`Node base was not extracted: ${binary}`);
  return binary;
}

if (!bundleOnly && process.platform === 'linux' && process.env['FX_NODE_BASE_ACTIVE'] !== '1') {
  // Cross-built macOS binaries need a Linux Node with the same version as the
  // target Node base so the SEA blob matches it.
  const baseNode = crossDarwin
    ? process.version === `v${NODE_BASE_VERSION}`
      ? process.execPath
      : await prepareNodeBase(hostBase)
    : await prepareNodeBase(target);
  if (path.resolve(baseNode) !== path.resolve(process.execPath)) {
    console.log(`using Node base ${baseNode}`);
    const result = spawnSync(baseNode, [fileURLToPath(import.meta.url), ...args], {
      stdio: 'inherit',
      env: { ...process.env, FX_NODE_BASE_ACTIVE: '1' },
    });
    if (result.error) throw result.error;
    process.exit(result.status ?? 1);
  }
  process.env['FX_NODE_BASE_ACTIVE'] = '1';
}

let seaExecutable = null;
if (crossDarwin && !bundleOnly) {
  seaExecutable = await prepareNodeBase(target);
}

async function prepareLdid() {
  const override = process.env['FX_LDID'];
  if (typeof override === 'string' && override !== '') return path.resolve(override);
  const spec = LDID_BASES[process.arch];
  if (!spec) throw new Error(`No ldid build for Linux ${process.arch}.`);
  const cacheDir = path.join(root, 'node_modules', '.cache', 'fx-node-base', 'ldid');
  const binary = path.join(cacheDir, spec.filename);
  if (existsSync(binary)) return binary;
  rmSync(cacheDir, { recursive: true, force: true });
  mkdirSync(cacheDir, { recursive: true });
  const url = `${LDID_ROOT}/${spec.filename}`;
  console.log(`downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not download ${url}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== spec.sha256) throw new Error(`Checksum mismatch for ${spec.filename}.`);
  writeFileSync(binary, bytes);
  chmodSync(binary, 0o755);
  return binary;
}

const seaDir = path.join(root, 'build', 'sea');
const bundleDir = prebuiltDir ?? seaDir;

if (prebuiltDir) {
  for (const name of ['fx.mjs', 'scratch-vm.js']) {
    if (!existsSync(path.join(prebuiltDir, name))) {
      console.error(`Prebuilt bundle is missing ${name}: ${prebuiltDir}`);
      process.exit(1);
    }
  }
} else {
  rmSync(seaDir, { recursive: true, force: true });
  mkdirSync(seaDir, { recursive: true });

  const { optimize, rspack } = await import('@rspack/core');
  const compiler = rspack({
    mode: 'production',
    target: 'node',
    context: root,
    entry: { fx: './src/main.ts' },
    devtool: false,
    experiments: { outputModule: true },
    output: {
      path: seaDir,
      filename: 'fx.mjs',
      chunkFormat: 'module',
      library: { type: 'module' },
      module: true,
      clean: false,
    },
    resolve: {
      extensions: ['.ts', '.js', '.mjs', '.json'],
      conditionNames: ['node', 'import', 'module', 'default'],
    },
    module: {
      rules: [
        {
          test: /\.ts$/u,
          use: {
            loader: 'builtin:swc-loader',
            options: {
              jsc: {
                parser: { syntax: 'typescript' },
                target: 'es2022',
              },
            },
          },
          type: 'javascript/auto',
        },
      ],
    },
    optimization: {
      splitChunks: false,
      minimize: false,
    },
    plugins: [new optimize.LimitChunkCountPlugin({ maxChunks: 1 })],
  });

  await new Promise((resolve, reject) => {
    compiler.run((error, stats) => {
      if (error) {
        reject(error);
        return;
      }
      if (stats?.hasErrors()) {
        const info = stats.toJson({ errors: true, warnings: false });
        reject(new Error(info.errors?.map((entry) => entry.message).join('\n') ?? 'rspack failed'));
        return;
      }
      compiler.close(() => resolve());
    });
  });

  console.log(`bundled ${path.relative(root, path.join(seaDir, 'fx.mjs'))}`);

  copyFileSync(
    path.join(root, 'node_modules', '@triflarejs', 'fx-core', 'vendor', 'pm-vm-dist', 'dist', 'scratch-vm.js'),
    path.join(seaDir, 'scratch-vm.js'),
  );

  if (bundleOnly) process.exit(0);
}

const bundleFile = path.join(bundleDir, 'fx.mjs');

const ext = target.startsWith('win32-') ? '.exe' : '';
const binaryName = `fx-${version}-${target}${ext}`;
const binaryPath = path.join(outDir, binaryName);
mkdirSync(outDir, { recursive: true });
mkdirSync(seaDir, { recursive: true });
const configPath = path.join(seaDir, 'sea-config.json');
const assets = {};
for (const name of readdirSync(bundleDir)) {
  if (name === 'sea-config.json' || name === 'fx.mjs' || name.startsWith('.')) continue;
  assets[name] = path.join(bundleDir, name);
}
writeFileSync(
  configPath,
  `${JSON.stringify(
    {
      main: bundleFile,
      output: binaryPath,
      ...(seaExecutable === null ? {} : { executable: seaExecutable }),
      disableExperimentalSEAWarning: true,
      useSnapshot: false,
      useCodeCache: false,
      useVfs: true,
      mainFormat: 'module',
      assets,
    },
    null,
    2,
  )}\n`,
);

const result = spawnSync(process.execPath, ['--build-sea', configPath], { stdio: 'inherit' });
if (result.status !== 0) {
  console.error('node --build-sea failed');
  process.exit(result.status ?? 1);
}
if (!existsSync(binaryPath)) {
  console.error(`Expected binary was not written: ${binaryPath}`);
  process.exit(1);
}
if (target.startsWith('darwin-')) {
  const signer = process.platform === 'darwin' ? 'codesign' : await prepareLdid();
  const signArgs = process.platform === 'darwin' ? ['--force', '--sign', '-', binaryPath] : ['-S', binaryPath];
  const signed = spawnSync(signer, signArgs, { stdio: 'inherit' });
  if (signed.error) throw signed.error;
  if (signed.status !== 0) {
    console.error(`Could not sign ${path.relative(root, binaryPath)}`);
    process.exit(signed.status ?? 1);
  }
}
console.log(`built ${path.relative(root, binaryPath)}`);
