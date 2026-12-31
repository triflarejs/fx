---
title: Command reference
description: Every Triflare Fx command, alias, option, default, and exit code.
---

Run `fx --help` for a short overview, or `fx <command> --help` for the options of one command.

```bash
fx --help
fx build --help
```

## Global options

These options work before or after the command name.

| Option            | What it does                                             |
| ----------------- | -------------------------------------------------------- |
| `-h`, `--help`    | Show help.                                               |
| `-v`, `--version` | Show the Fx version. `-v` is not "verbose".              |
| `--json`          | Print machine-readable JSON events, one object per line. |
| `--quiet`         | Show less output.                                        |
| `--no-color`      | Turn off terminal colors.                                |
| `--verbose`       | Show more detail.                                        |

## Exit codes

| Code  | Meaning                                                                            |
| ----- | ---------------------------------------------------------------------------------- |
| `0`   | Success.                                                                           |
| `1`   | Failure: a check error, failed build, failed test, failed run, or runtime problem. |
| `2`   | Usage, config, or setup error.                                                     |
| `130` | Cancelled by the user, usually with `Ctrl+C`.                                      |

## Commands at a glance

| Command               | Alias      | What it does                                                    |
| --------------------- | ---------- | --------------------------------------------------------------- |
| `init [directory]`    | `i`        | Create a new project.                                           |
| `dev [input]`         | —          | Build, serve, and rebuild on changes.                           |
| `build [input]`       | `b`        | Compile the project into a `.pmp` archive.                      |
| `check [input]`       | `c`        | Lint, compile, and parse test/run files without writing output. |
| `lint [input]`        | —          | Check lint rules; optionally auto-fix.                          |
| `fmt [input]`         | `format`   | Format source files.                                            |
| `test [files...]`     | —          | Run tests in a headless VM.                                     |
| `run [files...]`      | —          | Run the `main` entry point of run files.                        |
| `open [input]`        | `o`        | Build once and open in the PenguinMod editor.                   |
| `package [input]`     | `pack`     | Create a shareable zip or HTML page.                            |
| `decompile <archive>` | —          | Convert a `.pmp` or `.sb3` archive into a `.tfx` file.          |
| `catalog [query]`     | `blocks`   | Search core blocks and your project's extension blocks.         |
| `vendor [action]`     | —          | Manage vendored extensions.                                     |
| `sprite [action]`     | —          | List, add, build, or remove sprites.                            |
| `feature [action]`    | `features` | List, enable, disable, update, or migrate features.             |
| `migrate [dir]`       | —          | Upgrade a project's config to Fx 3.                             |
| `completion <shell>`  | —          | Print a shell completion script.                                |
| `self <command>`      | —          | Manage installed Fx versions and the launcher.                  |

`-c`, `--config <path>` is available on every project command (`dev`, `build`, `check`, `lint`, `fmt`, `test`, `run`, `open`, `package`, `catalog`, `vendor`, `sprite`, `feature`). Use it to point at a config file outside the current folder.

## init

Create a project folder with a config, starter source, and assets.

```bash
fx init [directory]
```

| Option                    | Default   | What it does                         |
| ------------------------- | --------- | ------------------------------------ |
| `-f`, `--force`           | off       | Overwrite existing files.            |
| `--name <name>`           | folder    | Project name.                        |
| `--template <name>`       | `cat`     | Starter: `cat`, `empty`, or `blank`. |
| `--size <width>x<height>` | `480x360` | Stage size.                          |

See [Your first project](/getting-started/first-project).

## dev

Build, serve, and watch your project for the editor.

```bash
fx dev [input]
```

| Option                  | Default     | What it does                                           |
| ----------------------- | ----------- | ------------------------------------------------------ |
| `-c`, `--config <path>` | auto        | Config file.                                           |
| `-p`, `--port <number>` | `3000`      | Starting port. Auto-tries the next 20 ports when busy. |
| `--host <address>`      | `127.0.0.1` | Address to listen on.                                  |
| `--lan`                 | off         | Listen on `0.0.0.0` for your local network.            |
| `--strict-port`         | off         | Fail if the port is busy instead of trying another.    |
| `--open`                | on          | Open the editor in a browser.                          |
| `--no-open`             | off         | Don't open a browser; print the link.                  |
| `--no-cache`            | off         | Ignore the build cache; disable the in-memory cache.   |
| `--timings`             | off         | Show compile stage timings.                            |

See [Previewing in the editor](/tools/previewing).

## build

Compile the project to a `.pmp` archive.

```bash
fx build [input]
```

| Option                  | Default            | What it does                                                    |
| ----------------------- | ------------------ | --------------------------------------------------------------- |
| `-c`, `--config <path>` | auto               | Config file.                                                    |
| `-o`, `--out <path>`    | `build/<slug>.pmp` | Output file. A `.tfx` input defaults to `<file>.pmp` beside it. |
| `--no-cache`            | off                | Ignore `.fx-cache/` and do not write cache entries.             |
| `--timings`             | off                | Show compile stage timings and include them in `--json`.        |

See [Building and packaging](/tools/building-and-packaging).

## check

Lint, compile, and parse test and run files without writing a `.pmp`.

```bash
fx check [input]
```

| Option                  | Default | What it does                |
| ----------------------- | ------- | --------------------------- |
| `-c`, `--config <path>` | auto    | Config file.                |
| `--strict`              | off     | Treat warnings as failures. |

See [Checking a project](/tools/checking).

## lint

Check lint rules on source files.

```bash
fx lint [input]
```

| Option                  | Default | What it does                                   |
| ----------------------- | ------- | ---------------------------------------------- |
| `-c`, `--config <path>` | auto    | Config file.                                   |
| `--fix`                 | off     | Insert missing `let` declarations for `FX204`. |

Lint presets and rule levels are configured in `fx.yaml` under `fx.lint`; see [Linting](/tools/linting).

## fmt

Format `.tfx` files.

```bash
fx fmt [input]
```

| Option                  | Default | What it does                                              |
| ----------------------- | ------- | --------------------------------------------------------- |
| `-c`, `--config <path>` | auto    | Config file.                                              |
| `--check`               | off     | Exit 1 if files need formatting; write nothing.           |
| `--stdin`               | off     | Read from standard input, write formatted code to output. |
| `--stdout`              | off     | Print formatted code for one file; needs one file input.  |

`--stdout` needs one file argument and can't be combined with `--check`. With no input, all `.tfx` files in the project are formatted, including test and run files. Alias: `fx format`.

See [Formatting](/tools/formatting).

## test

Run tests in a headless PenguinMod VM.

```bash
fx test [files...]
```

| Option                        | Default | What it does                                              |
| ----------------------------- | ------- | --------------------------------------------------------- |
| `-c`, `--config <path>`       | auto    | Config file.                                              |
| `-t`, `--filter <text>`       | none    | Run tests whose name or file contains the text.           |
| `--timeout <ms>`              | `1000`  | Per-test timeout in milliseconds.                         |
| `--seed <number>`             | `12345` | Seed for random numbers and generators.                   |
| `--ticks-per-second <number>` | `30`    | Frames per second of simulated time.                      |
| `--slow`                      | off     | Run asynchronously for async extensions.                  |
| `--allow-project-extensions`  | off     | Trust this project's unsandboxed extensions for this run. |
| `--allow-external-io`         | off     | Allow network access during tests.                        |

Tests live in `test/**/*.test.tfx` by default. Settings can also be stored under `fx.features.tests`. See [Testing](/tools/testing).

## run

Run the `main` function of run files headlessly.

```bash
fx run [files...]
```

| Option                        | Default | What it does                                              |
| ----------------------------- | ------- | --------------------------------------------------------- |
| `-c`, `--config <path>`       | auto    | Config file.                                              |
| `--timeout <ms>`              | `5000`  | Wall-clock limit for the whole run, in milliseconds.      |
| `--seed <number>`             | `12345` | Seed for random numbers.                                  |
| `--ticks-per-second <number>` | `30`    | Frames per second of simulated time.                      |
| `--allow-project-extensions`  | off     | Trust this project's unsandboxed extensions for this run. |
| `--allow-external-io`         | off     | Allow network access during the run.                      |

Run files live in `run/**/*.run.tfx` by default. See [Running a project headlessly](/tools/running).

## open

Build once, serve locally, and open the project in the PenguinMod editor.

```bash
fx open [input]
```

Takes the same server options as `dev`: `-c`, `-p/--port`, `--host`, `--lan`, `--strict-port`, `--open`, and `--no-open`. Input can be a project folder or source file; `.pmp` archives are rejected. Alias: `o`.

See [Previewing in the editor](/tools/previewing).

## package

Build and package a project for sharing.

```bash
fx package [input]
```

| Option                  | Default | What it does                           |
| ----------------------- | ------- | -------------------------------------- |
| `-c`, `--config <path>` | auto    | Config file when building from source. |
| `-o`, `--out <path>`    | varies  | Output path.                           |
| `--target <target>`     | `zip`   | `zip`, `html`, or `none`.              |
| `--no-cache`            | off     | Ignore the build cache.                |
| `--timings`             | off     | Show compile stage timings.            |

- `zip`: `build/<name>.zip` with `<name>.pmp` and a README.
- `html`: `build/<name>.html` with a download link.
- `none`: validates/builds and writes no package.

Input can be a source, a project folder, or an existing `.pmp` archive. Alias: `pack`. See [Building and packaging](/tools/building-and-packaging).

## decompile

Convert a `.pmp` or `.sb3` archive to a `.tfx` file.

```bash
fx decompile <input> [-o <output>]
```

| Option               | Default                | What it does        |
| -------------------- | ---------------------- | ------------------- |
| `-o`, `--out <path>` | input name with `.tfx` | Output source file. |

See [Decompiling projects](/tools/decompiling).

## catalog

Search core blocks and extensions declared by your project.

```bash
fx catalog [query] [--kind <kind>] [--all]
```

| Option                  | What it does                                            |
| ----------------------- | ------------------------------------------------------- |
| `query`                 | Text to match in block names.                           |
| `--kind <kind>`         | Filter to `command`, `reporter`, `boolean`, or `hat`.   |
| `-c`, `--config <path>` | Config file.                                            |
| `--all`                 | Include blocks from every bundled PenguinMod extension. |

By default, extension blocks appear only for extensions in your project's `vendor:` entries and enabled feature extensions. Alias: `blocks`. `--json` prints the results as JSON. See [Calling blocks](/blocks/calling-blocks).

## vendor

Manage vendored extensions.

```bash
fx vendor [action] [source]
```

Actions: `list` (default), `add`, `install`, `update`, `outdated`, `verify`, `remove`, `migrate`.

| Option           | Applies to          | What it does                          |
| ---------------- | ------------------- | ------------------------------------- |
| `-c`, `--config` | all                 | Config file.                          |
| `--name <name>`  | `add`               | Extension name.                       |
| `--force`        | `add`               | Overwrite an existing file.           |
| `--dry-run`      | `install`, `update` | Report changes without writing files. |

See [Vendoring extensions](/extensions/vendoring).

## sprite

Work with sprite declarations and archives.

```bash
fx sprite [action] [value]
```

Actions: `list` (default), `add`, `build`, `remove`.

| Option               | Applies to | What it does                       |
| -------------------- | ---------- | ---------------------------------- |
| `-c`, `--config`     | all        | Config file.                       |
| `--name <name>`      | `add`      | Override the sprite name.          |
| `-o`, `--out <path>` | `build`    | Output `.pms` archive path.        |
| `--force`            | `add`      | Overwrite an existing source file. |
| `--no-cache`         | `build`    | Ignore the build cache.            |
| `--timings`          | `build`    | Show compile stage timings.        |

See [Working with sprite archives](/extensions/sprites).

## feature

Manage optional features.

```bash
fx feature [action] [name]
```

Actions: `list` (default), `enable`, `disable`, `update`, `migrate`.

| Option           | Applies to          | What it does                    |
| ---------------- | ------------------- | ------------------------------- |
| `-c`, `--config` | all                 | Config file.                    |
| `--dry-run`      | `update`, `migrate` | Report changes without writing. |

Features: `json`, `partialSprites`, `run`, `temporaryvariables`, `tests`. See [Features](/extensions/features).

## migrate

Upgrade a project's config to the Fx 3 layout.

```bash
fx migrate [dir]
```

| Option      | What it does                                  |
| ----------- | --------------------------------------------- |
| `--dry-run` | Show planned changes without modifying files. |

Runs in the current folder or the given directory. See [Upgrading from Fx 2](/getting-started/upgrading-from-fx-2).

## completion

Print a shell completion script.

```bash
fx completion bash
fx completion zsh
fx completion fish
```

Examples for loading the script:

```bash
fx completion bash >> ~/.bashrc
fx completion zsh > ~/.zfunc/_fx
fx completion fish > ~/.config/fish/completions/fx.fish
```

## self

Manage installed versions and the launcher.

| Command                                           | What it does                                   |
| ------------------------------------------------- | ---------------------------------------------- |
| `fx self install [version] [--default] [--force]` | Download and install a version or channel.     |
| `fx self install --dev [path] [--default]`        | Copy and install a local dev build.            |
| `fx self link [path] [--default]`                 | Link a local dev build for live rebuilds.      |
| `fx self uninstall <version>`                     | Remove an installed version.                   |
| `fx self list`                                    | List installed versions.                       |
| `fx self default [version] [--clear]`             | Show or set the default version.               |
| `fx self update [--default] [--channel <c>]`      | Install the latest version or a channel.       |
| `fx self launcher update`                         | Update the launcher.                           |
| `fx self launcher use <version>`                  | Switch to an installed launcher version.       |
| `fx self launcher rollback`                       | Restore the previous launcher.                 |
| `fx self repair`                                  | Repair the installed store and launcher links. |
| `fx self config get`                              | Show the release manifest URL.                 |
| `fx self config set release-url <url>`            | Set a custom release manifest URL.             |

See [Versions and the launcher](/reference/version-manager).
