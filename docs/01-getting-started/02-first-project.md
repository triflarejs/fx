---
title: Your first project
description: Create a project, build it, and preview it in PenguinMod.
---

This page walks you through a new Fx project from start to finish.

## 1. Create a project

Pick a name for your folder and run:

```bash
fx init my-game
cd my-game
```

`fx init` creates a small starter project:

```text
my-game/
├── fx.yaml
├── src/
│   └── main.tfx
└── assets/
    └── cat.svg
```

- `fx.yaml` holds project settings, such as the name, stage size, and frame
  rate.
- `src/main.tfx` holds your first sprite and its scripts.
- `assets/cat.svg` is the cat costume used by the starter sprite.

## 2. Check and build

Run the checker first:

```bash
fx check
```

Then build the project:

```bash
fx build
```

Fx creates `build/my-game.pmp`. A `.pmp` file is a PenguinMod project archive.
You can share it, open it in the editor, or keep it as a build output.

## 3. Preview in the editor

To open the built project in the PenguinMod editor, run:

```bash
fx open
```

Fx starts a small local web server and opens the editor with your project
loaded. Keep the terminal open while you work, and press `Ctrl+C` when you are
done.

If you want Fx to rebuild every time you save a file, use the development
preview instead:

```bash
fx dev
```

Edit a file in your editor and save it. Fx rebuilds the project, and you can
reload the project in the PenguinMod editor to pick up the new build. See
[Previewing a project](/tools/previewing) for the server options.

## 4. Make it yours

Open `src/main.tfx`. The default `cat` template looks like this:

```tfx
sprite "Cat" {
    costumes: {
        cat: "../assets/cat.svg"
    };

    let score = 0;

    when greenFlag {
        motion.goToXY(0, 0);
        control.forever {
            motion.turnRight(1);
        }
    }

    when keyPressed("space") {
        score += 1;
        looks.sayForSecs(operators.join("Score: ", score), 1);
    }
}
```

Here is what each part does:

- `sprite "Cat"` starts a sprite named Cat.
- `costumes` gives the sprite a costume named `cat`. The path is relative to
  `src/main.tfx`.
- `let score = 0;` declares a variable that belongs to the sprite.
- `when greenFlag` runs when the green flag is clicked. The sprite moves to the
  center and keeps turning slowly.
- `when keyPressed("space")` runs when you press the space bar. It adds one to
  the score and shows a speech bubble for one second.

Try changing `"Score: "` to your own message, or change `1` to a different
turning speed. Save the file, then run `fx build` again.

## Options for fx init

| Option                    | What it does                                            |
| ------------------------- | ------------------------------------------------------- |
| `directory`               | Folder to create. Defaults to the current folder.       |
| `--name <name>`           | Project name. Defaults to the folder name.              |
| `--template <name>`       | Starter template: `cat` (default), `empty`, or `blank`. |
| `--size <width>x<height>` | Stage size. Defaults to `480x360`.                      |
| `-f`, `--force`           | Overwrite files that already exist.                     |

The three templates are:

| Template | What you get                                                                 |
| -------- | ---------------------------------------------------------------------------- |
| `cat`    | A Cat sprite with a costume, a turning script, a score, and the cat drawing. |
| `empty`  | A single `when greenFlag` script that says "Hello, world!".                  |
| `blank`  | Only a comment in `src/main.tfx`.                                            |

The generated `fx.yaml` uses 60 frames per second and smooth interpolation by
default. You can change both in [fx.yaml](/configuration/fx-yaml).

## What to try next

- Learn the [language basics](/language/language-basics).
- Look up [common blocks](/blocks/common-blocks).
- Add a [test](/tools/testing) so you can check the score without clicking the
  game by hand.
