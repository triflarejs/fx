---
title: Running a project headlessly
description: Use fx run and run files for scripted, text-based project runs with print, warnings, and assertions.
---

Tests check small behaviors. `fx run` is for a scripted run of your project:
you write a `main` function that drives the project and prints progress or
results to the terminal. The run build includes your normal project files, so
`main` can send broadcasts that start sprite scripts and read the results.

## Write a run file

Create `run/main.run.tfx`:

```tfx
let count = 0;

function showCount() {
    run.print(operators.join("Count is ", count));
}

function main() {
    run.print("Starting");
    run.assert(count == 0, "count starts at zero");
    count += 1;
    showCount();
    run.print("Done");
}
```

Run it:

```bash
fx run
```

You should see a short summary with the printed lines, warnings, and exit code.

## How run files work

- Run files match `run/**/*.run.tfx` by default.
- The run build combines your normal project files with the run files. Sprites,
  the stage, and scripts from your project are available. Run files themselves
  only declare shared variables, lists, helper functions, and the entry point.
- A run can span several files, including helper-only files.
- Exactly one `function main()` across all run files is required. It takes no
  parameters and is the entry point.
- Run files can't declare sprites, the stage, tests, or event hats, and can't
  have top-level statements.
- Run files are not included in a normal `fx build` output.
- `main()` runs on the stage, so it can call stage helpers and catalog blocks.
  Use `events.broadcast(...)` or `events.broadcastAndWait(...)` to start scripts
  in your sprites and stage.

You can also pass specific files:

```bash
fx run run/main.run.tfx
```

## Run commands

`run.*` blocks are built-in tools for run files. In a normal project build they
do nothing, so you can put them in helper code safely.

| Block                            | What it does                                                                              |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| `run.print(text)`                | Prints text to standard output.                                                           |
| `run.warn(text)`                 | Prints a warning (`W_RUN`). It does not fail the run.                                     |
| `run.error(text)`                | Records an error and fails the run with exit code 1.                                      |
| `run.assert(condition, message)` | Fails the run with an assertion error when `condition` is false. The message is optional. |
| `run.prompt(text)`               | Prints a prompt and reads a line of input. Returns the text.                              |
| `run.stop()`                     | Asks the run to stop.                                                                     |

> **Note:** `run.stop()` stops the run, but other statements that are already
> in the same step can still run after it. Use `return;` inside `main()` when
> you want to leave immediately and skip the rest of the function.

```tfx
let name = "";

function main() {
    name = run.prompt("Your name? ");
    if (name == "") {
        run.warn("No name given; using guest.");
        name = "Guest";
    }
    run.print(operators.join("Hello, ", name));
}
```

`run.prompt` reads input from the terminal when one is attached. In scripts,
Docker, and CI, you can pipe answers into standard input instead:

```bash
printf 'Alice\n' | fx run
```

Each call reads one line. At the end of the input, `run.prompt` returns an empty
string. If the run does not need input, do not call `run.prompt`.

## Options

| Option                        | What it does                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------- |
| `files...`                    | Run only these run files, relative to the project.                           |
| `-c`, `--config <path>`       | Use a specific config file.                                                  |
| `--timeout <ms>`              | Wall-clock limit for the whole run in milliseconds. Default is 5000.         |
| `--seed <number>`             | Seed the random generator. Default is 12345.                                 |
| `--ticks-per-second <number>` | Frames per second of simulated time. Default is 30.                          |
| `--allow-project-extensions`  | Trust this project's unsandboxed extensions for this run.                    |
| `--allow-external-io`         | Allow network access during the run, even when `fx.security.network` is off. |

### Run settings in fx.yaml

With the `run` feature enabled, you can store defaults in your config:

```yaml
fx:
  features:
    run:
      enabled: true
      pattern: 'run/**/*.run.tfx'
      seed: 12345
      timeout: 5000
      ticksPerSecond: 30
      failOnRuntimeError: true
```

Command-line flags override these settings.

## Print, warn, error, and assert

- Use **`run.print`** for normal output.
- Use **`run.warn`** for something suspicious that does not stop the run. Warnings
  are counted in the summary.
- Use **`run.error`** when a problem should make the run fail.
- Use **`run.assert`** when a condition must be true. Pass a message that tells
  the reader what went wrong.

```tfx
let health = 100;

function main() {
    health -= 25;
    run.print(operators.join("Health: ", health));
    run.assert(health == 75, "health should drop by 25");
}
```

## Exit codes

| Code | Meaning                                                                  |
| ---- | ------------------------------------------------------------------------ |
| `0`  | The run finished without errors.                                         |
| `1`  | The run failed: an assertion, `run.error`, runtime error, or timeout.    |
| `2`  | A setup, load, build, or config error stopped the run before it started. |

## Advanced host endpoints

The catalog also has advanced blocks named under `http`, `net`, `fs`, and
`host.call` for programs embedded in a trusted host application. The `fx run`
CLI does not provide an endpoint broker for them, so calls to those blocks are
reported as unsupported. Normal projects and CLI runs should use ordinary
blocks instead.

Next, preview your project in the real editor with [Previewing](/tools/previewing).
