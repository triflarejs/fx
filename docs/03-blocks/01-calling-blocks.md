---
title: Calling blocks
description: How to write block calls, pass arguments and menus, and find block names with fx catalog.
---

Almost everything you do in Fx comes from calling blocks. A block call is its name followed by arguments in parentheses:

```tfx
motion.moveSteps(10);
looks.say("Hello!");
looks.sayForSecs("Three... two...", 1);
motion.goToXY(0, 100);
```

The part before the dot is the block's **category**, and the part after the dot is the block's **name** (for example, `motion` and `moveSteps`). A block call ends with `;` when it is a statement.

## Kinds of blocks

PenguinMod blocks come in a few kinds. The kind decides where you can use the call:

| Kind     | What it is                                  | Example                                |
| -------- | ------------------------------------------- | -------------------------------------- |
| Command  | Does something. Use as a statement.         | `motion.moveSteps(10);`                |
| Reporter | Produces a value. Use in an expression.     | `looks.say(motion.xPosition());`       |
| Boolean  | Produces true or false. Use in a condition. | `if (sensing.touching("Cat")) { ... }` |

A reporter or boolean is not a complete statement. You can't write `motion.xPosition();` on its own; use its value in a statement or condition.

## Arguments

Arguments go in order, separated by commas:

```tfx
motion.goToXY(12, -40);
looks.sayForSecs("Wait for it", 2);
control.wait(0.5);
```

- **Numbers** and **text** are written directly.
- **Expressions** work anywhere a value is expected: `motion.moveSteps(speed * 2);`
- **Menus** are written as text strings. For example, `looks.switchCostume("happy")` and `rotationStyle: "left-right"`.
- **Booleans** are written as conditions: `if (sensing.touching("Cat")) { ... }`.

Most blocks show menus in a fixed position in the editor. Pass menu values in the same order that the block shows its inputs. Some blocks have optional trailing arguments; if you leave them out, Fx uses the block's default value.

## Dropdown and special values

Some menus accept special names. Use these exact strings:

| Menu                      | Values                                                                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Touch or go-to target     | `"_mouse_"`, `"_random_"`, `"_edge_"`, `"_myself_"`, `"_stage_"`, or a sprite name                                                      |
| Key pressed               | `"space"`, `"enter"`, `"any"`, `"up arrow"`, `"down arrow"`, `"left arrow"`, `"right arrow"`, letters, or digits                        |
| Rotation style            | `"all around"`, `"left-right"`, `"don't rotate"`                                                                                        |
| Stop option               | `"all"`, `"this script"`, `"other scripts in sprite"`, `"other scripts in stage"`                                                       |
| Look effect               | `"color"`, `"fisheye"`, `"whirl"`, `"pixelate"`, `"mosaic"`, `"brightness"`, `"ghost"`                                                  |
| Sound effect              | `"pitch"`, `"pan"`                                                                                                                      |
| Pen color parameter       | `"color"`, `"saturation"`, `"brightness"`, `"transparency"`                                                                             |
| Sensing object property   | `"x position"`, `"y position"`, `"direction"`, `"costume name"`, `"costume #"`, `"backdrop name"`, `"backdrop #"`, `"size"`, `"volume"` |
| Current date or time part | `"year"`, `"month"`, `"date"`, `"day of week"`, `"hour"`, `"minute"`, `"second"`                                                        |

Use `"_stage_"`, not `"Stage"`, when a menu should mean the stage.

## Find any block with fx catalog

`fx catalog` lists the core PenguinMod blocks and the blocks from extensions your project declares in `vendor:` (plus enabled feature extensions). Search your catalog with `fx catalog`:

```bash
fx catalog
fx catalog move
fx catalog looks
fx catalog --kind boolean
fx catalog --kind reporter
```

Each result shows the exact call name, its PenguinMod opcode, and its kind. Use the call name exactly as written, including capitals.

Blocks from a vendored extension appear in the catalog, so you can search them by name or extension ID:

```bash
fx catalog myExtension
```

Bundled PenguinMod extensions are hidden unless your project uses them. To browse every bundled extension, pass `--all`:

```bash
fx catalog --all pen
fx catalog --all music
```

> **Tip:** If you are not sure of a block's name or argument order, search for one word from the block, such as `glide` or `costume`.

## Blocks that wait and blocks that don't

Some blocks yield: the script pauses at that block, and other scripts keep running. Examples include `control.wait`, `motion.glideToXY`, `motion.glideTo`, `looks.sayForSecs`, `events.broadcastAndWait`, and `control.waitUntil`.

Other blocks finish right away, such as `motion.moveSteps` and `looks.say`. In a loop, yielding blocks let PenguinMod update the screen and check other scripts. Keep this in mind when you write a [warp function](/language/functions); the linter warns if a warp function uses a yielding block (`FX506`).

## Extensions and block names

Blocks from an extension use the extension's ID as their category and the block's opcode as the block name. For example, the bundled Pen extension uses the category `pen`:

```tfx
pen.penDown();
pen.setColor("#8B5CF6");
motion.moveSteps(50);
pen.penUp();
```

If a block name is wrong, `fx check` and `fx build` report an unknown block error (`FX709`). Check the spelling, the category, and whether the extension is loaded.

Next, browse [common blocks](/blocks/common-blocks).
