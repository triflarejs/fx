/**
 * Shell completion candidates.
 *
 * The commands are LibConsole command objects, so completion reads the same
 * names, aliases, flags and argument choices the CLI parses. No second list
 * has to be maintained.
 */

import type { Command } from '@triflarejs/libconsole';

export const SHELLS = ['bash', 'zsh', 'fish'] as const;
export type Shell = (typeof SHELLS)[number];

const SHELL_SET = new Set<string>(SHELLS);

export function isShell(value: unknown): value is Shell {
  return typeof value === 'string' && SHELL_SET.has(value);
}

const ACTION_CHOICES: Record<string, readonly string[]> = {
  vendor: ['add', 'install', 'update', 'outdated', 'verify', 'remove', 'list', 'migrate'],
  sprite: ['add', 'build', 'list', 'remove'],
  feature: ['list', 'enable', 'disable', 'update', 'migrate'],
  self: ['install', 'uninstall', 'list', 'default', 'update', 'launcher', 'repair', 'config'],
};

const SELF_LAUNCHER = ['update', 'use', 'rollback'];
const SELF_CONFIG = ['set', 'get'];

const GLOBAL_FLAGS = ['--help', '--version', '--json', '--quiet', '--no-color', '--verbose'];

function commandFor(commands: readonly Command[], words: string[]): Command | undefined {
  const word = words.find((entry) => !entry.startsWith('-'));
  if (word === undefined) return undefined;
  return commands.find((entry) => entry.name === word || entry.aliases.includes(word));
}

function commandWords(commands: readonly Command[]): string[] {
  const words = new Set<string>();
  for (const entry of commands) {
    if (entry.hidden) continue;
    words.add(entry.name);
    for (const alias of entry.aliases) words.add(alias);
  }
  return [...words];
}

function flagWords(command: Command | undefined): string[] {
  const words = new Set<string>(GLOBAL_FLAGS);
  if (command === undefined) return [...words];
  for (const [name, spec] of Object.entries(command.flags)) {
    if (spec.hidden === true) continue;
    words.add(`--${name}`);
    if (spec.alias !== undefined) words.add(`-${spec.alias}`);
  }
  return [...words];
}

function flagName(flag: string): string {
  return flag.startsWith('--') ? flag.slice(2) : '';
}

function isValueFlag(command: Command | undefined, flag: string): boolean {
  const spec = command?.flags[flagName(flag)];
  return spec !== undefined && spec.type !== 'boolean';
}

function optionValues(command: Command | undefined, flag: string): readonly string[] {
  const spec = command?.flags[flagName(flag)];
  if (spec !== undefined && spec.type === 'string' && spec.choices !== undefined) {
    return spec.choices;
  }
  return [];
}

function positionalWords(command: Command | undefined, words: string[]): string[] {
  if (command === undefined) return [];
  const index = words.findIndex((word) => word === command.name || command.aliases.includes(word));
  const rest = index >= 0 ? words.slice(index + 1) : words;
  const typed: string[] = [];
  let skip = false;
  for (const word of rest) {
    if (skip) {
      skip = false;
      continue;
    }
    if (word.startsWith('--') && word.includes('=')) continue;
    if (word.startsWith('-')) {
      if (isValueFlag(command, word)) skip = true;
      continue;
    }
    typed.push(word);
  }
  return typed;
}

function positionalChoices(command: Command | undefined, typed: string[]): readonly string[] {
  if (command === undefined) return [];
  if (command.name === 'completion') return SHELLS;
  if (command.name === 'self') {
    if (typed.length === 0) return ACTION_CHOICES['self'] ?? [];
    if (typed.length === 1 && typed[0] === 'launcher') return SELF_LAUNCHER;
    if (typed.length === 1 && typed[0] === 'config') return SELF_CONFIG;
    if (typed.length === 2 && typed[0] === 'config' && typed[1] === 'set') return ['release-url'];
    return [];
  }
  if (typed.length === 0) return ACTION_CHOICES[command.name] ?? [];
  return [];
}

/** Candidate completions for the words typed after the command name. */
export function completionCandidates(commands: readonly Command[], words: string[]): string[] {
  const current = words.at(-1) ?? '';
  const before = words.slice(0, -1).filter((word) => word !== '');
  const command = commandFor(commands, before);

  // `--flag=value` style value completion.
  if (current.includes('=')) {
    const [flag = '', prefix = ''] = current.split('=', 2);
    return optionValues(command, flag)
      .filter((value) => value.startsWith(prefix))
      .map((value) => `${flag}=${value}`);
  }

  // A value is expected for the previous token.
  const previous = before.at(-1);
  if (previous !== undefined && isValueFlag(command, previous)) {
    return optionValues(command, previous).filter((value) => value.startsWith(current));
  }

  const candidates = new Set<string>();
  if (current.startsWith('-')) {
    for (const flag of flagWords(command)) {
      if (flag.startsWith(current)) candidates.add(flag);
    }
    return [...candidates].sort();
  }

  if (command === undefined) {
    for (const word of commandWords(commands)) {
      if (word.startsWith(current)) candidates.add(word);
    }
  } else {
    const typed = positionalWords(command, before);
    for (const choice of positionalChoices(command, typed)) {
      if (choice.startsWith(current)) candidates.add(choice);
    }
  }

  return [...candidates].sort();
}
