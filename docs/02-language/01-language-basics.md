---
title: Language basics
description: The shape of an Fx program, comments, naming, and the rules that keep code valid.
---

Fx code looks a lot like JavaScript, but it doesn't run by itself. Fx reads your
`.tfx` files and builds PenguinMod blocks. Those blocks run when you open the
`.pmp` in the PenguinMod editor.

If you know PenguinMod or Scratch, you already know most of the ideas. The
difference is that you type them.

## The shape of a program

A project is made of **sprites** and a **stage**. A sprite holds its costumes,
sounds, variables, functions, and scripts. The stage holds global variables,
backdrops, and scripts that don't belong to a sprite.

```tfx
// Code outside a sprite belongs to the stage.
let score = 0;

when greenFlag {
    score = 0;
}

sprite "Cat" {
    costumes: {
        cat: "../assets/cat.svg"
    };

    when greenFlag {
        looks.say("Hello!");
    }
}
```

You can group stage items in a `stage { ... }` block if you like:

```tfx
stage {
    costumes: {
        night: "../assets/night.svg"
    };

    when stageClicked {
        looks.nextBackdrop();
    }
}
```

A project has only one stage. The `stage { ... }` block is optional; code at the
top level of any file belongs to the stage. Top-level code from every source
file is combined, so you can split stage scripts across files.

## Comments

Use `//` for a comment that runs to the end of the line, and `/* ... */` for a
comment that spans lines:

```tfx
// The cat turns slowly while the game runs.
/* This script starts
   when the player clicks the green flag. */
```

Comments are only for people. They do not change the blocks Fx builds. When you
decompile a project, Fx keeps comments from the editor as source comments.

## Symbols, braces, and semicolons

- **Statements end with `;`.** Declarations, assignments, block calls, `return`,
  `expect`, and `thread let` all end with a semicolon.
- **Blocks use `{ }`.** Sprites, the stage, events, functions, `if`, loops, and
  block bodies with substacks all use braces.
- **Indentation is up to you.** Fx ignores spaces and tabs when it reads code.
  Run `fx fmt` to make the layout consistent.
- **Strings use single or double quotes.** `"hello"` and `'hello'` are the same.
  Inside a string, `\n` makes a new line, `\t` makes a tab, and `\"` or `\'`
  writes a quote.

## Names and capitals

Use the same capitalization everywhere:

```tfx
let playerName = "Ada";

looks.say(playerName);   // works
looks.say(playername);   // error: unknown variable
```

Fx matches variable, list, function, and block names exactly. PenguinMod is
looser about capitals, so the linter warns (`FX211`) when two declarations
differ only by case. Pick one spelling and stick with it.

Block names are also case-sensitive. `motion.moveSteps` works;
`motion.movesteps` does not.

## Statements live inside scripts

Every statement must be inside a `when ...` script or a function. This is an
error:

```tfx
score = 10;   // error: statements must appear inside a when script
```

Regular variables, lists, and functions are declared at the top level of a
sprite, the stage, or a file, not inside scripts:

```tfx
let score = 0;              // ok: top level

sprite "Cat" {
    let lives = 3;          // ok: top level of the sprite

    function addPoint() {
        score += 1;         // ok: statement inside a function
    }

    when greenFlag {
        let bonus = 5;      // error: regular variables go at the top level
    }
}
```

The exception is [temporary variables](/language/temporary-variables), which
are declared inside scripts with `thread let` or `runtime let`.

## Blocks and functions

PenguinMod blocks are written as `category.block(...)`:

```tfx
motion.moveSteps(10);
looks.say("Hello!");
pen.setColor("#8B5CF6");
```

You can also group code into your own functions:

```tfx
function greet(name) {
    looks.say(operators.join("Hello, ", name));
}

when greenFlag {
    greet("Ada");
}
```

`greet("Ada")` is a statement, so it belongs inside a script. Expressions such
as `score + 1` produce values and are used inside statements, arguments, or
conditions. See [Functions](/language/functions) and
[Expressions](/language/expressions).

## Rules to remember

- Put statements inside a `when` script or a function.
- Declare regular variables and lists at the top level of a sprite, stage, or
  file.
- One stage per project, and one plain declaration per sprite name.
- Declare each variable, list, and function once per scope.
- Use the same capitalization everywhere.
- Nothing can come after a statement that ends a script, such as `return` or
  `control.stop("this script")`.

## When something is wrong

Fx shows errors with the file, line, and column:

```text
src/main.tfx:12:9  Unknown variable "scroe"
```

Run [fx check](/tools/checking) to find problems before building.
[fx lint](/tools/linting) catches likely mistakes such as unused variables and
missing declarations. [fx build](/tools/building-and-packaging) compiles the
project and stops at the first error it can't recover from.

Next, learn about [sprites and the stage](/language/sprites-and-stage).
