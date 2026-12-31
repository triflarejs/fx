---
title: Testing
description: Write and run headless tests for sprites, variables, broadcasts, keys, and functions.
---

Tests let you check that your game does the right thing without opening the editor and clicking around. `fx test` builds your project into a headless PenguinMod VM, starts each test from a fresh copy, and reports pass or fail.

## Write your first test

Create a file at `test/score.test.tfx`:

```tfx
test "pressing space adds one point" {
    start();
    keyDown(" ");
    step(2);
    keyUp(" ");

    expect state.variable("score") == 1;
}
```

The test:

1. `start()` clicks the green flag.
2. `keyDown(" ")` holds the space bar down.
3. `step(2)` advances the project by two frames.
4. `keyUp(" ")` releases the key.
5. `expect ...` checks that `score` is `1`.

> **Important:** Test actions use the key strings that a keyboard sends, not the menu labels used by blocks. Use `" "` (one space) for the space bar, `"ArrowUp"`, `"ArrowDown"`, `"ArrowLeft"`, and `"ArrowRight"` for the arrow keys, `"Enter"` for Enter, and a single letter such as `"a"` for letters.

Run it with:

```bash
fx test
```

You should see the test name with a green check and a summary line such as `All 1 test passed.`

Tests work without turning on any feature. Turn on the `tests` feature when you want to keep test settings in `fx.yaml`:

```bash
fx feature enable tests
```

## How test files work

- Test files match `test/**/*.test.tfx` by default.
- A test file may contain `test "name" { ... }` blocks, shared variables and lists, and shared helper functions.
- Test files can't contain sprites, the stage, event hats, or top-level statements. A normal project file can't contain `test` declarations either.
- Tests are not part of the normal project build. Sprites, scripts, and helpers in your project remain available to the test VM.
- Each test starts with a fresh copy of the project and fresh shared test values. Tests do not affect each other.
- A test does not click the green flag until you call `start()`. Use `reset()` if a test needs to return to the starting state partway through.

```tfx
let expectedScore = 1;

test "score starts at zero" {
    reset();
    expect state.variable("score") == 0;
}

test "space adds one point" {
    start();
    keyDown(" ");
    step(2);
    keyUp(" ");
    expect state.variable("score") == expectedScore, "score should match";
}
```

## Test actions

Actions drive the project without a screen or keyboard. Call them as statements inside a test.

| Action                     | What it does                                                                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `reset()`                  | Restores the project to its initial state and clears captured broadcasts and errors. Fakes stay declared and their call logs are cleared. |
| `start()`                  | Clicks the green flag and starts `when greenFlag` scripts.                                                                                |
| `step()` / `step(n)`       | Advances simulated project time by `n` frames. Defaults to 1 frame.                                                                       |
| `broadcast("name")`        | Sends a broadcast and continues immediately.                                                                                              |
| `broadcastAndWait("name")` | Sends a broadcast and steps frames until its receiving scripts finish.                                                                    |
| `click("Sprite")`          | Clicks one sprite, starting its `when spriteClicked` script.                                                                              |
| `click()`                  | Clicks the stage and every sprite.                                                                                                        |
| `keyDown("key")`           | Holds a key down. Use `" "` for space, `"ArrowUp"` and other arrow strings, or `"a"`.                                                     |
| `keyUp("key")`             | Releases a key. Use the same key string you passed to `keyDown`.                                                                          |

`step` advances frames of project time, not real seconds. The default is 30 frames per second of simulated time. Blocks that wait use those frames, so `control.wait(1)` takes about 30 `step()` frames.

## Assertions

Use `expect` to make a check:

```tfx
expect state.variable("score") == 1;
expect state.variable("score") == 1, "score after one press";
```

- If the expression is false, the test fails with the value it got and expected.
- If you give a message, Fx adds it to the failure detail.
- A test can have as many `expect` statements as you need. It passes when every one is true.

## Reading project state

Use `state.*` queries to inspect the project:

| Query                          | What it returns                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------- |
| `state.variable("name")`       | The current value of a variable, local or global.                               |
| `state.list("name").length`    | The number of items in a list.                                                  |
| `state.list("name").items`     | A copy of the list as an array.                                                 |
| `state.list("name").itemAt(i)` | The item at position `i`, starting at 1.                                        |
| `state.sprite("Cat").x`        | A sprite property: `x`, `y`, `direction`, `visible`, `size`, `costume`.         |
| `state.broadcasted("Ready")`   | True if this test sent that broadcast.                                          |
| `state.errors()`               | Runtime errors captured by this test, as an array. Use `.length` to count them. |
| `state.ticks()`                | Number of frames stepped so far.                                                |
| `state.calls("name")`          | A copy of the recorded positional argument arrays for a fake.                   |
| `state.callCount("name")`      | The number of calls recorded for a fake.                                        |

```tfx
test "the cat moves right" {
    start();
    step(1);
    expect state.sprite("Cat").x > 0;
}

test "the inventory has two items" {
    start();
    expect state.list("inventory").length == 2;
    expect state.list("inventory").itemAt(1) == "sword";
}

test "the game has no runtime errors" {
    start();
    step(5);
    expect state.errors().length == 0;
}
```

State queries work with variables declared inside a sprite too. If two sprites have a local variable with the same name, `state.variable` checks the stage variable first, then sprites; give local variables in different sprites distinct names if tests need to tell them apart.

## Calling project functions

Tests can call functions declared in your project:

- Use `Player.scoreUp()` to call a function in the sprite named `Player`.
- Use `Stage.resetBoard()` to call a stage function.
- If exactly one target declares a function with that name, you can call it bare, such as `scoreUp()`.
- A returning function gives its value back to the test, so you can expect on it.

```tfx
test "the score helper adds points" {
    start();
    expect Player.scoreUp(5) == 5;
    expect state.variable("score") == 5;
}
```

Calling a function does not require `start()` unless the function relies on state that a green flag script sets up.

## Test fakes

Declare fakes in a test file to replace project custom blocks or catalog blocks in tests and in project scripts called by those tests:

```tfx
fake Cat.greet(name) returns "Hi " + name;
fake Cat.cleanup();

test "greeting uses the fake" {
    expect Cat.greet("Ada") == "Hi Ada";
    Cat.cleanup();
    start();
    step(2);
    expect state.callCount("Cat.cleanup") >= 1;
    expect state.calls("Cat.greet")[0][0] == "Ada";
}
```

- Fakes can appear inside test bodies, in shared test functions, or at the top level of a test file.
- A fake with no `returns` gives `0` for a returning block, or does nothing for a command.
- A fake return expression is synchronous. It supports literals, identifiers, arrays, member and index access, unary and binary operators (including `??`), arithmetic, comparisons, `and`, and `or`. Calls are rejected there.
- Fake parameters must match the call's positional arity. Blocks with a body or `else` cannot be faked.
- Duplicate or unknown fakes are test errors. Test helpers, `state.*`, and `generate.*` cannot be faked.
- Faked project procedures and catalog blocks are intercepted from test code and from project scripts. `state.calls` returns recorded arguments; use the declared name (for example `"Cat.greet"`) or the canonical sprite/Stage name.

## Seeds, generators, and replay

Give a test its own seed with `test "name" with seed 42 { ... }`. Without a seed, the test uses the run seed (`--seed`, default `12345`). Each test result reports its effective `seed`; the run result reports `generatorVersion` (`mulberry32-v1`).

Generators use a separate deterministic random stream based on the effective test seed:

| Generator                                          | What it returns                                                                                                      |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `generate.integer(min, max)`                       | An inclusive integer in the range.                                                                                   |
| `generate.number(min, max)`                        | A finite floating-point number in the range.                                                                         |
| `generate.string(minLength, maxLength, alphabet?)` | A string with an inclusive length. The default alphabet is lowercase letters and digits; the maximum length is 1024. |
| `generate.boolean()`                               | `true` or `false`.                                                                                                   |
| `generate.pick(values)`                            | One item from a non-empty array.                                                                                     |

Project `Math.random` also uses the effective test seed, but through a separate stream. On failure, the test result includes `generated` (the last 20 generated values) and `generatedCount` (the total number generated). Replay a failure with the same effective seed: test order and selection do not change that test's input stream. `fx test` prints a replay command with `--seed` and `--filter` for failed tests.

## Running tests

```bash
fx test
fx test test/score.test.tfx
fx test --filter score
```

| Option                        | What it does                                                 |
| ----------------------------- | ------------------------------------------------------------ |
| `files...`                    | Run only these test files, relative to the project.          |
| `-c`, `--config <path>`       | Use a specific config file.                                  |
| `-t`, `--filter <text>`       | Only run tests whose name or file contains the text.         |
| `--timeout <ms>`              | Per-test timeout in milliseconds. Default is 1000.           |
| `--seed <number>`             | Seed the random generator. Default is 12345, so runs repeat. |
| `--ticks-per-second <number>` | Frames per second of simulated time. Default is 30.          |
| `--slow`                      | Run tests asynchronously so async extensions can finish.     |
| `--allow-project-extensions`  | Trust this project's unsandboxed extensions for this run.    |
| `--allow-external-io`         | Allow network access during tests.                           |

The defaults are repeatable: the same seed and frame rate produce the same random numbers and timing every run. A failed test result shows its seed, its last generated values, and a replay command.

### Test settings in fx.yaml

With the `tests` feature enabled, you can change defaults in your config instead of passing flags every time:

```yaml
fx:
  features:
    tests:
      enabled: true
      pattern: 'test/**/*.test.tfx'
      seed: 12345
      timeout: 1000
      ticksPerSecond: 30
      failOnRuntimeError: true
      slow: false
```

Command-line flags override these settings for that run.

## Common problems

- **A test fails because a script hasn't finished yet.** Add more `step()` frames, or use `broadcastAndWait("name")` when you send a message.
- **A key press doesn't trigger.** Use the keyboard key string: `keyDown(" ")` for space, `keyDown("ArrowUp")` for the up arrow, or `keyDown("a")` for a letter. Then call `step(...)` frames and `keyUp(...)` with the same string.
- **A sprite function is not found.** Check the sprite name and declaration. Sprite functions can only use their own sprite's data.
- **The test times out.** Increase `--timeout`, or look for a loop that never ends or a `waitUntil` that never becomes true.
- **A JSON variable reads as text.** JSON values are stored as JSON text inside a variable. Use `json.get(...)` inside a project function, or compare the text with `state.variable`.

## Exit codes

| Code | Meaning                                                         |
| ---- | --------------------------------------------------------------- |
| `0`  | All tests passed.                                               |
| `1`  | One or more tests failed.                                       |
| `2`  | A setup, language, build, or config error stopped the test run. |

Next, run a scripted project without tests using [fx run](/tools/running).
