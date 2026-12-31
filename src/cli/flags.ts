import type { ProductDefaults } from './product.ts';

export function configFlag() {
  return {
    type: 'string',
    alias: 'c',
    description: 'Path to your config file (default: fx.yaml)',
  } as const;
}

export function portFlag(defaultPort: number) {
  return {
    type: 'number',
    alias: 'p',
    description: 'Choose a port for the server',
    default: defaultPort,
    min: 0,
    max: 65535,
  } as const;
}

export const outFlag = {
  type: 'string',
  alias: 'o',
  description: 'Save to a specific location',
} as const;

export const compileFlags = {
  'no-cache': { type: 'boolean', description: 'Ignore the build cache' },
  timings: { type: 'boolean', description: 'Show compile stage timings' },
} as const;

export function serverFlags(defaults: ProductDefaults) {
  return {
    config: configFlag(),
    host: { type: 'string', description: 'Server host (default 127.0.0.1)' },
    lan: { type: 'boolean', description: 'Listen on all network interfaces' },
    port: portFlag(defaults.devPort),
    'strict-port': { type: 'boolean', description: 'Fail instead of choosing the next free port' },
    open: {
      type: 'boolean',
      default: true,
      negatable: true,
      description: 'Open the editor in your browser',
    },
    ...compileFlags,
  } as const;
}
