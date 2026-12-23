---
title: Installation
description: Install the fx command on Linux, macOS, or Windows.
---

Triflare Fx installs as a single `fx` command. The release binary includes everything it needs, so you do not need Node.js to use Fx.

## Supported platforms

| Platform             | Target             |
| -------------------- | ------------------ |
| Linux (glibc)        | `linux-x64`        |
| Linux (glibc)        | `linux-arm64`      |
| Linux (musl, Alpine) | `linux-x64-musl`   |
| Linux (musl, Alpine) | `linux-arm64-musl` |
| macOS                | `darwin-x64`       |
| macOS                | `darwin-arm64`     |
| Windows              | `win32-x64`        |

Linux binaries need these system libraries:

- `linux-x64`: glibc 2.17 or newer. No extra packages are needed.
- `linux-arm64`: glibc 2.28 or newer, plus `libstdc++` and `libgcc`.
- `linux-x64-musl` and `linux-arm64-musl`: Alpine 3.22 or newer with `libstdc++` installed (`apk add libstdc++`, which also installs `libgcc`). Node.js 26 needs musl 1.2.5 or newer.

The install script picks the musl target on musl systems such as Alpine. The launcher does the same when it downloads a version.

## Install on Linux or macOS

Run the install script:

```bash
curl -fsSL https://raw.githubusercontent.com/triflarejs/fx/latest/install.sh | sh
```

The script finds your platform, downloads the release, checks its SHA-256 checksum, and installs `fx` in `~/.fx/bin`. If the script asks you to add that folder to your `PATH`, do so, then open a new terminal.

To install a specific version or channel, pass it to the script:

```bash
curl -fsSL https://raw.githubusercontent.com/triflarejs/fx/latest/install.sh | sh -s -- 3.0.0
curl -fsSL https://raw.githubusercontent.com/triflarejs/fx/latest/install.sh | sh -s -- dev
```

To keep Fx somewhere else, set `FX_HOME` before you run the script:

```bash
FX_HOME="$HOME/tools/fx" curl -fsSL https://raw.githubusercontent.com/triflarejs/fx/latest/install.sh | sh
```

## Install on Windows or by hand

Triflare Fx is not published to npm. Download the binary for your platform from [GitHub Releases](https://github.com/triflarejs/fx/releases):

- `fx-<version>-linux-x64`
- `fx-<version>-linux-arm64`
- `fx-<version>-linux-x64-musl`
- `fx-<version>-linux-arm64-musl`
- `fx-<version>-darwin-x64`
- `fx-<version>-darwin-arm64`
- `fx-<version>-win32-x64.exe`

On Windows, rename the downloaded file to `fx.exe` and put it in a folder on your `PATH`. On Linux or macOS, make it executable with `chmod +x` and put it on your `PATH` as `fx`.

## Check the install

Open a new terminal and run:

```bash
fx --version
```

You should see the version you installed, such as `3.0.0`. You can also ask for the full command list:

```bash
fx --help
```

> **Tip:** `-v` is short for `--version`. To make a command print more detail, use `--verbose`.

## Install more versions

The `fx` command includes a small launcher that can keep more than one Fx version on your computer. That is useful when different projects need different versions.

```bash
fx self install 3.0.0 --default
fx self list
```

See [Versions and the launcher](/reference/version-manager) for the full guide.

## Build from source

You only need this if you are developing Fx itself. Source builds need Node.js 26.13 or newer.

```bash
npm install
npm run build
node dist/main.js --version
```

The built entry point is `dist/main.js`. Run it with Node in place of `fx`, for example `node dist/main.js check`.

If you have the launcher installed, link the working tree once so `fx` runs your dev build after each rebuild:

```bash
npm run build
fx self link ./dist/main.js --default
```

You can also install shared dev builds from the dev channel with `fx self install dev`, or update to it with `fx self update --channel dev`. See [Versions and the launcher](/reference/version-manager#use-a-local-dev-build-while-coding-fx).

## If something goes wrong

- **`fx: command not found`**: add the folder that holds `fx` to your `PATH`, then open a new terminal. The install script uses `~/.fx/bin`.
- **Wrong platform or chip**: download the binary that matches both your operating system and your processor. Apple Silicon Macs use `darwin-arm64`.
- **`Error loading shared library libstdc++.so.6`** (or `libgcc_s.so.1`) on Alpine: run `apk add libstdc++` and try again.
- **`libatomic.so.1: cannot open shared object file`** on an old release: install `libatomic1` (Debian or Ubuntu), or upgrade to a current release.
- **A version error from the launcher**: see [Troubleshooting](/reference/troubleshooting).

Next, [create your first project](/getting-started/first-project).
