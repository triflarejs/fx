---
title: Functions
description: Group statements into reusable helpers, return values, and run code instantly with warp.
---

A function is a named group of statements. You declare it once in a sprite or
on the stage, then call it from scripts in that same target.

```tfx
function greet(name) {
    looks.say(operators.join("Hello, ", name));
}

when greenFlag {
    greet("Ada");
}
```

## Where functions live

- A function declared in a `sprite` belongs to that sprite. That sprite's
  scripts can call it.
- A function declared on the stage belongs to the stage. Stage scripts can call
  it.
- A sprite cannot call a function declared in another sprite or on the stage,
  and the stage cannot call a sprite's function.
- Function names must be unique inside a sprite or on the stage.
- Functions can call other functions in the same target. They can also call
  both earlier and later declarations, because Fx collects declarations before
  it builds scripts.

> **Tip:** If two sprites need the same helper, write it once in each sprite, or
> use a broadcast. Stage scripts can be triggered from any sprite with
> `events.broadcast`.

## Parameters

List parameters in parentheses, separated by commas:

```tfx
function moveBy(steps, direction) {
    motion.pointInDirection(direction);
    motion.moveSteps(steps);
}
```

A parameter is available like a normal variable inside the function:

```tfx
function showScore(player, score) {
    looks.say(operators.join(player, ": ", score));
}
```

You can use a parameter with `=` to change its value inside the function, but
compound assignments such as `+=` on a parameter are not supported. Make a
regular variable if you need that.

### Type hints

A parameter can have a type hint after its name:

```tfx
function setAlarm(enabled: boolean, volume: number, label: string) {
    if (enabled) {
        looks.say(label);
    }
    sound.setVolume(volume);
}
```

`boolean`, `number`, and `string` hints tell Fx which kind of slot the argument
should go into. A `boolean` hint makes the editor accept a boolean block.

The hints are mainly descriptive. They don't convert values and they don't
stop you from passing another kind of value.

## Returning a value

A normal function runs as a command. To send a value back, add `returning`:

```tfx
returning function add(a, b) {
    return a + b;
}

when greenFlag {
    looks.say(add(2, 3));
}
```

Rules for returning values:

- A `returning function` must return a value on every path (`FX308`). If a path
  reaches the end without a `return`, Fx reports an error.
- Use `returning function` only where a value is expected, such as in an
  expression or as an argument.
- A plain function can use `return;` to leave early, but it cannot return a
  value (`FX309`).
- No statement can follow `return` in the same block.

```tfx
function clampToStage() {
    if (motion.xPosition() > 240) {
        motion.setX(240);
        return;
    }
    motion.changeX(1);
}
```

## Instant (warp) functions

By default, a function can contain blocks that wait or yield, such as
`control.wait` or `motion.glideToXY`. PenguinMod runs functions frame by frame
like normal scripts.

Add `warp` to make the function finish in one frame:

```tfx
warp function placeAt(x, y) {
    motion.goToXY(x, y);
}

warp function drawSquare(size) {
    repeat (4) {
        motion.moveSteps(size);
        motion.turnRight(90);
    }
}
```

You can combine `returning` and `warp`:

```tfx
returning warp function distanceFromOrigin(x, y) {
    return operators.math("sqrt", x * x + y * y);
}
```

Write the modifiers in either order (`returning warp function` or
`warp returning function`).

A warp function runs without screen updates between its blocks. If it uses a
block that yields or waits, the linter warns (`FX506`), because the result may
not be what you expect. Keep warp functions for quick calculations and block
sequences.

## Calling functions

A plain function call is a statement:

```tfx
jump();
moveBy(10, 90);
```

A returning function call is an expression:

```tfx
let total = add(2, 3);
looks.say(add(1, 2));
if (isReady()) {
    looks.say("Go!");
}
```

Call a function only from a script or another function in the same target. You
can't use a function as a `when` hat.

## Documentation comments

Strict linting expects a comment before each function so readers can see what
it does (`FX908`):

```tfx
// Moves the sprite upward by the given amount.
function jump(height) {
    motion.changeY(height);
}
```

## Example: a small toolkit

```tfx
sprite "Player" {
    let speed = 5;

    // Moves the player according to the arrow keys.
    function handleMovement() {
        if (sensing.keyPressed("right arrow")) {
            motion.changeX(speed);
        }
        if (sensing.keyPressed("left arrow")) {
            motion.changeX(-speed);
        }
    }

    returning function isAtEdge() {
        return motion.xPosition() > 230 or motion.xPosition() < -230;
    }

    when greenFlag {
        control.forever {
            handleMovement();
            if (isAtEdge()) {
                looks.say("Careful!");
            }
        }
    }
}
```

Next, learn about [JSON values](/language/json).
