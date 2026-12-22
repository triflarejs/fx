---
title: Features
description: Turn project features on and off and configure them in fx.yaml.
---

Features are optional parts of Fx that change what your project can use. Some
are built into the language; some come with extension files that live in your
project.

## Manage features

```bash
fx feature list
fx feature enable json
fx feature disable json
fx feature update json
```

| Action    | What it does                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------- |
| `list`    | Shows each feature and whether it is enabled. This is the default action.                                           |
| `enable`  | Turns a feature on and writes its settings to `fx.yaml`. For extension features, also writes its extension file.    |
| `disable` | Turns a feature off. It does not delete extension files from your project.                                          |
| `update`  | Refreshes a feature's configuration shape or extension file. Core features report that they are already up to date. |
| `migrate` | Moves old feature settings into the current `fx.features` layout.                                                   |

Options:

| Option           | What it does                                                             |
| ---------------- | ------------------------------------------------------------------------ |
| `-c`, `--config` | Use a specific config file.                                              |
| `--dry-run`      | For `update` and `migrate`, report what would change without writing it. |

You can also run `fx migrate` to migrate all config at once.

## The five features

| Feature              | Kind      | What it adds                                                      | Docs                                                                          |
| -------------------- | --------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `json`               | Extension | Objects, arrays, `null`, dot/bracket access, and `json.*` blocks. | [JSON values](/language/json)                                                 |
| `temporaryvariables` | Extension | `thread let` / `runtime let` and `$` / `$$` temporary variables.  | [Temporary variables](/language/temporary-variables)                          |
| `partialSprites`     | Core      | `partial sprite` blocks to split one sprite across files.         | [Project layout](/getting-started/project-layout#split-a-sprite-across-files) |
| `tests`              | Core      | Test settings in `fx.yaml` for `fx test`.                         | [Testing](/tools/testing)                                                     |
| `run`                | Core      | Run settings in `fx.yaml` for `fx run`.                           | [Running](/tools/running)                                                     |

### Extension features: json and temporaryvariables

These features write a JavaScript extension file into your project and load it
through `fx.features`:

```yaml
fx:
  features:
    json: './extensions/fx-json.js'
    temporaryvariables: './extensions/fx-tempvars.js'
```

When you run `fx feature enable json`, Fx writes
`extensions/fx-json.js` and sets the config entry. The config value can be:

- `true` — enable the feature with the default file in your vendor folder
  (`extensions/fx-json.js` or `extensions/fx-tempvars.js`).
- A string path — enable it and use that extension file.
- A mapping with `file` — enable it and use that extension file path.

Keep the generated `fx-json.js` and `fx-tempvars.js` files in your project and
commit them. If you set one of these features to `true` before the extension
file exists (for example, by editing `fx.yaml` by hand), run
`fx feature update json` or `fx feature update temporaryvariables` to write the
file.

### Core features: partialSprites, tests, run

These features are part of Fx itself. They can be turned on with `true` or a
mapping that includes `enabled` and extra settings.

```yaml
fx:
  features:
    partialSprites: true
    tests:
      enabled: true
      pattern: 'test/**/*.test.tfx'
      seed: 12345
      timeout: 1000
      ticksPerSecond: 30
      failOnRuntimeError: true
      slow: false
    run:
      enabled: true
      pattern: 'run/**/*.run.tfx'
      seed: 12345
      timeout: 5000
      ticksPerSecond: 30
      failOnRuntimeError: true
```

Notes:

- **partialSprites** changes how sprites are merged, so turn it on before you
  use `partial sprite` in any file. Without it, partial sprites are an error
  (`FX803`).
- **Running tests and runs doesn't require enabling `tests` or `run`.** You can
  write `test/` and `run/` files and call `fx test` or `fx run` in a fresh
  project. Enable the feature when you want to store non-default settings in
  `fx.yaml`.
- Enabling `tests` or `run` with `fx feature enable` writes a basic config
  entry; edit it to add custom settings.

## Legacy feature settings

Older projects sometimes set features directly under `fx`, such as
`fx.tests`, `fx.run`, or `fx.partialSprites`. Fx still reads those keys when the
matching key is missing from `fx.features`, so old projects keep working.
`fx feature migrate` (or `fx migrate`) moves them to `fx.features`.

New projects should always use `fx.features`.

## Feature file updates

If you upgrade Fx and a feature extension file is older than the Fx version you
use, run:

```bash
fx feature update json
fx feature update temporaryvariables
```

This refreshes the extension file from the Fx core. Check the diff before you
commit it. `fx feature update` on `partialSprites`, `tests`, or `run` tells you
they are already up to date.

Next, manage sprite archives with [fx sprite](/extensions/sprites).
