---
title: Working with sprite archives
description: List, add, build, and remove sprites with fx sprite.
---

`fx sprite` helps when you want to reuse a sprite from another project or pull
one sprite out of your project into its own archive.

```bash
fx sprite list
fx sprite add robot.pms
fx sprite build Cat
fx sprite remove Cat
```

## Actions

| Action   | What it does                                                                                                            |
| -------- | ----------------------------------------------------------------------------------------------------------------------- |
| `list`   | Finds `sprite "Name"` declarations in your project source and prints their names and files. This is the default action. |
| `add`    | Adds a sprite from an archive: decompiles it, copies its files into `assets/`, and writes a source file under `src/`.   |
| `build`  | Builds your project and writes one sprite (plus the stage) to a `.pms` archive.                                         |
| `remove` | Deletes the source file of a sprite if that file contains only that sprite.                                             |

Options:

| Option               | Applies to | What it does                                      |
| -------------------- | ---------- | ------------------------------------------------- |
| `-c`, `--config`     | all        | Use a specific config file.                       |
| `--name <name>`      | `add`      | Override the sprite name for the new source file. |
| `-o`, `--out <path>` | `build`    | Write the sprite archive to this path.            |
| `--force`            | `add`      | Overwrite an existing source file.                |

## List sprites

```bash
fx sprite list
```

This scans your `.tfx` source files for `sprite "Name"` and prints a table of
names and files. It is a quick way to see which file declares which sprite.

## Add a sprite from an archive

```bash
fx sprite add robot.pms
fx sprite add robot.pms --name Robot
```

`fx sprite add`:

1. Reads the `.pms`, `.sb3`, or `.pmp` archive and decompiles it.
2. Copies every file in the archive except `project.json` into `assets/`,
   keeping the archive's folder structure.
3. Writes the decompiled source to `src/<slug>.tfx`. The sprite name comes from
   `--name`, then from the first sprite in the archive, then from the archive
   file name.
4. Refuses to overwrite an existing source file unless you pass `--force`.

> **Important:** Review the new file before you check or build. `fx sprite add`
> copies assets into `assets/`, but the decompiled source keeps the asset names
> from inside the archive. You usually need to update the `costumes` and `sounds`
> paths to point at `../assets/...`. Also, if the archive contains a stage, the
> decompiled source can include that stage too; trim what you don't want.

A quick check after adding:

```bash
fx check
```

Fix any missing asset errors (`FX701`) by adjusting the paths in the new sprite
file to match the files in `assets/`.

## Build a sprite archive

```bash
fx sprite build Cat
```

This builds your project and writes `build/cat.pms`. The archive contains a
`project.json` with the stage and the chosen sprite, plus the project's assets.

Choose another output path with `-o`:

```bash
fx sprite build Cat -o exports/cat.pms
```

If no sprite has that name, Fx lists the sprites that are available.

## Remove a sprite

```bash
fx sprite remove Cat
```

`fx sprite remove` deletes the source file or files that declare the sprite, but
only when every one of them contains nothing else: no stage, no top-level
items, and no other sprites in the same file.

If the file also holds other code, Fx stops and asks you to remove the sprite
block by hand (`E_SPRITE_SHARED_FILE`). That keeps you from losing other sprites
or stage scripts by accident. `remove` does not delete costume or sound files
from `assets/`.

## A sprite workflow

1. Export a sprite from another project with `fx sprite build Cat`.
2. Copy `build/cat.pms` into your new project.
3. Run `fx sprite add cat.pms`.
4. Fix the asset paths in `src/cat.tfx` if needed.
5. Run `fx check` and `fx build`.

Next, adjust project settings in [fx.yaml](/configuration/fx-yaml).
