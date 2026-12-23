import { defineCommand } from '@triflarejs/libconsole';

import type { BuiltinCatalogEntry } from '../../generated/catalog.ts';
import { readConfigDoc } from '../config-edit.ts';
import { configFlag } from '../flags.ts';
import { logLayoutWidth } from '../layout.ts';
import { loadFxCore, loadProject } from '../project.ts';
import { plural } from './helpers.ts';

const CATEGORY_ORDER = ['motion', 'looks', 'sound', 'sensing', 'operators', 'control', 'events', 'data'];
const KIND_MARKS: Record<string, string> = { command: ' ', reporter: '→', boolean: '?', hat: '▸' };

function argumentName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/gu, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/gu, '$1_$2')
    .toUpperCase();
}

function entryFromCatalog(name: string, entry: any, fallbackExtension?: string): BuiltinCatalogEntry {
  const inputNames = Object.entries(entry?.inputs ?? {})
    .filter(([, spec]: [string, any]) => spec?.type !== 'substack')
    .map(([key]) => key);
  const extension =
    typeof entry?.extension === 'string' && entry.extension !== '' ? entry.extension : fallbackExtension;
  return {
    name,
    kind: entry?.kind ?? 'command',
    category: name.split('.')[0] ?? '',
    args: [...Object.keys(entry?.fields ?? {}), ...inputNames],
    ...(extension === undefined || extension === '' ? {} : { extension }),
  };
}

function vendorNamesOf(doc: Record<string, any>): string[] {
  const vendor = doc['vendor'];
  if (vendor === null || typeof vendor !== 'object' || Array.isArray(vendor)) return [];
  return Object.keys(vendor);
}

export const catalogCommand = defineCommand({
  name: 'catalog',
  aliases: ['blocks'],
  description: 'Browse the block catalog',
  args: {
    query: { type: 'string', description: 'Category, block name, or search text', required: false },
  },
  flags: {
    kind: {
      type: 'string',
      choices: ['command', 'reporter', 'boolean', 'hat'],
      description: 'Filter by block kind',
    },
    config: configFlag(),
    all: { type: 'boolean', description: 'Include blocks from every bundled extension' },
  },
  examples: [
    'fx catalog',
    'fx catalog motion',
    'fx catalog motion.move',
    'fx catalog --kind boolean',
    'fx catalog --all pen',
  ],
  async run(ctx) {
    const { BUILTIN_CATALOG } = await import('../../generated/catalog.ts');
    const project = await loadProject(ctx.cwd, undefined, ctx.flags.config);
    const rawConfig = await readConfigDoc(project);
    const selectedExtensions = new Set<string>(vendorNamesOf(rawConfig));
    const extraEntries: BuiltinCatalogEntry[] = [];

    const fxCore = await loadFxCore();
    let loaded: any = null;
    try {
      loaded = fxCore.loadConfigFrom(project.fs, '/');
    } catch {
      // Keep browsing core blocks when the project config has problems.
    }
    if (loaded !== null) {
      for (const entry of loaded.vendor ?? []) selectedExtensions.add(String(entry.name));
      for (const extension of loaded.project?.extensions ?? []) selectedExtensions.add(String(extension));
      for (const featureName of fxCore.optionalFeatureNames()) {
        const feature = fxCore.OPTIONAL_FEATURES[featureName] as any;
        if (!feature || feature.kind !== 'extension') continue;
        if (!fxCore.optionalFeatureEnabled(loaded, featureName)) continue;
        if (typeof feature.extensionId === 'string') selectedExtensions.add(feature.extensionId);
        if (typeof feature.catalogPrefix === 'string') selectedExtensions.add(feature.catalogPrefix);
      }
      try {
        const extensionResult = await fxCore.loadProjectCatalog({
          fs: project.fs,
          configDir: '/',
          loaded,
          security: loaded.fx?.security,
        });
        for (const id of extensionResult.extensionIds ?? []) selectedExtensions.add(String(id));
        for (const extension of extensionResult.extensions ?? []) {
          if (extension?.id) selectedExtensions.add(String(extension.id));
        }
        for (const [name, entry] of Object.entries(extensionResult.catalog ?? {})) {
          extraEntries.push(entryFromCatalog(name, entry));
        }
      } catch {
        // Catalog still works when an extension cannot load; core blocks stay.
      }
    }

    const query = ctx.args.query?.toLowerCase();
    const kind = ctx.flags.kind;
    const includeAll = Boolean(ctx.flags.all);
    const catalog = new Map<string, BuiltinCatalogEntry>();
    for (const entry of BUILTIN_CATALOG) {
      if (!includeAll && entry.extension !== undefined && !selectedExtensions.has(entry.extension)) continue;
      catalog.set(entry.name, entry);
    }
    for (const entry of extraEntries) catalog.set(entry.name, entry);
    const entries: BuiltinCatalogEntry[] = [...catalog.values()].filter((entry) => {
      if (kind !== undefined && entry.kind !== kind) return false;
      if (query === undefined) return true;
      return entry.name.toLowerCase().includes(query) || entry.category.toLowerCase() === query;
    });
    const groups = new Map<string, BuiltinCatalogEntry[]>();
    for (const entry of entries) {
      const list = groups.get(entry.category) ?? [];
      list.push(entry);
      groups.set(entry.category, list);
    }
    const rank = (group: string) => {
      const index = CATEGORY_ORDER.indexOf(group);
      return index < 0 ? CATEGORY_ORDER.length : index;
    };
    const ordered = [...groups.entries()].sort(
      ([left], [right]) => rank(left) - rank(right) || left.localeCompare(right),
    );

    if (entries.length === 0) {
      ctx.diagnostic({ severity: 'warning', code: 'W_CATALOG', message: 'No blocks match your search.' });
    } else if (ctx.mode !== 'json') {
      const rows: Array<Record<string, string>> = [];
      for (const [category, list] of ordered) {
        for (const entry of list) {
          const args = entry.args.map(argumentName).join(', ');
          const mark = KIND_MARKS[entry.kind] ?? ' ';
          rows.push({ category, kind: entry.kind, block: `${mark} ${entry.name}(${args})` });
        }
      }
      ctx.log.info(
        ctx.table({
          width: logLayoutWidth(),
          columns: [
            { key: 'category', header: 'Category' },
            { key: 'kind', header: 'Kind' },
            { key: 'block', header: 'Block' },
          ],
          rows,
        }),
      );
    }

    ctx.log.ok(`Found ${plural(entries.length, 'block')}.`, {
      meta: {
        query: query ?? null,
        kind: kind ?? null,
        count: entries.length,
        extensions: [...selectedExtensions].sort(),
        all: includeAll,
        blocks: entries.map((entry) => ({
          name: entry.name,
          kind: entry.kind,
          args: entry.args,
          ...(entry.extension === undefined ? {} : { extension: entry.extension }),
        })),
      },
    });
    return 0;
  },
});
