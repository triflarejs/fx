import { defineCommand } from '@triflarejs/libconsole';

import type { BuiltinCatalogEntry } from '../../generated/catalog.ts';
import { logLayoutWidth } from '../layout.ts';
import { plural } from './helpers.ts';

const CATEGORY_ORDER = ['motion', 'looks', 'sound', 'sensing', 'operators', 'control', 'events', 'data'];
const KIND_MARKS: Record<string, string> = { command: ' ', reporter: '→', boolean: '?', hat: '▸' };

function argumentName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/gu, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/gu, '$1_$2')
    .toUpperCase();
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
  },
  examples: ['fx catalog', 'fx catalog motion', 'fx catalog motion.move', 'fx catalog --kind boolean'],
  async run(ctx) {
    const { BUILTIN_CATALOG } = await import('../../generated/catalog.ts');
    const query = ctx.args.query?.toLowerCase();
    const kind = ctx.flags.kind;
    const entries: BuiltinCatalogEntry[] = BUILTIN_CATALOG.filter((entry) => {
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
        blocks: entries.map((entry) => ({ name: entry.name, kind: entry.kind, args: entry.args })),
      },
    });
    return 0;
  },
});
