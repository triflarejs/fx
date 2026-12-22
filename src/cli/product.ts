import { PRODUCT } from '../generated/product.ts';

export interface ProductDefaults {
  configFilename: string;
  sourceExtension: string;
  sourceDirectory: string;
  outputDirectory: string;
  releaseUrl: string;
  devPort: number;
}

const FALLBACK: ProductDefaults = {
  configFilename: 'fx.yaml',
  sourceExtension: '.tfx',
  sourceDirectory: 'src',
  outputDirectory: 'build',
  releaseUrl: 'https://github.com/triflarejs/fx/releases/download/manifest',
  devPort: 3000,
};

export function productDefaults(): ProductDefaults {
  const raw = PRODUCT.extra['defaults'];
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return { ...FALLBACK };
  const record = raw as Record<string, unknown>;
  const read = (
    key: 'configFilename' | 'sourceExtension' | 'sourceDirectory' | 'outputDirectory' | 'releaseUrl',
  ): string => {
    const value = record[key];
    return typeof value === 'string' && value !== '' ? value : FALLBACK[key];
  };
  const port = record['devPort'];
  return {
    configFilename: read('configFilename'),
    sourceExtension: read('sourceExtension'),
    sourceDirectory: read('sourceDirectory'),
    outputDirectory: read('outputDirectory'),
    releaseUrl: read('releaseUrl'),
    devPort: typeof port === 'number' && Number.isInteger(port) && port >= 0 && port <= 65535 ? port : FALLBACK.devPort,
  };
}

export function slugify(value: string): string {
  const slug = String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '');
  return slug || 'project';
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms)) return '0ms';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(2)}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return `${minutes}m ${rest}s`;
}

export function formatTime(iso: string): string {
  try {
    return new Date(iso)
      .toISOString()
      .replace('T', ' ')
      .replace(/\.\d+Z$/u, ' UTC');
  } catch {
    return iso;
  }
}

export function productName(): string {
  return PRODUCT.name;
}
