#!/usr/bin/env node

import { spawn } from 'node:child_process';

// Triflare Fx is a private package. It ships as GitHub Releases assets, not as
// an npm package, so the release step only runs Semantic Release.
function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

const code = await run('npx', ['semantic-release']);
process.exit(code);
