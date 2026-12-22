import { readFileSync } from 'node:fs';

import semver from 'semver';

// Semantic Release picks the next version from the commit types. Fx starts at
// major version 3, so the first release after the Fx 2 baseline must be a
// major release even when its commit only says `feat` or `fix`.
export async function analyzeCommits(_pluginConfig, { cwd, lastRelease }) {
  if (!lastRelease?.version) return;

  const { version } = JSON.parse(readFileSync(`${cwd}/package.json`, 'utf8'));
  if (
    typeof version === 'string' &&
    semver.valid(version) !== null &&
    semver.major(version) >= 3 &&
    semver.major(lastRelease.version) < 3
  ) {
    return 'major';
  }
}
