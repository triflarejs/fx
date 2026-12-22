---
title: Versions and the launcher
description: Install several Fx versions, pin a version per project, and manage the launcher with fx self.
---

The `fx` command is a small launcher. It picks an Fx version for the current
command, starts that version, and can download new versions for you. On Linux it
detects the C library and uses `linux-x64-musl` or `linux-arm64-musl` on musl
systems such as Alpine.

## Install and list versions

```bash
fx self install 3.0.0 --default
fx self install 3.1.0
fx self list
```

- `--default` makes the version the default for folders without a version pin.
- `--force` installs again even if the version is already present.
- `fx self uninstall 3.1.0` removes an installed version.
- `fx self default` shows the default version; `fx self default 3.1.0` sets it;
  `fx self default --clear` removes it.
- `fx self update` installs the latest release; add `--default` to make it the
  default too.

Only Fx 3 and newer versions are supported by this launcher. Fx 1 and Fx 2
versions are rejected with `FX_E_UNSUPPORTED`.

## Where files are stored

By default the launcher keeps everything in `~/.fx`:

```text
~/.fx/
├── bin/          The fx launcher command
├── versions/     Installed Fx versions
├── downloads/    Downloaded archives
├── locks/        Locks that stop two installs from overlapping
└── config.json   Default version and release URL
```

Set `FX_HOME` to use a different folder:

```bash
FX_HOME="$HOME/tools/fx" fx self list
```

## How the version is chosen

The launcher checks these sources in order. The first one that matches wins:

| Order | Source                                           | Notes                                                                                              |
| ----- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| 1     | `--fx-version <v>` or a leading `+<v>`           | Explicit choice. Installs the version if it is missing. `latest` is allowed.                       |
| 2     | `FX_VERSION` environment variable                | `latest` is allowed, but missing versions are not installed automatically.                         |
| 3     | `fx.version` in the nearest `fx.yaml` / `fx.yml` | Exact version or range; `latest` is not allowed. Missing versions are not installed automatically. |
| 4     | Default version from `fx self default`           | Must already be installed.                                                                         |
| 5     | First-run prompt                                 | Asks whether to install the latest version. In non-interactive use, fails with `FX_E_NO_VERSION`.  |

### Explicit version for one command

```bash
fx --fx-version 3.0.0 build
fx +3.0.0 build
```

The launcher downloads and installs `3.0.0` if needed, then runs `build`.
`--fx-version=latest` or `+latest` uses the latest release.

### Pin a version in a project

Put the version in the project config:

```yaml
fx:
  version: '3.0.0'
```

A range also works:

```yaml
fx:
  version: '^3.0.0'
```

`latest` is not allowed as a project pin (`FX_E_PIN_LATEST`). If the version
matching the pin isn't installed, install it with `fx self install` or use an
explicit `--fx-version` to let the launcher fetch it.

The launcher reads the nearest `fx.yaml` or `fx.yml` from the current folder
upward, so running `fx build` inside `src/` still finds the project pin.

### Pick a version in the shell

```bash
FX_VERSION=3.0.0 fx build
FX_VERSION=latest fx test
```

`FX_VERSION` overrides project pins and the default version, but does not
auto-install a missing version.

## Environment variables

| Variable            | What it does                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `FX_HOME`           | Folder for the launcher store. Default `~/.fx`.                                                             |
| `FX_VERSION`        | Version selector for this command. Overrides the project pin and default.                                   |
| `FX_RELEASE_URL`    | Release manifest URL for this command. Overrides the saved config.                                          |
| `FX_ALLOW_FILE_URL` | Set to `1` to allow a `file:` manifest URL for local testing.                                               |
| `FX_NO_PROMPT`      | Set to `1` to disable the first-run install prompt. With no version selected, fails with `FX_E_NO_VERSION`. |
| `FX_FORCE_LAUNCHER` | Set to `1` so `fx self` runs in the current launcher instead of forwarding to the launcher in `~/.fx/bin`.  |

## Release manifest and verification

The launcher reads a release manifest from `<release-url>/manifest.json` to
find downloads. The default release URL is:

```text
https://github.com/triflarejs/fx/releases/download/manifest
```

To use a mirror or internal release server, set a release URL:

```bash
fx self config get
fx self config set release-url https://releases.example.com/fx
```

The release URL must use HTTPS. HTTP is allowed only for localhost development
servers. `file:` URLs are allowed only when `FX_ALLOW_FILE_URL=1`.

Every release download is checked against the SHA-256 checksum in the manifest
before it is installed. Releases marked yanked are refused.

## Launcher maintenance

- `fx self launcher update` updates the launcher to the latest version.
- `fx self launcher use <version>` switches to another installed launcher.
- `fx self launcher rollback` restores the previous launcher.
- `fx self repair` repairs the store layout and launcher links.

## Launcher error codes

Launcher errors start with `FX_E_`. The most common ones:

| Code                 | Meaning                                                                       |
| -------------------- | ----------------------------------------------------------------------------- |
| `FX_E_NOT_INSTALLED` | The selected version is not installed. Install it or use an explicit version. |
| `FX_E_NO_MATCH`      | No release matches the version or range.                                      |
| `FX_E_NO_VERSION`    | No version could be selected (no pin, no default, and prompting is off).      |
| `FX_E_BAD_VERSION`   | The version string or range is not valid.                                     |
| `FX_E_BAD_PIN`       | `fx.version` in the project config is not valid.                              |
| `FX_E_PIN_LATEST`    | `fx.version` is set to `latest`; use an exact version or range instead.       |
| `FX_E_YANKED`        | The selected release was withdrawn. Pick another version.                     |
| `FX_E_CHECKSUM`      | A downloaded file did not match its checksum. The install was stopped.        |
| `FX_E_MANIFEST`      | The release manifest could not be fetched or was invalid.                     |
| `FX_E_UNSUPPORTED`   | The version or platform is not supported by this launcher.                    |
| `FX_E_LOCKED`        | Another install of the same version is already running.                       |
| `FX_E_NO_ASSET`      | The release has no download for your platform.                                |

See also [Troubleshooting](/reference/troubleshooting).
