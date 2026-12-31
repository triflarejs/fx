---
title: Project layout and files
description: Where files live, how Fx finds them, and how to split a project across files.
---

An Fx project is a folder with a settings file and one or more `.tfx` source files. You can organize the rest however you like.

## A typical project

```text
my-game/
├── fx.yaml              Project settings
├── fx.lock              Locked hashes for vendored extensions (if any)
├── src/
│   ├── main.tfx         Sprites, stage, and scripts
│   └── player.tfx       More source files
├── assets/
│   ├── cat.svg          Costumes and sounds
│   └── meow.wav
├── extensions/
│   └── my-extension.js  Vendored extensions and bundled feature files
├── test/
│   └── score.test.tfx   Tests
├── run/
│   └── main.run.tfx     Headless run entry points
└── build/
    └── my-game.pmp      Build output
```

### What each part is for

| Path          | Purpose                                                                      |
| ------------- | ---------------------------------------------------------------------------- |
| `fx.yaml`     | Project settings. `fx.yml` also works.                                       |
| `src/`        | A convention for source files. Fx doesn't require this folder name.          |
| `assets/`     | A convention for costumes and sounds. Paths are relative to the source file. |
| `extensions/` | The default folder for vendored extension files and feature files.           |
| `fx.lock`     | Hashes that keep vendored extensions from changing without your knowledge.   |
| `test/`       | Test files that match the test pattern.                                      |
| `run/`        | Run entry files that match the run pattern.                                  |
| `build/`      | Output from `fx build` and `fx package`. You usually don't commit it.        |
| `.fx-cache/`  | Build cache created by `fx build`. You usually don't commit it.              |

Fx ignores these folders when it looks for source files: `node_modules`, `build`, `dist`, `coverage`, `.cache`, `.fx-cache`, and any hidden folder or file.

## How Fx finds your project

Fx looks for `fx.yaml`, then `fx.yml`, in the folder you run it from. If it doesn't find one there, it walks up through parent folders until it finds a config file. That means you can run `fx build` from inside `src/` and still use the settings at the project root.

To use a config file with another name, pass it with `-c` or `--config`:

```bash
fx check --config configs/fx.release.yaml
```

Asset paths and include paths are resolved relative to the file that uses them. Extension paths and library paths in the config are resolved relative to the folder that holds the config file.

## Every `.tfx` file is part of the project

When you run a command without a file argument, Fx finds every `.tfx` file in the project, skips test and run files, and combines the rest into one project. Files are processed in sorted path order, so builds stay repeatable.

That gives you freedom to split your project:

```text
src/
├── main.tfx       Stage code and the Cat sprite
├── player.tfx     The Player sprite
└── enemies.tfx    Enemy sprites
```

A few rules apply to every multi-file project:

- **One stage.** Only one file can declare `stage { ... }`. Top-level code from every file belongs to the stage, so you can put stage scripts in any file.
- **Unique sprite names.** Two plain `sprite "Cat"` declarations are an error. Use a [partial sprite](#split-a-sprite-across-files) if you want to spread one sprite across files.
- **Unique global names.** Two stage-level variables, lists, or functions with the same name are an error.
- **Declarations are collected first.** Variables, lists, and functions can be used before their declaration in the file.

> **Tip:** If you pass a single `.tfx` file to a command, such as `fx build src/main.tfx`, Fx treats that file as the source instead of scanning every file. In a multi-file project, run commands from the project folder with no file argument.

## Split a sprite across files

Sometimes one sprite grows too large for one file. Turn on partial sprites:

```bash
fx feature enable partialSprites
```

Then keep one plain `sprite` declaration as the base and add `partial sprite` blocks in other files:

```tfx
// src/cat.tfx — the base sprite
sprite "Cat" {
    costumes: {
        idle: "../assets/cat.svg"
    };
    layer: 1;

    let score = 0;

    when greenFlag {
        motion.goToXY(0, 0);
    }
}
```

```tfx
// src/cat-movement.tfx — extra scripts for the same sprite
partial sprite "Cat" {
    function jump() {
        motion.setY(motion.yPosition() + 20);
    }

    when keyPressed("space") {
        jump();
    }
}
```

Fragments merge into the base sprite: the base comes first, then fragments in build order. Costumes and sounds from the base keep their order, and each fragment adds its own variables, functions, and scripts.

Every sprite should have one plain `sprite` declaration. A sprite made only of partial fragments still builds, but it has no base properties, and the linter warns about it (`FX804`). If `partial sprite` is used while the feature is off, Fx reports an error (`FX803`).

> **Note:** The older `fx.partialSprites: true` config key also works. The canonical place is `fx.features.partialSprites: true`. See [fx.yaml](/configuration/fx-yaml).

## Includes and libraries

Most multi-file projects don't need anything extra: all `.tfx` files are already combined. When you want a file or a reusable library to be pulled in explicitly, use `include`:

```tfx
include "shared/scoreboard.tfx";

sprite "Player" {
    when greenFlag {
        showScore();
    }
}
```

`include "..."` can appear at the top level of a file, outside sprites and the stage. It accepts:

- A path to a `.tfx` file, relative to the file that contains the `include`.
- A path to a folder. Every project source file in that folder is included.
- A library name from `fx.libraries`.

Included files are merged into the same project. Each file is included only once, even if several files include it. An include cycle is an error, and so is an include that cannot be found (`FX712`).

### Declare named libraries

Use `fx.libraries` in `fx.yaml` to give a folder or file a short name. You can write a list:

```yaml
fx:
  libraries:
    - lib/shared
```

Or a mapping when the name should differ from the folder name:

```yaml
fx:
  libraries:
    shared: lib/shared
```

Now any source file can use the name:

```tfx
include "shared";

sprite "Player" {
    when greenFlag {
        showScore();
    }
}
```

A library can also be a folder; then `include "shared"` includes every source file in that folder. A library is loaded as part of the project even without an `include` statement, so `include` is mainly useful for clarity and for code that is shared between projects.

> **Tip:** Keep shared helpers in a folder outside `src/`, such as `lib/shared`, and include it where needed. Assets inside included files are still resolved relative to the file that declares them.

## What to commit

Commit your `fx.yaml`, `.tfx` files, assets, `test/` and `run/` files, vendored extensions, and `fx.lock`. Ignore `build/`, `.fx-cache/`, and other generated output.

Next, learn [how to write Fx code](/language/language-basics).
