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

function remoteTags() {
  const result = git(['ls-remote', '--tags', 'origin']);
  if (result.status !== 0) {
    process.stderr.write(result.stderr ?? '');
    process.exit(result.status ?? 1);
  }
  const tags = [];
  for (const line of result.stdout.split('\n')) {
    const match = /^[0-9a-f]+\s+refs\/tags\/(.+)$/u.exec(line.trim());
    if (match === null) continue;
    const name = match[1].replace(/\^\{\}$/u, '');
    const version = semver.valid(name.replace(/^v/u, ''));
    if (version !== null) tags.push({ name, version });
  }
  return tags;
}

// Semantic Release starts at 1.0.0 when it sees no existing tag on a branch,
// but Fx starts at 3.0.0. Tag the parent of the first Fx 3 commit as the Fx 2
// baseline before running it, and make sure that tag exists on the remote so
// prerelease and release branches can both find a previous release.
function ensureBaselineTag() {
  const tags = remoteTags();
  const hasFx3Release = tags.some(({ version }) => semver.major(version) >= 3 && semver.prerelease(version) === null);
  const hasBaseline = tags.some(({ name }) => name === 'v2.0.0');
  if (hasFx3Release || hasBaseline) return;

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
  const baselineSha = parent.stdout.trim();

  const existing = git(['rev-parse', '--verify', '--quiet', 'refs/tags/v2.0.0']);
  if (existing.status !== 0) {
    const created = git(['tag', 'v2.0.0', baselineSha]);
    if (created.status !== 0) {
      process.stderr.write(created.stderr ?? '');
      process.exit(created.status ?? 1);
    }
  }

  const pushed = git(['push', 'origin', 'refs/tags/v2.0.0']);
  if (pushed.status !== 0) {
    // Another branch can push the same baseline tag at the same time.
    if (remoteTags().some(({ name }) => name === 'v2.0.0')) return;
    process.stderr.write(pushed.stderr ?? '');
    process.exit(pushed.status ?? 1);
  }
}

ensureBaselineTag();

const code = await run('npx', ['semantic-release']);
process.exit(code);
