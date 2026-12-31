---
title: Expressions and operators
description: Numbers, text, true/false, operators, colors, and the operator blocks.
---

An expression is anything that produces a value: a number, some text, a variable, a calculation, or a call to a block that returns a value.

## Values

```tfx
42
3.14
1e3
"hello"
'hello'
true
false
score
motion.xPosition()
```

- **Numbers:** whole numbers and decimals, including scientific notation such as `1e3`.
- **Text:** single or double quotes. Escape sequences such as `\n` (new line), `\t` (tab), and `\"` (double quote) work inside text.
- **Booleans:** `true` and `false`. In PenguinMod, booleans become the text `"true"` and `"false"` when used as text, which is what the editor's blocks expect.
- **`null`:** only inside JSON values. See [JSON](/language/json).

## Operators

| Operator                | What it does                                |
| ----------------------- | ------------------------------------------- |
| `+`, `-`, `*`, `/`, `%` | Arithmetic and remainder                    |
| `==`, `!=`              | Equal, not equal                            |
| `<`, `<=`, `>`, `>=`    | Comparisons                                 |
| `and`, `&&`             | Both conditions must be true                |
| `or`, `\|\|`            | At least one condition must be true         |
| `not`, `!`              | Reverses a condition                        |
| `??`                    | Use the right side when the left is missing |

Operator precedence, from first to last:

1. Parentheses and calls
2. Unary `-` and `+`
3. `*`, `/`, `%`
4. `+`, `-`
5. Comparisons: `==`, `!=`, `<`, `<=`, `>`, `>=`
6. `not`, `!`
7. `and`, `&&`
8. `??`
9. `or`, `||`

Use parentheses when the order might surprise a reader.

## Default values with ??

`left ?? right` returns `left` unless it is missing. A value is missing when it is `null`, `undefined`, or the empty string `""`. It keeps `0`, `false`, and `"0"`.

```tfx
label = title ?? "Untitled";
```

`left` is evaluated once, and `right` is evaluated eagerly. `??` binds tighter than `or` and looser than `and`; comparisons bind tighter than `??`.

```tfx
let name = input ?? "Player";
let count = savedCount ?? 0;
```

> **Important:** `+` adds numbers. To join text, use `operators.join`:

```tfx
looks.say(operators.join("Score: ", score));
```

`operators.join` accepts more than two values as a shortcut. Extra values are joined from left to right, so `operators.join("a", "b", "c")` gives `"abc"`. The math operators `operators.add`, `operators.subtract`, `operators.multiply`, `operators.divide`, `operators.mod`, `operators.and`, and `operators.or` also accept extra values.

## Conditions

A condition is an expression that is treated as true or false. Comparisons produce a boolean:

```tfx
if (score >= 10 and not gameOver) {
    looks.say("Next level!");
}

if (lives == 0 or sensing.touching("Lava")) {
    looks.say("Oh no!");
}
```

Parentheses around an `if` or `while` condition are optional, but they make the code easier to read. In PenguinMod, an empty string and the number zero count as false in a condition; most other values count as true.

## Operator blocks

Some PenguinMod operators are only available as blocks:

| Block                                       | What it does                                                               |
| ------------------------------------------- | -------------------------------------------------------------------------- |
| `operators.join(a, b, ...)`                 | Joins values into text.                                                    |
| `operators.letterOf(index, text)`           | Returns one character at a position, starting at 1.                        |
| `operators.length(text)`                    | Returns the number of characters in text.                                  |
| `operators.contains(text, search)`          | Returns true if `text` contains `search`.                                  |
| `operators.random(from, to)`                | Returns a random number between `from` and `to`.                           |
| `operators.round(value)`                    | Rounds to the nearest whole number.                                        |
| `operators.math(operation, value)`          | Applies a math operation such as `"abs"`, `"floor"`, `"sqrt"`, or `"sin"`. |
| `operators.mod(a, b)`                       | Returns the remainder of `a / b`.                                          |
| `operators.notEqual(a, b)`                  | Returns true when values are not equal.                                    |
| `operators.gt(a, b)` / `operators.lt(a, b)` | Comparisons as blocks, useful when you build a condition from blocks.      |

```tfx
looks.say(operators.join("Score: ", score));
looks.say(operators.letterOf(1, "Fx"));
looks.say(operators.length("hello"));
looks.say(operators.random(1, 6));
looks.say(operators.math("floor", 4.9));
looks.say(operators.math("sqrt", 9));
```

## Colors

Color arguments accept these forms:

```tfx
pen.setColor("#8B5CF6");
pen.setColor("#f00");
pen.setColor("8B5CF6");
```

- `#rrggbb`, for example `#8B5CF6`
- `#rgb`, for example `#f00`
- `rrggbb` without the `#`

Colors are written as text. Any other value becomes black.

## Examples

```tfx
let health = 100;
let name = "Ada";

when greenFlag {
    health = health - 10;
    looks.say(operators.join(name, " has ", health, " health"));

    if (health > 0 and health < 30) {
        looks.say("Careful!");
    }
}
```

Next, learn about [control flow](/language/control-flow).
