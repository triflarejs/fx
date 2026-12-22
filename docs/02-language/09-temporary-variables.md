---
title: Temporary variables
description: Use thread and runtime variables inside scripts without adding project variables.
---

Regular variables belong to a sprite or the stage, appear in PenguinMod's
variable menus, and stay with the project. Sometimes you just need a quick
value inside one script: a loop counter, a saved position, or a "have I done
this yet" flag.

Temporary variables are declared inside a script or function and never appear
as normal project variables.

## Turn on the feature

```bash
fx feature enable temporaryvariables
```

This adds the feature file to `extensions/` and enables it in `fx.yaml`:

```yaml
fx:
  features:
    temporaryvariables: './extensions/fx-tempvars.js'
```

Keep the file in your project and run `fx feature update temporaryvariables` if
you update Fx.

## Two kinds of temporary variables

| Keyword       | Reference | Lifetime                                                                |
| ------------- | --------- | ----------------------------------------------------------------------- |
| `thread let`  | `$name`   | Belongs to the running script or clone. It ends when that script stops. |
| `runtime let` | `$$name`  | Shared by the whole project. It lasts until the project stops.          |

Declare them inside a `when` script or a function:

```tfx
when greenFlag {
    thread let count = 0;

    repeat (3) {
        $count += 1;
        motion.moveSteps(10);
    }

    looks.say($count);
}
```

- Declare the name without a `$`: `thread let count = 0;`.
- Read and write it with the matching prefix: `$count` for a thread variable,
  and `$$name` for a runtime variable.
- Each declaration sets the starting value when that declaration runs.
- `thread let` gives each clone its own copy, so clones don't overwrite each
  other's counters.
- `runtime let` is shared: if two scripts read `$$shared`, they see the same
  value. It is not saved with the project; it is cleared when the project
  stops.

Names for regular variables and lists cannot start with `$` or `$$`; those
prefixes are reserved for temporary variables. Fx reports an error if a regular
declaration uses one (`FX214`).

## What you can do with them

Temporary variables support simple assignment and addition:

```tfx
thread let total = 0;
$total = $total + 5;
$total += 5;
```

Reads work anywhere an expression is allowed:

```tfx
looks.say($total);
motion.setX($x);
```

Temporary variables are a good fit for:

- A value used only inside one script, such as a timer or counter.
- A value that should be separate for each clone.
- Loop state in a function that runs many times per frame.
- A project-wide cache that should reset when the player restarts.

```tfx
when greenFlag {
    thread let height = 0;
    runtime let highest = 0;

    repeat (3) {
        $height += 10;
        if ($height > $$highest) {
            $$highest = $height;
        }
    }

    looks.say(operators.join("Highest: ", $$highest));
}
```

## Temporary variables are not saved

Because temporary variables are not project variables:

- They don't show up in variable menus in the PenguinMod editor.
- They are not saved in the project file.
- They use blocks from the `tempvars` extension rather than regular variable
  blocks.

If you need a value to show on stage, be read by tests with
`state.variable(...)`, or be shared with another sprite in a menu, use a regular
variable or list instead.

## Commands and limits

Temporary variables compile to `tempvars.thread`, `tempvars.runtime`, and the
related blocks. You can browse them with:

```bash
fx catalog tempvars
```

A declaration value can be an expression, and you can declare more than one
temporary variable in the same script. Use each prefix only with the kind that
declared it: `$name` for `thread let`, `$$name` for `runtime let`.

Next, learn about [calling blocks](/blocks/calling-blocks).
