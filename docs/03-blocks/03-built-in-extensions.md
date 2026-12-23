---
title: Pen and other built-in extension blocks
description: Use the Pen extension, tempvars blocks, and blocks from bundled PenguinMod extensions.
---

Fx ships with a catalog of core blocks and blocks from extensions that PenguinMod includes. This page covers the ones you are most likely to use directly: Pen, temporary variable blocks, and the `pm` helpers.

## Pen

The Pen extension draws on the stage. It is a bundled extension: when you call a `pen` block, Fx adds `pen` to the project's extension list automatically. You do not need to vendor a file for it.

| Block                                          | What it does                                                         |
| ---------------------------------------------- | -------------------------------------------------------------------- |
| `pen.clear()`                                  | Erases all pen marks.                                                |
| `pen.penDown()` / `pen.penUp()`                | Starts or stops drawing as the sprite moves.                         |
| `pen.stamp()`                                  | Stamps the sprite's current costume onto the stage.                  |
| `pen.setColor(color)`                          | Sets the pen color from a color value.                               |
| `pen.setSize(size)` / `pen.changeSize(amount)` | Sets or changes the pen size.                                        |
| `pen.setColorParam(param, value)`              | Sets `"color"`, `"saturation"`, `"brightness"`, or `"transparency"`. |
| `pen.changeColorParam(param, amount)`          | Changes a pen color parameter.                                       |

```tfx
when greenFlag {
    pen.clear();
    pen.setColor("#8B5CF6");
    pen.setSize(4);
    pen.penDown();

    repeat (4) {
        motion.moveSteps(80);
        motion.turnRight(90);
    }

    pen.penUp();
}
```

Pen needs a sprite that can move. Moving the sprite with `motion.moveSteps`, `motion.goToXY`, or `motion.glideToXY` draws while the pen is down.

## Temporary variable blocks

When the [temporary variables feature](/language/temporary-variables) is on, your `thread let` and `runtime let` declarations compile to these blocks. You don't normally call them by hand, but you can browse them after you enable the feature:

```bash
fx catalog tempvars
```

| Block                                  | What it does                       |
| -------------------------------------- | ---------------------------------- |
| `tempvars.thread(name)`                | Reads a thread variable by name.   |
| `tempvars.setThread(name, value)`      | Sets a thread variable.            |
| `tempvars.changeThread(name, amount)`  | Adds to a thread variable.         |
| `tempvars.threadExists(name)`          | True if a thread variable exists.  |
| `tempvars.runtime(name)`               | Reads a runtime variable by name.  |
| `tempvars.setRuntime(name, value)`     | Sets a runtime variable.           |
| `tempvars.changeRuntime(name, amount)` | Adds to a runtime variable.        |
| `tempvars.runtimeExists(name)`         | True if a runtime variable exists. |
| `tempvars.deleteRuntime(name)`         | Removes a runtime variable.        |
| `tempvars.deleteAllRuntime()`          | Removes every runtime variable.    |

These blocks belong to the `fxTempVars` extension, which comes from the temporary variables feature file in your project.

## PenguinMod helpers

The `pm` category provides a few PenguinMod special reporters:

| Block                 | What it does                              |
| --------------------- | ----------------------------------------- |
| `pm.lastKeyPressed()` | Reports the last key pressed.             |
| `pm.isPenguinMod()`   | True when the project runs in PenguinMod. |
| `pm.isCompiled()`     | Reports whether the project is compiled.  |

```tfx
when greenFlag {
    if (pm.isPenguinMod()) {
        looks.say("Hello from PenguinMod!");
    }
}
```

## Bundled extensions

Fx knows the block names from many bundled PenguinMod extensions, such as canvas, music, text-to-speech, video sensing, and others, so you can call them like any other block.

`fx catalog` hides bundled extension blocks by default. To browse them, pass `--all`:

```bash
fx catalog --all music
fx catalog --all translate
fx catalog --all --kind command
```

When a project uses a block from a bundled extension, Fx adds that extension's ID to the built project. The extension itself is loaded by PenguinMod when the project opens, just as if you had added it in the editor.

For a custom extension you add to the project, add it under `vendor:` (see [Extensions](/extensions/extensions)), then search for its blocks with `fx catalog`. Its blocks appear in the catalog because the extension is declared in your project.

## JSON blocks

The JSON extension has its own guide because it changes how data works in the language. See [JSON values](/language/json) for the blocks, with examples.

Next, learn how to keep your code tidy with [formatting](/tools/formatting).
