<div align="center">

<p><img src="https://github.com/triflarejs/fx/raw/refs/heads/alpha/assets/icon.svg" alt="Triflare Fx" width="96" height="96"></p>

# Triflare Fx 3

![](https://img.shields.io/github/v/release/triflarejs/fx)
![](https://img.shields.io/github/issues/triflarejs/fx)
![](https://img.shields.io/github/issues-pr/triflarejs/fx)
![](https://github.com/triflarejs/fx/actions/workflows/ci.yml/badge.svg)

_Text-based language and toolchain for building PenguinMod projects._

</div>

## Why

PenguinMod projects are hard to edit, review, and test as binary archives. Triflare Fx lets you keep projects as readable `.tfx` source, compile them to `.pmp`, and test them in a headless PenguinMod VM. The launcher and CLI ship as one private binary through GitHub Releases, so a project can pin its Fx version and run offline once installed.

## Features

- **Text sources:** Parse, format, lint, check, and compile `.tfx` projects into `.pmp` archives.
- **Version manager:** Install exact versions or ranges, pin a version in `fx.yaml`, manage defaults, update the launcher, and roll back.
- **Project tools:** Run tests and projects, decompile archives, browse the block catalog, manage components and vendored extensions, and migrate Fx 2 projects.
- **Scriptable output:** `--json` prints newline-delimited JSON events for logs, diagnostics, and summaries.

## Install

### Linux and macOS

Install the latest release with the install script:

```sh
curl -fsSL https://raw.githubusercontent.com/triflarejs/fx/latest/install.sh | sh
```

The script detects your platform, verifies the release SHA-256 checksum, and installs `fx` in `~/.fx/bin`. Set `FX_HOME` to use another install root. Pass a version to install a specific release:

```sh
curl -fsSL https://raw.githubusercontent.com/triflarejs/fx/latest/install.sh | sh -s -- 3.0.0
```

Add `~/.fx/bin` to your `PATH` if the script asks you to.

### Windows and manual install

Triflare Fx is not published to npm. Download the binary for your platform from [GitHub Releases](https://github.com/triflarejs/fx/releases):

- `fx-<version>-linux-x64`
- `fx-<version>-linux-arm64`
- `fx-<version>-darwin-x64`
- `fx-<version>-darwin-arm64`
- `fx-<version>-win32-x64.exe`

Put the binary on your `PATH` as `fx` (`fx.exe` on Windows). For development from source, run `npm install` and `npm run build`; the entry point is `dist/main.js`.

## Usage

```sh
fx init my-game
cd my-game
fx check
fx fmt
fx build
fx test
```

Run `fx --help` for the full command list, or `fx <command> --help` for options. Pass `-c` or `--config` to use another config file. Shell completion is available with `fx completion bash`, `fx completion zsh`, and `fx completion fish`.

With `--json`, each line is one event with a `type` such as `log`, `diagnostic`, or `summary`. Structured details live in the event's `meta` field.

Install or select Fx versions with the launcher:

```sh
fx self install 3.0.0 --default
fx self list
fx --fx-version 3.0.0 check
fx self install dev
fx self link ./dist/main.js --default
```

Pin a project to a version with `fx.version` in `fx.yaml`. The launcher checks, in order: `--fx-version` or `+<version>`, `FX_VERSION`, the project pin, then `config.default`. Only `--fx-version` installs a missing version automatically.

## Compatibility

| Runtime          | Supported                                     |
| ---------------- | --------------------------------------------- |
| Node.js          | v26.13+ for source builds and tests           |
| Release binaries | Linux x64/arm64, macOS x64/arm64, Windows x64 |
| Deno             | Not supported                                 |
| Bun              | Not supported                                 |
| CommonJS         | Not supported                                 |

The project is ESM only. Release binaries embed the Node.js runtime and do not need Node.js installed.

## Part of Triflare

Triflare Fx is part of [Triflare](https://github.com/triflarejs), building TypeScript tools for developers. See the [other products](https://github.com/triflarejs).

## Contributing

1. Fork and clone the repo
2. Install dependencies and run the checks:

   ```sh
   npm install
   npm run check   # lint, format and types
   npm test        # unit and integration tests
   npm run build   # TypeScript build
   ```

3. Open a pull request against `alpha`
