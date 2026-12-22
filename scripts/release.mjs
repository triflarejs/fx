#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process';

import semver from 'semver';

// Triflare Fx is a private package. It ships as GitHub Releases assets, not as
// an npm package, so the release step only runs Semantic Release.
function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

function git(args) {
  return spawnSync('git', args, { encoding: 'utf8' });
}

// Semantic Release starts at 1.0.0 when it sees no existing tag, but Fx starts
// at 3.0.0. Tag the parent of the first Fx 3 commit as the Fx 2 baseline before
// running it, so the Fx 3 commit itself releases 3.0.0-alpha.1 (or 3.0.0)
// instead of 1.x or no release.
function ensureBaselineTag() {
  const tags = git(['tag', '--list', 'v*'])
    .stdout.split('\n')
    .map((tag) => tag.trim())
    .filter(Boolean);
  if (tags.some((tag) => semver.valid(tag.slice(1)) !== null && semver.major(tag.slice(1)) >= 3)) return;

  const commits = git(['rev-list', '--reverse', 'HEAD', '--', 'package.json'])
    .stdout.split('\n')
    .map((commit) => commit.trim())
    .filter(Boolean);
  let baseline = null;
  for (const commit of commits) {
    const packageText = git(['show', `${commit}:package.json`]).stdout;
    if (packageText === '') continue;
    try {
      const version = JSON.parse(packageText).version;
      if (typeof version === 'string' && semver.valid(version) !== null && semver.major(version) >= 3) {
        baseline = commit;
        break;
      }
    } catch {
      // Ignore commits whose package.json was not valid JSON.
    }
  }
  if (baseline === null) return;
  const parent = git(['rev-parse', '--verify', `${baseline}^`]);
  if (parent.status !== 0) return;
  const created = git(['tag', 'v2.0.0', parent.stdout.trim()]);
  if (created.status !== 0) {
    process.stderr.write(created.stderr ?? '');
    process.exit(created.status ?? 1);
  }
}

ensureBaselineTag();

const code = await run('npx', ['semantic-release']);
process.exit(code);
