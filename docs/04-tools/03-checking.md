---
title: Checking a project
description: Run fx check to catch errors in source, config, assets, tests, and run files before building.
---

`fx check` is the all-in-one "will this project work?" command. It reads the
project, runs the linter, compiles it without writing a `.pmp`, and parses test
and run files.

```bash
fx check
```

Run it from the project folder with no arguments to check everything.

## Options

| Option           | What it does                                                                       |
| ---------------- | ---------------------------------------------------------------------------------- |
| `input`          | A source file, test file, or project folder to check instead of the whole project. |
| `-c`, `--config` | Use a specific config file.                                                        |
| `--strict`       | Treat lint warnings as failures.                                                   |

## What fx check looks for

- **Config errors:** bad YAML, unknown keys, wrong types, and deprecated keys.
- **Source errors:** syntax errors, unknown blocks, undeclared variables and
  lists, invalid event hats, invalid control flow, and function problems.
- **Project mistakes:** duplicate sprite names, a missing or duplicate stage,
  partial sprite feature problems, and bad `include`/library paths.
- **Assets:** missing costume or sound files (`FX701`), unusual formats
  (`FX702`), and unused files under `assets/` (`FX703`).
- **Extensions:** unavailable or unloadable extensions, missing feature
  extension files, and stale vendored hashes.
- **Tests and run files:** test and run files must parse and follow their file
  rules, even though `fx check` doesn't execute them.

`fx check` reports errors and warnings with file, line, and column numbers:

```text
src/main.tfx:14:9  error FX201: Unknown variable "scroe"
src/main.tfx:21:5  warning FX902: Script has more than 60 statements
```

## Exit codes

| Code | Meaning                                                                     |
| ---- | --------------------------------------------------------------------------- |
| `0`  | Everything passed.                                                          |
| `1`  | The check found errors, or found warnings when `--strict` is on.            |
| `2`  | A usage, config, or setup problem stopped the check before it could finish. |

## Checking a single file

Passing a file checks only that file as source:

```bash
fx check src/main.tfx
```

In a multi-file project, most checks need the whole project: variables and
sprites may be declared in other files. Run `fx check` with no file argument
unless you specifically want to check one file on its own.

## fx check vs fx lint vs fx test

| Command    | What it does                                                      |
| ---------- | ----------------------------------------------------------------- |
| `fx lint`  | Style and bug patterns; fast; can auto-fix missing declarations.  |
| `fx check` | Lint plus full compile and test/run file parsing; writes nothing. |
| `fx test`  | Actually runs your tests in a headless PenguinMod VM.             |
| `fx build` | Compiles and writes a `.pmp` archive.                             |

A good habit: run `fx check` while you edit, `fx test` before you commit, and
`fx build` when you want to play in the editor.

## Use in CI

```bash
fx check --strict
fx test
fx build
```

If either step fails, the command exits non-zero and stops your CI job.

Next, write tests that check your game's behavior with [testing](/tools/testing).
