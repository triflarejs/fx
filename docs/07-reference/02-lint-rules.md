---
title: Lint rules
description: Every lint rule ID, what it reports, and the preset that includes it.
---

Rules are grouped into presets. The default preset is `recommended`. You can
change the preset and override individual rules in `fx.yaml`:

```yaml
fx:
  lint:
    extends: recommended
    rules:
      FX902: off
      FX208: error
```

See [Linting](/tools/linting) for configuration, auto-fix, and suppression
syntax.

## Presets

| Preset        | Rules included                                                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `minimal`     | `FX101`, `FX201`, `FX202`, `FX204`, `FX212`, `FX214`, `FX307`, `FX404`, `FX803`                                                                                                                                           |
| `recommended` | Everything in `minimal`, plus `FX203`, `FX205`, `FX206`, `FX211`, `FX301`, `FX302`, `FX304`, `FX308`, `FX309`, `FX506`, `FX701`, `FX702`, `FX703`, `FX706`, `FX707`, `FX708`, `FX709`, `FX710`, `FX711`, `FX712`, `FX804` |
| `strict`      | Everything in `recommended`, plus `FX207`, `FX208`, `FX209`, `FX403`, `FX901`, `FX902`, `FX908`                                                                                                                           |
| `all`         | Every rule that is not always-on.                                                                                                                                                                                         |

`FX000` and `FX001` are always on as errors. `FX002` reports unused
suppressions when strict analysis is enabled.

## Always-on rules

| ID      | Default | What it reports                                                      |
| ------- | ------- | -------------------------------------------------------------------- |
| `FX000` | error   | The file could not be parsed or the project could not be read.       |
| `FX001` | error   | A lint suppression comment names an unknown rule.                    |
| `FX002` | warning | A suppression comment didn't suppress any finding (strict analysis). |

## Names and declarations

| ID      | Default | Preset      | What it reports and how to fix it                                                                                |
| ------- | ------- | ----------- | ---------------------------------------------------------------------------------------------------------------- |
| `FX201` | error   | minimal     | A variable is used but never declared. Declare it with `let` or check the spelling and capitals.                 |
| `FX202` | error   | minimal     | A list is used but never declared. Declare it with `list`.                                                       |
| `FX203` | error   | recommended | A variable or list is read before its initial value is set. Set a starting value in its declaration.             |
| `FX204` | error   | minimal     | Assigning to a variable that was never declared. Declare it with `let` at the top level, or run `fx lint --fix`. |
| `FX205` | warning | recommended | A local variable has the same name as a function parameter. Choose a different name.                             |
| `FX206` | warning | recommended | A sprite variable hides a global variable with the same name. Rename one of them.                                |
| `FX207` | warning | strict      | A function parameter is never used. Remove it or use it.                                                         |
| `FX208` | warning | strict      | A variable or list is declared but never used. Remove it if it is not needed.                                    |
| `FX211` | warning | recommended | Two declarations differ only by capitalization, such as `score` and `Score`. Pick one spelling.                  |
| `FX212` | error   | minimal     | A `cloud let` variable is declared inside a sprite. Move it to the stage or top level.                           |
| `FX214` | error   | minimal     | A regular variable or list name starts with `$`, which is reserved for temporary variables.                      |

## Control flow

| ID      | Default | Preset      | What it reports and how to fix it                                                                                          |
| ------- | ------- | ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| `FX101` | error   | minimal     | A statement comes after a statement that ends the script, such as `return` or `control.stop("all")`. Remove it or move it. |
| `FX301` | warning | recommended | A loop runs forever without changing anything or letting other scripts run. Add a wait or a change that makes progress.    |
| `FX302` | warning | recommended | A loop condition is always the same value, so the loop never ends or never runs. Check the condition.                      |
| `FX304` | warning | recommended | A repeat count is always zero or false, so the body never runs. Check the count.                                           |
| `FX307` | error   | minimal     | `return` is used outside a function.                                                                                       |
| `FX308` | error   | recommended | A `returning function` has a path that finishes without returning a value. Add a `return` on every path.                   |
| `FX309` | error   | recommended | A value is returned from a function that isn't a `returning function`. Add `returning` or remove the value.                |
| `FX403` | warning | strict      | A condition is a constant, such as `if (true)`. It always takes the same branch; simplify it.                              |
| `FX404` | error   | minimal     | Division or modulo by a known zero. Check the divisor before dividing.                                                     |
| `FX506` | warning | recommended | A `warp function` contains a block that waits or yields. Move that block out or remove `warp`.                             |

## Project and assets

| ID      | Default | Preset      | What it reports and how to fix it                                                                               |
| ------- | ------- | ----------- | --------------------------------------------------------------------------------------------------------------- |
| `FX701` | error   | recommended | A costume or sound asset is missing at its path. Check the path relative to the `.tfx` file.                    |
| `FX702` | warning | recommended | An asset uses a format PenguinMod doesn't expect. Use SVG, PNG, or JPG for costumes, and WAV or MP3 for sounds. |
| `FX703` | warning | recommended | A file under `assets/` is not used by any costume or sound. Remove it or reference it.                          |
| `FX706` | warning | recommended | An extension source is mutable or not pinned, such as an unpinned URL. Vendor and lock it.                      |
| `FX707` | warning | recommended | A vendored extension's hash no longer matches `fx.lock`. Restore it or run `fx vendor update`.                  |
| `FX708` | error   | recommended | An extension is unavailable or could not be loaded. Check its file, URL, and network settings.                  |
| `FX709` | error   | recommended | A block or extension block is unknown. Check the name with `fx catalog` and enable its extension.               |
| `FX710` | warning | recommended | The config has an unknown key. Check the spelling or remove the key.                                            |
| `FX711` | warning | recommended | The config uses a deprecated key. Run `fx migrate` or switch to the new key.                                    |
| `FX712` | error   | recommended | An `include` or library path is missing or creates a cycle. Check `fx.libraries` and the path.                  |
| `FX803` | error   | minimal     | `partial sprite` is used while `fx.features.partialSprites` is off. Enable the feature.                         |
| `FX804` | warning | recommended | A sprite has only `partial sprite` fragments and no plain base `sprite` declaration. Add a base.                |

## Maintainability

| ID      | Default | Preset | What it reports and how to fix it                                                            |
| ------- | ------- | ------ | -------------------------------------------------------------------------------------------- |
| `FX901` | warning | strict | A script or function is nested more than 4 levels deep. Split it into helpers or flatten it. |
| `FX902` | warning | strict | A hat or function has more than 60 statements. Split it into smaller functions.              |
| `FX908` | warning | strict | A function is missing a documentation comment. Add a short `//` comment above it.            |

## Turning rules off

```yaml
fx:
  lint:
    rules:
      FX901: off
      FX703: warn
```

Sometimes a finding is intentional. Use a suppression comment near the code
instead of turning the rule off for the whole project:

```tfx
// fx-lint-disable-next-line FX208
let debugValue = 1;
```

If a rule isn't in your preset and you want it, set its level to `warn` or
`error` in `rules`.
