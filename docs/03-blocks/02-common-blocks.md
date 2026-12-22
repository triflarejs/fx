---
title: Common blocks
description: A quick reference for the blocks you use most in Motion, Looks, Sound, Events, Control, Sensing, and Operators.
---

This page covers the blocks most projects use. It is a starting point, not a
complete list. Run `fx catalog` to see every block available in your build.

## Motion

Motion blocks are in the `motion` category.

| Block                                   | What it does                                                    |
| --------------------------------------- | --------------------------------------------------------------- |
| `motion.moveSteps(steps)`               | Moves forward or backward in the current direction.             |
| `motion.turnRight(degrees)`             | Turns clockwise by that many degrees.                           |
| `motion.turnLeft(degrees)`              | Turns counterclockwise by that many degrees.                    |
| `motion.goToXY(x, y)`                   | Jumps to a stage position.                                      |
| `motion.goTo(target)`                   | Moves to a target: `"_mouse_"`, `"_random_"`, or a sprite name. |
| `motion.glideToXY(x, y, secs)`          | Glides to a position over the given seconds.                    |
| `motion.glideTo(target, secs)`          | Glides to a target over the given seconds.                      |
| `motion.pointInDirection(degrees)`      | Points in a direction, where 90 is right and 0 is up.           |
| `motion.pointTowards(target)`           | Points toward `"_mouse_"` or a sprite name.                     |
| `motion.changeX(dx)` / `motion.setX(x)` | Moves or sets the horizontal position.                          |
| `motion.changeY(dy)` / `motion.setY(y)` | Moves or sets the vertical position.                            |
| `motion.ifOnEdgeBounce()`               | Bounces when the sprite touches the edge of the stage.          |
| `motion.setRotationStyle(style)`        | Sets `"all around"`, `"left-right"`, or `"don't rotate"`.       |
| `motion.xPosition()`                    | Reports the current x position.                                 |
| `motion.yPosition()`                    | Reports the current y position.                                 |
| `motion.direction()`                    | Reports the current direction.                                  |

```tfx
when greenFlag {
    motion.goToXY(0, 0);
    motion.pointInDirection(90);
    motion.glideToXY(100, 50, 1);
    motion.turnRight(45);
    motion.moveSteps(20);
}
```

## Looks

Looks blocks are in the `looks` category.

| Block                                | What it does                                             |
| ------------------------------------ | -------------------------------------------------------- |
| `looks.say(message)`                 | Shows a speech bubble until a new one replaces it.       |
| `looks.sayForSecs(message, secs)`    | Shows a speech bubble for a number of seconds.           |
| `looks.think(message)`               | Shows a thought bubble.                                  |
| `looks.thinkForSecs(message, secs)`  | Shows a thought bubble for a number of seconds.          |
| `looks.switchCostume(name)`          | Switches to a costume by name.                           |
| `looks.nextCostume()`                | Switches to the next costume.                            |
| `looks.switchBackdrop(name)`         | Switches the stage backdrop by name.                     |
| `looks.switchBackdropAndWait(name)`  | Switches backdrop and waits for scripts on it to finish. |
| `looks.nextBackdrop()`               | Switches to the next backdrop.                           |
| `looks.changeSize(amount)`           | Changes size by a percentage.                            |
| `looks.setSize(percent)`             | Sets size to a percentage.                               |
| `looks.changeEffect(effect, change)` | Changes a look effect, such as `"ghost"` or `"color"`.   |
| `looks.setEffect(effect, value)`     | Sets a look effect to a value.                           |
| `looks.clearEffects()`               | Removes all look effects.                                |
| `looks.show()` / `looks.hide()`      | Shows or hides the sprite.                               |
| `looks.goToFrontLayer(option)`       | Moves the sprite to `"front"` or `"back"`.               |
| `looks.goLayers(direction, count)`   | Moves layers `"forward"` or `"backward"` by a number.    |
| `looks.costumeNumber(menu)`          | Reports the costume `"number"` or `"name"`.              |
| `looks.backdropNumber(menu)`         | Reports the backdrop `"number"` or `"name"`.             |
| `looks.size()`                       | Reports the current size percentage.                     |

```tfx
when greenFlag {
    looks.setEffect("ghost", 25);
    looks.sayForSecs("Here I am!", 2);
    looks.clearEffects();
    looks.switchCostume("happy");
}
```

## Sound

Sound blocks are in the `sound` category.

| Block                                | What it does                              |
| ------------------------------------ | ----------------------------------------- |
| `sound.play(name)`                   | Starts a sound and continues right away.  |
| `sound.playUntilDone(name)`          | Plays a sound and waits for it to finish. |
| `sound.stopAllSounds()`              | Stops every playing sound.                |
| `sound.changeEffect(effect, change)` | Changes `"pitch"` or `"pan"`.             |
| `sound.setEffect(effect, value)`     | Sets `"pitch"` or `"pan"`.                |
| `sound.clearEffects()`               | Clears sound effects.                     |
| `sound.changeVolume(amount)`         | Changes volume by an amount.              |
| `sound.setVolume(percent)`           | Sets volume to a percentage.              |
| `sound.volume()`                     | Reports the current volume.               |

```tfx
when spriteClicked {
    sound.setEffect("pitch", 10);
    sound.play("meow");
}
```

## Events

Event blocks send messages and provide event hats.

| Block                                   | What it does                                          |
| --------------------------------------- | ----------------------------------------------------- |
| `events.broadcast(name)`                | Starts listener scripts and continues immediately.    |
| `events.broadcastAndWait(name)`         | Starts listener scripts and waits for them to finish. |
| `when greenFlag { ... }`                | Runs when the green flag is clicked.                  |
| `when keyPressed(key) { ... }`          | Runs when the key is pressed.                         |
| `when spriteClicked { ... }`            | Runs when the sprite is clicked.                      |
| `when stageClicked { ... }`             | Runs when the stage is clicked.                       |
| `when broadcast(name) { ... }`          | Runs when the broadcast is sent.                      |
| `when cloneStart { ... }`               | Runs when a clone starts.                             |
| `when backdropSwitchesTo(name) { ... }` | Runs when the backdrop switches.                      |

See [Events](/language/events) for examples and key names.

## Control

Control blocks repeat code, wait, create clones, and stop scripts.

| Block                                            | What it does                                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `control.wait(secs)`                             | Pauses the script for a number of seconds.                                                  |
| `control.waitUntil(condition)`                   | Pauses until a condition becomes true.                                                      |
| `control.stop(option)`                           | Stops `"all"`, `"this script"`, `"other scripts in sprite"`, or `"other scripts in stage"`. |
| `control.clone(target)`                          | Creates a clone of `"_myself_"` or a sprite.                                                |
| `control.deleteThisClone()`                      | Removes the clone that runs it.                                                             |
| `control.if(condition) { ... }`                  | Block form of if. Prefer `if` for most code.                                                |
| `control.ifElse(condition) { ... } else { ... }` | Block form of if/else. `ifElse` is the control block that takes `else`.                     |
| `control.repeat(times) { ... }`                  | Block form of repeat.                                                                       |
| `control.repeatUntil(condition) { ... }`         | Repeats until the condition becomes true.                                                   |
| `control.forever { ... }`                        | Block form of an endless loop.                                                              |
| `control.escapeLoop()`                           | Leaves the current loop early.                                                              |
| `control.continueLoop()`                         | Skips to the next run of the current loop.                                                  |
| `control.stopSprite()`                           | Stops the sprite's other scripts.                                                           |

Fx also has friendly shortcuts for the most common forms:

```tfx
if (score > 10) {
    looks.say("Win!");
}

repeat (3) {
    motion.moveSteps(10);
}

while (score < 10) {
    score += 1;
}

forever {
    motion.turnRight(1);
}
```

See [Control flow](/language/control-flow).

## Sensing

Sensing blocks read the player, stage, timer, and other sprites.

| Block                                      | What it does                                                           |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| `sensing.touching(target)`                 | True if the sprite touches `"_mouse_"`, `"_edge_"`, or another sprite. |
| `sensing.touchingColor(color)`             | True if the sprite touches a color.                                    |
| `sensing.colorIsTouchingColor(c1, c2)`     | True if a color on this sprite touches another color.                  |
| `sensing.distanceTo(target)`               | Reports the distance to the mouse or another sprite.                   |
| `sensing.askAndWait(question)`             | Shows an input box and waits for the answer.                           |
| `sensing.answer()`                         | Reports the last answer.                                               |
| `sensing.keyPressed(key)`                  | True if the key is held down.                                          |
| `sensing.mouseDown()`                      | True while the mouse button is held.                                   |
| `sensing.mouseX()` / `sensing.mouseY()`    | Reports the mouse position.                                            |
| `sensing.loudness()`                       | Reports the microphone loudness.                                       |
| `sensing.timer()` / `sensing.resetTimer()` | Reads or resets the project timer.                                     |
| `sensing.propertyOf(property, target)`     | Reads a property of a sprite or `"_stage_"`.                           |
| `sensing.current(part)`                    | Reads a date or time part, such as `"year"` or `"second"`.             |
| `sensing.daysSince2000()`                  | Reports days since 2000.                                               |
| `sensing.username()`                       | Reports the player's username, if available.                           |

```tfx
when greenFlag {
    sensing.askAndWait("What is your name?");
    looks.say(operators.join("Hello, ", sensing.answer()));
}
```

## Operators

Operator blocks return values or conditions.

| Block                                                 | What it does                                                |
| ----------------------------------------------------- | ----------------------------------------------------------- |
| `operators.join(a, b, ...)`                           | Joins values into text.                                     |
| `operators.letterOf(index, text)`                     | Returns a character at a position.                          |
| `operators.length(text)`                              | Returns the length of text.                                 |
| `operators.contains(a, b)`                            | True if `a` contains `b`.                                   |
| `operators.random(from, to)`                          | Returns a random number.                                    |
| `operators.round(value)`                              | Rounds to the nearest whole number.                         |
| `operators.math(operation, value)`                    | Runs math such as `"abs"`, `"floor"`, `"sqrt"`, or `"sin"`. |
| `operators.equals(a, b)` / `operators.notEqual(a, b)` | Compares two values as a block.                             |
| `operators.gt(a, b)` / `operators.lt(a, b)`           | Greater-than and less-than as blocks.                       |
| `operators.and(a, b)` / `operators.or(a, b)`          | Combines boolean values as blocks.                          |
| `operators.not(value)`                                | Reverses a boolean value.                                   |

Most of the time you can use operators directly in code:

```tfx
let total = price * count;
let message = operators.join("Total: ", total);
if (total > 100 and not discount) {
    looks.say("That's a lot!");
}
```

See [Expressions and operators](/language/expressions) for precedence and
examples.

## Other blocks

The built-in catalog also has Pen blocks, JSON blocks, temporary variable
blocks, run helpers, and blocks from bundled PenguinMod extensions. See
[Built-in extensions and blocks](/blocks/built-in-extensions) and use
`fx catalog` to search.
