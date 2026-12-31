---
title: Building and packaging
description: Compile your project to a .pmp archive and share it as a zip or a download page.
---

`fx build` turns your project into a `.pmp` archive. `fx package` wraps that archive for sharing.

## Build a project

From the project folder:

```bash
fx build
```

By default, Fx writes `build/<slug>.pmp`, where `<slug>` comes from your project name. For a project named "My Game", the output is `build/my-game.pmp`.

The build summary shows the sources it read, the number of targets (sprites and the stage), the block count, assets, extensions, and any warnings.

### Build options

| Option                  | What it does                                                       |
| ----------------------- | ------------------------------------------------------------------ |
| `input`                 | Source file or project directory. Defaults to the current project. |
| `-c`, `--config <path>` | Use a specific config file.                                        |
| `-o`, `--out <path>`    | Write the archive to this path instead of the default.             |
| `--no-cache`            | Ignore the build cache and do not write cache entries.             |
| `--timings`             | Show compile stage timings.                                        |

```bash
fx build -o build/release.pmp
fx build --no-cache
fx build --timings
```

### Build cache and timings

Fx keeps a per-file and per-target build cache under `.fx-cache/` in the project root. Repeat builds skip unchanged files and targets, and only recompile targets whose dependencies changed. Ignore or delete `.fx-cache/` at any time; the next build recreates it.

Use `--no-cache` for one clean build without reading or writing the cache. Use `--timings` to print per-stage durations and include the `timings` data in `--json` summaries. `fx dev` keeps its cache in memory while the preview server runs.

### Building one file vs the whole project

- **No file argument:** Fx gathers every source file in the project and builds them together. Use this for multi-file projects.
- **A `.tfx` file argument:** Fx treats only that file as the source. Other project files are ignored unless they are included. The default output is `<file>.pmp` next to the source file, for example `src/main.pmp` for `src/main.tfx`.
- **A folder argument:** Fx uses that folder as the project directory.

Frequent pattern:

```bash
fx check
fx build
fx open
```

`fx check` catches errors without writing files. `fx build` creates the archive. `fx open` loads the archive in the PenguinMod editor.

## Build warnings

Build warnings use the code `W_BUILD`. A warning does not stop the build; the `.pmp` is still written. Read the warning and decide if you need to fix it. Common warnings are about unusual asset formats, partial sprites without a base, or extensions that need extra trust.

If there is an error, the build stops and exits with code 1.

## Package for sharing

`fx package` builds your project and writes a shareable file:

```bash
fx package
```

By default, the target is `zip`. Choose another target with `--target`:

| Target | Output              | Best for                                                               |
| ------ | ------------------- | ---------------------------------------------------------------------- |
| `zip`  | `build/<name>.zip`  | Sending a project to someone. The zip holds `<name>.pmp` and a README. |
| `html` | `build/<name>.html` | A shareable page with a download link built into the page.             |
| `none` | Nothing written     | Validating or building without creating a package.                     |

```bash
fx package --target zip
fx package --target html
fx package --target none
```

### Package options

| Option                  | What it does                                                |
| ----------------------- | ----------------------------------------------------------- |
| `input`                 | Source file, project folder, or an existing `.pmp` archive. |
| `-c`, `--config <path>` | Use a specific config file when building from source.       |
| `-o`, `--out <path>`    | Write the package to this path instead of the default.      |
| `--target <target>`     | Packaging target: `zip` (default), `html`, or `none`.       |
| `--no-cache`            | Ignore the build cache when building from source.           |
| `--timings`             | Show compile stage timings when building from source.       |

The package name comes from the project slug, or from the archive name when you pass an existing `.pmp`:

```bash
fx package build/my-game.pmp -o dist/game.zip
```

Passing an existing `.pmp` skips the build step, so you can package a archive you already built or received.

> **Note:** The `package:` section used by older Fx versions is ignored by the Fx 3 CLI. Use the `fx package` flags above.

## What ends up in the .pmp?

The `.pmp` archive contains the compiled PenguinMod project and the assets it uses: costumes, sounds, vendored extension files, and feature extension files. To load it, open it in the PenguinMod editor, or use `fx open` while you are working.

## A simple release flow

```bash
fx check --strict
fx test
fx build
fx package --target zip
```

Keep `build/` and `.fx-cache/` out of version control; commit your source, config, assets, tests, and `fx.lock` instead.

Next, bring existing projects into Fx with [Decompiling](/tools/decompiling).
