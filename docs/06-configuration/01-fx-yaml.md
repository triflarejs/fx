---
title: Project configuration
description: Reference for fx.yaml, including project settings, features, lint, libraries, vendor entries, and security.
---

Every Fx project has one config file: `fx.yaml` (or `fx.yml`). It holds project
settings, extension settings, lint rules, and optional features. Fx looks for
`fx.yaml` first, then `fx.yml`.

## A complete example

```yaml
project:
  name: My Game
  fps: 60
  width: 480
  height: 360
  turbo: false
  interpolation: true
  hq: false
  runtime:
    miscLimits: true

fx:
  version: '3.0.0'
  vendorDir: extensions
  features:
    partialSprites: true
    json: './extensions/fx-json.js'
  security:
    network: false
    filesystem: false
    extensions: sandboxed
  lint:
    extends: recommended
    rules:
      FX902: off
  libraries:
    - lib/shared

vendor:
  myExtension:
    url: https://example.com/my-extension.js
    file: extensions/myExtension.js
    unsandboxed: false
```

A small project usually only needs the `project` and `fx.version` sections.
`fx init` creates a minimal config for you.

## Where config lives and how it is found

- Run commands from anywhere inside the project. Fx looks for `fx.yaml` or
  `fx.yml` in the current folder and then in parent folders.
- Pass `-c` or `--config <path>` to use a specific file. An explicit path that
  doesn't exist is an error.
- The folder that holds the config file is the project root. Relative paths in
  the config are resolved from there.

## project

The `project` section sets PenguinMod project settings.

| Key                 | Default                       | What it does                                                                               |
| ------------------- | ----------------------------- | ------------------------------------------------------------------------------------------ |
| `name`              | folder name / product default | The project name. `fx init` uses the folder name.                                          |
| `fps` / `framerate` | `30`                          | Frames per second for the project. `fps` is the usual spelling.                            |
| `width`             | `480`                         | Stage width in pixels.                                                                     |
| `height`            | `360`                         | Stage height in pixels.                                                                    |
| `turbo`             | `false`                       | Runs scripts as fast as possible when true.                                                |
| `interpolation`     | `false`                       | Smooths motion between frames when true. `interpolate` is an old alias.                    |
| `hq`                | `false`                       | Turns on high-quality pen rendering. `hqPen` is an old alias.                              |
| `runtime`           | `{}`                          | Extra PenguinMod runtime settings. Advanced; leave empty unless you know the key you need. |
| `extensions`        | `[]`                          | Legacy list of extension IDs/URLs. Prefer `vendor:` and `fx.features`.                     |
| `unsandboxed`       | `[]`                          | Extension IDs allowed to run unsandboxed. See [Security](/configuration/security).         |

The generated `fx init` project uses `fps: 60` and `interpolation: true` for
smoother motion. Those are project choices, not global defaults.

## fx

The `fx` section holds settings for Fx itself.

| Key         | Default         | What it does                                                                                |
| ----------- | --------------- | ------------------------------------------------------------------------------------------- |
| `version`   | —               | The Fx version the project expects, such as `"3.0.0"`.                                      |
| `vendorDir` | `extensions`    | Folder for vendored extension files and new extension downloads.                            |
| `features`  | `{}`            | Optional features. See [Features](/extensions/features).                                    |
| `security`  | strict defaults | Network, filesystem, and extension trust settings. See [Security](/configuration/security). |
| `lint`      | `recommended`   | Lint preset and per-rule levels. See [Linting](/tools/linting).                             |
| `libraries` | `[]`            | Named libraries or paths for `include`. See below.                                          |

### fx.version

`fx.version` lets the launcher pick an Fx version for a project. You can write
an exact version such as `"3.0.0"`, a range, or a full version string. The
launcher reads the nearest config file to find the pin. See
[Versions and the launcher](/reference/version-manager).

### fx.lint

```yaml
fx:
  lint:
    extends: strict
    rules:
      FX902: warn
      FX908: off
```

- `extends`: `minimal`, `recommended` (default), `strict`, or `all`.
- `rules`: a mapping from rule ID to `error`, `warn`/`warning`, or
  `off`/`none`.

Unknown presets, unknown rule IDs, and unknown keys are rejected.

### fx.libraries

Declare reusable libraries for `include "name";`:

```yaml
fx:
  libraries:
    - lib/shared
    shared: lib/shared-v2
```

- A list uses the folder or file name as the library name.
- A mapping gives each library an explicit name.

A library path can be a file or a folder. Paths are resolved relative to the
config file's folder. Libraries are also loaded automatically as part of the
project. See [Project layout and files](/getting-started/project-layout#includes-and-libraries).

### fx.features

Turn features on and set their options:

```yaml
fx:
  features:
    json: './extensions/fx-json.js'
    temporaryvariables: true
    partialSprites: true
    tests:
      enabled: true
      timeout: 2000
    run:
      enabled: true
      seed: 42
```

| Feature              | Value forms                                                   |
| -------------------- | ------------------------------------------------------------- |
| `json`               | `true`, a path to the extension file, or `{ file: "<path>" }` |
| `temporaryvariables` | `true`, a path to the extension file, or `{ file: "<path>" }` |
| `partialSprites`     | `true`, `false`, or `{ enabled }`                             |
| `tests`              | `true`, `false`, or a mapping of test settings                |
| `run`                | `true`, `false`, or a mapping of run settings                 |

See [Features](/extensions/features) for what each feature does and its
settings.

## vendor

`vendor` lists project extensions and where their files live:

```yaml
vendor:
  myExtension:
    url: https://example.com/my-extension.js
    file: extensions/myExtension.js
  localTools: ./tools/local.js
```

A vendor entry can be a string (source path or URL) or a mapping with `url`,
`source`, `path`, `file`, `unsandboxed`, and `volatile`. See
[Vendoring extensions](/extensions/vendoring) for all keys.

## Legacy and deprecated keys

Fx 3 still reads some older config shapes so existing projects keep working:

- `fx.yml` is read when `fx.yaml` is missing.
- `interpolation` accepts `interpolate`; `hq` accepts `hqPen`; `fps` accepts
  `framerate`.
- `fx.tests`, `fx.run`, and `fx.partialSprites` still work when the matching
  key is missing from `fx.features`.
- Top-level `features` and `vendorDir` are still read.
- `project.extensions` is a legacy list of extensions.

Unknown keys produce a warning (`FX710`), and deprecated keys produce a warning
(`FX711`). Run `fx migrate` to rewrite an older config into the current layout.

> **Note:** A `package:` block from older Fx versions is ignored by the Fx 3
> CLI. Use the `fx package` command flags instead.

Next, review [Security settings](/configuration/security).
