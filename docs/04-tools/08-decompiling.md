---
title: Decompiling projects
description: Turn a .pmp or .sb3 archive into a readable .tfx file, then fix asset paths and rebuild.
---

`fx decompile` reads a PenguinMod `.pmp` archive or a Scratch `.sb3` archive
and writes an Fx source file. It is a starting point for moving an existing
project to text, not a perfect round trip.

## Decompile an archive

```bash
fx decompile game.pmp
```

This writes `game.tfx` next to `game.pmp`. To choose another output path, use
`-o` or `--out`:

```bash
fx decompile game.pmp -o src/game.tfx
```

For a Scratch project:

```bash
fx decompile old-game.sb3 -o src/old-game.tfx
```

## What you get

The output is one `.tfx` file containing:

- The stage, with its costumes, sounds, variables, lists, and scripts.
- Each sprite, with its properties, costumes, sounds, variables, lists,
  functions, and scripts.
- Scripts that use real block calls where Fx knows the block.
- Comments for blocks that Fx doesn't know how to express.

Project settings from the archive, such as the frame rate and stage size, are
written as a comment on the stage. They are not restored into an `fx.yaml`.
Create or edit your config by hand and copy over the settings you need.

## Asset paths need a fix

The decompiler does not extract assets. Costume and sound paths in the
decompiled source use the file names from inside the archive, such as
`"dc28ab...svg"`. Those files don't sit next to your new source file yet.

To rebuild the project:

1. Unpack the original `.pmp` or `.sb3` archive with any zip tool. It contains
   `project.json` and the asset files.
2. Copy the costume and sound files you need into your project, for example
   into `assets/`.
3. Update the `costumes` and `sounds` paths in the `.tfx` file to point to the
   new locations. Paths are relative to the `.tfx` file.

```tfx
costumes: {
    cat: "../assets/dc28ab...svg"
};
```

Using readable names in your asset map is a good time to tidy up:

```tfx
costumes: {
    idle: "../assets/cat-idle.svg"
};
```

## Blocks and features

- **Unsupported blocks** are turned into comments. They won't run. Review the
  comments and replace them by hand.
- **Extension blocks** become normal calls when Fx knows the extension's
  blocks. For a custom extension, add it to your project (see
  [Extensions](/extensions/extensions)) before checking or building.
- **JSON variables** stay JSON text, stored as strings. Some complex JSON
  operations are written as `json.set` or `json.arraySet` expressions. If the
  decompiled code uses `json.*`, enable the json feature with
  `fx feature enable json`.
- **Functions** are rebuilt from PenguinMod custom blocks. Warp and returning
  behavior is kept where possible.

## Suggested workflow

```bash
fx init my-project --template blank
cd my-project
fx decompile ../game.pmp -o src/game.tfx
```

Then:

1. Copy assets from the archive into `assets/` and update the paths in
   `src/game.tfx`.
2. Copy stage size, frame rate, extensions, and other settings into `fx.yaml`.
3. Enable any features the decompiled code needs, such as `json`.
4. Run `fx check` and fix errors one by one.
5. Run `fx build` and open the project in PenguinMod to compare with the
   original.

```bash
fx check
fx build
fx open
```

## Decompile options

| Option               | What it does                                                |
| -------------------- | ----------------------------------------------------------- |
| `input`              | The `.pmp` or `.sb3` archive to read.                       |
| `-o`, `--out <path>` | Write to this output file. Default: input name with `.tfx`. |

## Tips

- Decompile into a fresh folder so you don't overwrite existing source.
- Keep the original archive until the rebuilt project matches it. Comparing
  the two in PenguinMod is the simplest way to catch a missing costume or an
  unsupported block.
- If the archive uses a custom extension, add that extension to the project
  before you run `fx check`.

Next, add blocks from custom extensions with [Extensions](/extensions/extensions).
