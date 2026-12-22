import type { LoadedProject } from './project.ts';

export function configVirtualPath(project: LoadedProject): string | null {
  for (const name of ['fx.yaml', 'fx.yml']) {
    if (project.fs.exists(`/${name}`)) return `/${name}`;
  }
  return null;
}

export async function readConfigDoc(project: LoadedProject): Promise<Record<string, any>> {
  const virtual = configVirtualPath(project);
  if (virtual === null) return {};
  const { load } = await import('js-yaml');
  const parsed = load(project.fs.readText(virtual));
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return parsed as Record<string, any>;
}

export async function writeConfigDoc(project: LoadedProject, doc: Record<string, any>): Promise<void> {
  const virtual = configVirtualPath(project);
  const { dump } = await import('js-yaml');
  const text = dump(doc, { lineWidth: 120, noRefs: true });
  if (virtual === null) {
    project.fs.writeText('/fx.yaml', text);
    return;
  }
  project.fs.writeText(virtual, text);
}

export function vendorDirOf(doc: Record<string, any>): string {
  const fx = doc['fx'];
  if (fx !== null && typeof fx === 'object' && typeof fx['vendorDir'] === 'string' && fx['vendorDir'] !== '') {
    return String(fx['vendorDir'])
      .replace(/\\/gu, '/')
      .replace(/^\.\/+/u, '')
      .replace(/\/+$/u, '');
  }
  if (typeof doc['vendorDir'] === 'string' && doc['vendorDir'] !== '') {
    return String(doc['vendorDir'])
      .replace(/\\/gu, '/')
      .replace(/^\.\/+/u, '')
      .replace(/\/+$/u, '');
  }
  return 'extensions';
}

export async function readLockDoc(
  project: LoadedProject,
): Promise<{ version: number; extensions: Record<string, any> }> {
  if (!project.fs.exists('/fx.lock')) return { version: 1, extensions: {} };
  let parsed: any;
  try {
    const { load } = await import('js-yaml');
    parsed = load(project.fs.readText('/fx.lock'));
  } catch {
    parsed = null;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return { version: 1, extensions: {} };
  const extensions: Record<string, any> = {};
  const nested = parsed.extensions ?? parsed.vendor ?? parsed.entries;
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    for (const [name, entry] of Object.entries(nested)) {
      if (entry && typeof entry === 'object') extensions[name] = entry;
    }
  } else {
    for (const [name, entry] of Object.entries(parsed)) {
      if (['version', 'lockfileVersion', 'schema'].includes(name)) continue;
      if (entry && typeof entry === 'object') extensions[name] = entry;
    }
  }
  return { version: Number(parsed.version ?? 1), extensions };
}

export function writeLockDoc(project: LoadedProject, extensions: Record<string, any>): void {
  const doc = { version: 1, extensions };
  project.fs.writeText('/fx.lock', `${JSON.stringify(doc, null, 2)}\n`);
}
