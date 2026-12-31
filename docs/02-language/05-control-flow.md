---
title: Control flow
description: Make decisions, repeat code, wait, and stop scripts.
---

Control flow decides which statements run and how often. Fx has friendly shortcuts for the common PenguinMod control blocks.

## If and else

Run code only when a condition is true:

```tfx
if (score > 10) {
    looks.say("You win!");
}
```

Add an `else` branch, or chain conditions with `else if`:

```tfx
if (score > 10) {
    looks.say("You win!");
} else if (score > 5) {
    looks.say("Almost there!");
} else {
    looks.say("Keep going.");
}
```

Parentheses around the condition are optional:

```tfx
if score > 10 {
    looks.say("You win!");
}
```

Using parentheses is a common habit and makes long conditions easier to scan.

## Match a value against cases

Use `match` to compare one value against groups of constant labels. Only the first matching case runs, and there is no fallthrough. Labels can be numbers, strings, or booleans. `else` is optional.

```tfx
match state {
    case "ok", 200 { run.print("ok"); }
    case "missing" { run.print("missing"); }
    else { run.print("other"); }
}
```

The value is compared once. A case can list several labels separated by commas.

## Repeat a number of times

```tfx
repeat (4) {
    motion.moveSteps(10);
    motion.turnRight(90);
}
```

The body runs four times. The count can be a variable or an expression:

```tfx
repeat (lives) {
    looks.say("Ready!");
}
```

## Repeat while something is true

```tfx
while (sensing.keyPressed("space")) {
    motion.changeY(1);
}
```

`while` checks the condition before each run of the body. When the condition becomes false, the loop ends.

## Repeat forever

```tfx
forever {
    motion.turnRight(1);
}
```

A `forever` loop never ends on its own. In PenguinMod, the script keeps running until the project stops or another script stops it.

> **Tip:** A loop that never changes anything or never lets other scripts run gets a lint warning (`FX301`). If a loop runs for a long time, make sure its body changes something over time, such as a variable, or includes a wait.

## Loop blocks with bodies

The same loops are also available as blocks. This is useful when you want to write things in the order the block shows them, or when you use a less common control block.

```tfx
control.repeat(4) {
    motion.moveSteps(10);
}

while (score < 10) {
    score += 1;
}

control.repeatUntil(score >= 10) {
    score += 1;
}

control.forever {
    motion.turnRight(1);
}
```

`repeatUntil` has no shorthand keyword. It repeats until the condition becomes true, which is the opposite of `while`.

## Waiting

Pause a script with `control.wait`:

```tfx
control.wait(2);
looks.say("Two seconds later!");
```

Wait for a condition without repeating a body:

```tfx
control.waitUntil(sensing.touching("Door"));
looks.say("The door is open!");
```

`control.waitUntil` is a single statement, so it does not take braces.

## Stopping

Stop part or all of the project with `control.stop`:

```tfx
control.stop("all");                 // stop every script
control.stop("this script");         // stop only this script
control.stop("other scripts in sprite"); // let this script continue
control.stop("other scripts in stage");  // stop other stage scripts
```

A clone can remove itself with:

```tfx
control.deleteThisClone();
```

Inside a function, `return` also ends the function. See [Functions](/language/functions).

## Statements that end a script

These statements end the current stack, so nothing can come after them in the same block:

- `return`
- `control.stop("all")`
- `control.stop("this script")`
- `control.deleteThisClone()`

`control.stop("other scripts in sprite")` and `control.stop("other scripts in stage")` do not end the current script, so you can keep writing after them. If you put a statement after a statement that ends the script, the compiler reports an error and the linter warns (`FX101`).

## Cleanup with defer

`defer { ... }` registers cleanup directly inside a script or function body. Cleanups run in reverse source order (last in, first out) when the body ends normally or returns. A return value is evaluated before the cleanup runs.

```tfx
function loadLevel(name) {
    defer {
        run.print("Level closed");
    }
    run.print(name);
}
```

Rules for `defer`:

- Nested `defer` declarations are errors.
- Cleanup bodies cannot contain `return`, another `defer`, or actions that stop the script (`control.stop`, `control.deleteThisClone`).
- Cleanup does not run when a script is stopped from outside, including `control.stop()`, the stop button, a green flag restart, clone deletion, or a runtime error. Scratch removes the thread in those cases.

## Example: countdown

```tfx
let count = 3;

when greenFlag {
    count = 3;

    while (count > 0) {
        looks.say(count);
        control.wait(1);
        count -= 1;
    }

    looks.say("Go!");
}
```

Next, learn about [events](/language/events).
