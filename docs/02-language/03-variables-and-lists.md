---
title: Variables and lists
description: Store values and collections with let, cloud let, and list.
---

Variables hold one value at a time. Lists hold a sequence of values. Both are
declared at the top level of a file, the stage, or a sprite.

## Variables

Declare a variable with `let`:

```tfx
let score = 0;
let playerName = "Ada";
let ready = false;
```

Here is what you need to know:

- **Give it a starting value** with `= value`. If you leave `= value` out, the
  variable starts at `0`.
- **Use plain starting values**: a number, text, `true`, `false`, or a value
  from another variable. To start from a calculation or a block's result,
  declare the variable first and assign it inside a script.
- **You can change it with `=`** and the compound forms:

| Statement     | What it does              |
| ------------- | ------------------------- |
| `score = 10;` | Sets the value.           |
| `score += 1;` | Adds to the value.        |
| `score -= 1;` | Subtracts from the value. |
| `score *= 2;` | Multiplies by the value.  |
| `score /= 2;` | Divides by the value.     |

```tfx
let best = 0;

when greenFlag {
    best = operators.round(score / 10);
}
```

## Who can use a variable?

| Declared in                                               | Who can use it             |
| --------------------------------------------------------- | -------------------------- |
| Top level of a file, `stage { ... }`, or the stage itself | Every sprite and the stage |
| Inside `sprite { ... }`                                   | Only that sprite           |

Declare a variable once per scope. Two global variables with the same name, or
two variables with the same name in one sprite, are an error. A sprite variable
may reuse a global name; it hides the global inside that sprite, and the linter
warns about it (`FX206`).

Variables cannot start with `$`. Names that start with `$` or `$$` are reserved
for [temporary variables](/language/temporary-variables).

### Cloud variables

A cloud variable is stored by PenguinMod as a cloud variable. Declare it with
`cloud let` at the top level of a file or inside the stage:

```tfx
cloud let highScore = 0;
```

`cloud let` is not allowed inside a sprite. Fx reports an error if you try.

## Lists

Declare a list with `list`, followed by its starting items in square brackets:

```tfx
list names = ["Ada", "Grace"];
list scores = [];
list levels = [1, 2, 3];
```

- List items use the same plain starting values as variables.
- A list declared at the top level or in the stage is global.
- A list declared in a sprite belongs to that sprite.
- Positions start at **1**, just like PenguinMod list blocks.
- You can't assign to a single item with `items[2] = "x"`. Use `replace` or
  `set` instead. Square brackets after a list are only for JSON values when the
  [JSON feature](/language/json) is enabled.

### List methods

Call list methods with a dot after the list name. Methods that return a value
can be used in expressions.

| Method                          | What it does                                                      |
| ------------------------------- | ----------------------------------------------------------------- |
| `items.push(value)`             | Adds a value to the end. `add` and `append` also work.            |
| `items.insert(index, value)`    | Adds a value at a position.                                       |
| `items.replace(index, value)`   | Replaces the value at a position. `set` also works.               |
| `items.deleteAt(index)`         | Removes the value at a position. `remove` and `delete` also work. |
| `items.deleteAll()`             | Removes every value. `clear` also works.                          |
| `items.show()` / `items.hide()` | Shows or hides the list on the stage.                             |
| `items.itemAt(index)`           | Returns the value at a position. `at` also works.                 |
| `items.itemNumber(value)`       | Returns the position of a value. `indexOf` also works.            |
| `items.length()`                | Returns the number of values.                                     |
| `items.contains(value)`         | Returns `true` if the list contains the value.                    |

```tfx
list scores = [10, 20];
let best = 0;

when greenFlag {
    scores.push(30);
    best = scores.itemAt(3);

    if (scores.contains(20)) {
        looks.say("Still there!");
    }

    looks.say(scores.length());
}
```

A list method that changes the list is a statement and ends with `;`. A method
that returns a value, such as `length()` or `itemAt()`, can be used anywhere an
expression is allowed.

## Variables and lists in tests

Tests can read a project variable or list without calling a block:

```tfx
expect state.variable("score") == 10;
expect state.list("items").length == 2;
```

See [Testing](/tools/testing) for the full list of checks.

## Lists or JSON?

A **list** is a PenguinMod list block. Use it for simple sequences you want to
show on stage, loop over, or change with list blocks.

A **JSON value** can hold objects, nested arrays, and `null`. Turn on
[the JSON feature](/language/json) if you need structured data such as a player
profile or an inventory with names and counts.

Next, learn about [expressions](/language/expressions).
