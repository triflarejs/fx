#!/usr/bin/env node
import { main } from './launcher/index.ts';

if (process.env['FX_RUNTIME_CHILD'] === '1') {
  const { runExecutionChild } = await import('@triflarejs/fx-core/runtime/node');
  runExecutionChild();
} else {
  const code = await main(process.argv.slice(2));
  process.exitCode = code;
}
