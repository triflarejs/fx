import * as React from 'react';
import { createHighlighterCore, type GrammarState, type HighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';

// Fx code is close to JavaScript, but it has its own keywords and block names.
// This grammar adds tfx without changing the packaged language list.
const tfxLanguage = {
  name: 'tfx',
  scopeName: 'source.tfx',
  patterns: [
    { include: '#comments' },
    { include: '#strings' },
    { include: '#numbers' },
    { include: '#temporaryVariables' },
    { include: '#constants' },
    { include: '#keywords' },
    { include: '#types' },
    { include: '#namespaces' },
    { include: '#members' },
    { include: '#calls' },
    { include: '#properties' },
    { include: '#operators' },
  ],
  repository: {
    comments: {
      patterns: [
        {
          name: 'comment.line.double-slash.tfx',
          begin: '//',
          beginCaptures: { 0: { name: 'punctuation.definition.comment.tfx' } },
          end: '$',
        },
        {
          name: 'comment.block.tfx',
          begin: '/\\*',
          beginCaptures: { 0: { name: 'punctuation.definition.comment.tfx' } },
          end: '\\*/',
          endCaptures: { 0: { name: 'punctuation.definition.comment.tfx' } },
        },
      ],
    },
    strings: {
      patterns: [
        {
          name: 'string.quoted.double.tfx',
          begin: '"',
          beginCaptures: { 0: { name: 'punctuation.definition.string.begin.tfx' } },
          end: '"',
          endCaptures: { 0: { name: 'punctuation.definition.string.end.tfx' } },
          patterns: [{ include: '#escapes' }],
        },
        {
          name: 'string.quoted.single.tfx',
          begin: "'",
          beginCaptures: { 0: { name: 'punctuation.definition.string.begin.tfx' } },
          end: "'",
          endCaptures: { 0: { name: 'punctuation.definition.string.end.tfx' } },
          patterns: [{ include: '#escapes' }],
        },
      ],
    },
    escapes: {
      patterns: [{ name: 'constant.character.escape.tfx', match: '\\\\.' }],
    },
    numbers: {
      patterns: [{ name: 'constant.numeric.tfx', match: '\\b\\d+(?:\\.\\d+)?\\b' }],
    },
    temporaryVariables: {
      patterns: [{ name: 'variable.other.temporary.tfx', match: '\\$\\$?[A-Za-z_][A-Za-z0-9_]*' }],
    },
    constants: {
      patterns: [{ name: 'constant.language.tfx', match: '\\b(?:true|false|null)\\b' }],
    },
    keywords: {
      patterns: [
        {
          name: 'keyword.control.tfx',
          match: '\\b(?:if|else|repeat|while|forever|when|return|warp|expect|test)\\b',
        },
        {
          name: 'keyword.other.tfx',
          match: '\\b(?:let|list|cloud|thread|runtime|function|sprite|stage)\\b',
        },
      ],
    },
    types: {
      patterns: [{ name: 'support.type.primitive.tfx', match: '\\b(?:boolean|number|string)\\b' }],
    },
    namespaces: {
      patterns: [{ name: 'entity.name.namespace.tfx', match: '\\b[a-z][A-Za-z0-9_]*(?=\\.[A-Za-z_])' }],
    },
    members: {
      patterns: [
        {
          match: '(\\.)([A-Za-z_][A-Za-z0-9_]*)',
          captures: {
            1: { name: 'punctuation.accessor.tfx' },
            2: { name: 'support.function.tfx' },
          },
        },
      ],
    },
    calls: {
      patterns: [{ name: 'support.function.tfx', match: '\\b[A-Za-z_][A-Za-z0-9_]*(?=\\s*\\()' }],
    },
    properties: {
      patterns: [{ name: 'support.type.property-name.tfx', match: '\\b[A-Za-z_][A-Za-z0-9_]*(?=\\s*:)' }],
    },
    operators: {
      patterns: [
        {
          name: 'keyword.operator.tfx',
          match: '==|!=|<=|>=|&&|\\|\\||\\+=|-=|\\*=|/=|[-+*/%<>=!]',
        },
      ],
    },
  },
};

// Add the languages you need. Each one loads the first time it is used.
const languages = {
  bash: () => import('shiki/langs/shellscript.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  diff: () => import('shiki/langs/diff.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  tfx: () => Promise.resolve({ default: [tfxLanguage] }),
  tsx: () => import('shiki/langs/tsx.mjs'),
  typescript: () => import('shiki/langs/typescript.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
};

const aliases: Record<string, keyof typeof languages> = {
  js: 'javascript',
  md: 'markdown',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  shellscript: 'bash',
  ts: 'typescript',
  yml: 'yaml',
  zsh: 'bash',
};

let highlighter: Promise<HighlighterCore> | undefined;

function getHighlighter() {
  highlighter ??= createHighlighterCore({
    themes: [import('shiki/themes/github-light.mjs'), import('shiki/themes/github-dark.mjs')],
    langs: [],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });

  return highlighter;
}

function getLanguage(language: string) {
  const name = language.toLowerCase();

  if (name === 'ansi') {
    return name;
  }

  if (name in languages) {
    return name as keyof typeof languages;
  }

  return aliases[name] ?? null;
}

// Loads a language and returns a highlighter for it, or null for a language
// that is not listed.
export async function loadHighlighter(language: string) {
  const lang = getLanguage(language);

  if (!lang) {
    return null;
  }

  const shiki = await getHighlighter();

  if (lang !== 'ansi' && !shiki.getLoadedLanguages().includes(lang)) {
    await shiki.loadLanguage(languages[lang]);
  }

  return {
    // Returns one React node per line, and the grammar state after the last
    // line. Pass that state back to continue where the code left off.
    highlight(code: string, state?: GrammarState) {
      const tokenize = (text: string) =>
        shiki.codeToTokens(text, {
          lang,
          themes: { light: 'github-light', dark: 'github-dark' },
          defaultColor: false,
          grammarState: state,
        }).tokens;

      // ANSI has no grammar state, so each line is tokenized on its own and
      // gets the same colors whether it arrives in one piece or streams.
      const tokens = lang === 'ansi' ? code.split('\n').flatMap((line) => tokenize(line)) : tokenize(code);

      return {
        lines: tokens.map((line) =>
          line.map((token, index) => (
            <span
              key={index}
              style={token.htmlStyle as React.CSSProperties}
              className="text-(--shiki-light) dark:text-(--shiki-dark)"
            >
              {token.content}
            </span>
          )),
        ),
        state: shiki.getLastGrammarState(tokens),
      };
    },
  };
}

// Returns one React node per line, or null for a language that is not listed.
export async function highlightCode(code: string, language: string) {
  const highlighter = await loadHighlighter(language);

  return highlighter ? highlighter.highlight(code).lines : null;
}
