// Configuration guide: https://rstack.rs/config

import { define } from 'rstack';

define.test({
  testEnvironment: 'node',
  include: ['test/**/*.test.ts'],
});

define.lint(({ js, ts }) => [
  {
    ignores: ['build/**', 'dist/**', 'dist-binaries/**', 'node_modules/**', 'src/generated/**', 'test/fixtures/**'],
  },
  js.configs.recommended,
  ts.configs.recommendedTypeChecked,
  {
    rules: {
      // Values crossing the fx-core compiler, VM, and extension boundaries are
      // untyped; `any` is deliberate at those seams.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      'no-control-regex': 'off',
    },
  },
]);

define.fmt({
  printWidth: 120,
  singleQuote: true,
  // Semantic Release writes * lists which the formatter updates, ignore this file
  ignorePatterns: [
    'CHANGELOG.md',
    'build/',
    'dist/',
    'dist-binaries/',
    'node_modules/',
    'src/generated/',
    'test/fixtures/',
    'package-lock.json',
  ],
});
