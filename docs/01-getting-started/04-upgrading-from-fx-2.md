---
title: Upgrading from Fx 2
description: Convert an older Fx project to the Fx 3 layout and commands.
---

Fx 3 changed the config file layout, the feature commands, and several CLI
options. The `fx migrate` command updates the config file and collects old
extension settings for you.

## Before you migrate

1. Commit your project or make a backup. Migration rewrites files in place.
2. Make sure you are using an Fx 3 binary. The launcher does not support Fx 1
   or Fx 2 projects.
3. Preview the changes with a dry run:

```bash
fx migrate --dry-run
```

When the list looks right, run it for real:

```bash
fx migrate
```

You can also point it at another folder:

```bash
fx migrate examples/demo
```

## What fx migrate changes

| Fx 2 setup                                       | Fx 3 result                                                                                                                                                             |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fx.yml`                                         | Renamed to `fx.yaml`; the old file is removed.                                                                                                                          |
| Top-level `name`, `fps`, `width`, `height`, etc. | Moved under `project:`.                                                                                                                                                 |
| Top-level `vendorDir`                            | Moved to `fx.vendorDir`.                                                                                                                                                |
| Legacy feature keys (such as `fx.tests`)         | Moved under `fx.features`.                                                                                                                                              |
| Top-level `features:` entries                    | Moved under `fx.features`.                                                                                                                                              |
| `fx.version` missing or older                    | Added or updated to the current Fx 3 version.                                                                                                                           |
| `project.extensions`                             | Built-in extension IDs are removed. Custom JS extensions are vendored under the vendor folder and recorded in `fx.lock`. The JSON extension becomes `fx.features.json`. |
| `project.unsandboxed`                            | Kept, and `fx.security.extensions: unsandboxed` is set so trusted extensions keep working.                                                                              |
| `product.yaml` / `product.yml`                   | Removed.                                                                                                                                                                |

Old spelling aliases are also renamed: `interpolate` becomes `interpolation`,
and `hqPen` becomes `hq`.

If two settings conflict, Fx keeps the Fx 3 setting and reports a warning. It
does not guess which one you meant.

## Check the result

After migrating:

```bash
fx check
fx build
```

`fx check` reports anything that needs a hand: a missing asset, an extension
that could not be fetched while migrating, or a config key that no longer
applies.

## Command changes to know

Fx 3 keeps the same core workflow, but a few commands and flags changed from
older versions:

### Features

The command now puts the action before the feature name:

```bash
fx feature list
fx feature enable tests
fx feature disable json
```

The available features are `json`, `partialSprites`, `run`,
`temporaryvariables`, and `tests`.

### Linting

Lint presets and rule overrides now live in `fx.yaml`:

```yaml
fx:
  lint:
    extends: recommended
    rules:
      FX902: off
```

`fx lint` takes a file argument, `-c/--config`, and `--fix`. It does not have
flags for presets or individual rules.

### Packaging

In Fx 3, choose the package target on the command line:

```bash
fx package --target zip
fx package --target html
```

The old `package:` config block is not used by Fx 3 commands. Desktop
packaging targets from older versions are not part of the Fx 3 CLI.

### Decompiling

`fx decompile` writes one `.tfx` source file. It does not extract assets or
fetch extensions. Decompiled costume and sound paths use the archive's asset
file names, so copy the assets next to your source and adjust the paths before
you rebuild. See [Decompiling](/tools/decompiling).

### The stage in sensing blocks

When a block asks for an object, such as `sensing.propertyOf`, use `"_stage_"` for
the stage in Fx 3:

```tfx
looks.say(sensing.propertyOf("backdrop name", "_stage_"));
```

### Checking

`fx check` now finds unknown blocks, undeclared variables, include problems,
and other project errors before a build. It is a good habit to run it first.

## Project settings from old builds

Older `.pmp` files keep some project settings in a comment on the stage. When
you decompile one, those settings appear as a comment in the `.tfx` file. They
are not turned back into `fx.yaml`; copy the settings you need into your config
by hand.

Next, read the [Fx 3 language guide](/language/language-basics) or the
[command reference](/reference/commands).
