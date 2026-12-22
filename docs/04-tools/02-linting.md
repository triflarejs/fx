---
title: Linting
description: Configure fx.lint presets and rules, fix missing declarations, and suppress warnings.
---

The linter looks for likely mistakes without building the project: undeclared
variables, unused helpers, unreachable code, missing assets, and more. It is a
helpful second pair of eyes, not a proof that your project is correct.

## Run the linter

```bash
fx lint
```

With no file argument, `fx lint` checks every source file in the project. Pass
a file or folder to check only that input:

```bash
fx lint src/main.tfx
```

The command exits with code 1 when it finds an error. Warnings do not make
`fx lint` fail. Use `fx check --strict` when warnings should also fail a check.

## Configure rules in fx.yaml

Lint settings live in your config file under `fx.lint`:

```yaml
fx:
  lint:
    extends: recommended
    rules:
      FX902: off
      FX208: error
```

### Presets

Pick a starting preset with `extends`:

| Preset        | What it includes                                                            |
| ------------- | --------------------------------------------------------------------------- |
| `minimal`     | Only the most serious mistakes, such as undefined names and missing assets. |
| `recommended` | The default. Adds likely bugs and common project problems.                  |
| `strict`      | Adds unused code, deep nesting, long scripts, and more style warnings.      |
| `all`         | Every rule that is not always-on.                                           |

Use one preset and turn individual rules on or off in `rules`.

### Rule levels

Each rule in `rules` takes one of these levels:

| Level              | Meaning                                         |
| ------------------ | ----------------------------------------------- |
| `error`            | Reported as an error; `fx lint` exits 1.        |
| `warn` / `warning` | Reported as a warning; does not fail `fx lint`. |
| `off` / `none`     | The rule is not checked.                        |

Rule IDs are case-sensitive, such as `FX208`. An unknown preset, rule ID, or
config key is rejected with an error so typos don't silently hide problems.

## Auto-fix missing declarations

One rule has a safe automatic fix: `FX204`, which reports a variable or list
used in an assignment without a declaration. Run:

```bash
fx lint --fix
```

Fx inserts a `let` declaration for those names at the top level of the
relevant sprite or stage. Review the result: Fx can only guess the starting
value (`0` for variables), so set a sensible starting value yourself.

`--fix` does not change other rules. Fix those by hand.

## Suppress a rule in code

Sometimes a warning is intentional. You can silence rules with comment
directives:

```tfx
// Silence one rule for the next line.
// fx-lint-disable-next-line FX902
function longButClear() {
    looks.say("This function is long on purpose.");
    // More statements here.
}

// Silence rules for the rest of this file.
// fx-lint-disable-file FX208 FX901

// Silence rules from here until you enable them again.
// fx-lint-disable FX205
let temp = 1;
// fx-lint-enable FX205
```

Rules for suppressions:

- Name the rules you want to silence, separated by spaces. With no rule names,
  the directive silences all rules for its scope.
- The directives are `fx-lint-disable-next-line`, `fx-lint-disable-file`,
  `fx-lint-disable`, and `fx-lint-enable`.
- A directive that names an unknown rule reports `FX001`.
- With the `strict` preset, a suppression that doesn't match any finding
  reports `FX002` ("unused suppression").

Prefer a short comment explaining _why_ you disabled a rule. It helps the next
person reading the code.

## When should I run lint?

- While editing, to catch typos early.
- Before you commit or open a pull request.
- In CI alongside `fx check --strict` and `fx test`.

`fx check` runs the linter as part of its checks too, so many projects rely on
`fx check` and only run `fx lint --fix` when they want automatic declarations.

See the [Lint rule reference](/reference/lint-rules) for every rule ID and what
it means.
