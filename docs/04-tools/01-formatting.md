---
title: Formatting
description: Keep .tfx files tidy with fx fmt, --check, and stdin/stdout mode.
---

Good formatting makes code easier to scan, review, and compare in Git. Fx has a
built-in formatter that changes only layout and whitespace, never behavior.

## Format your project

From the project folder, run:

```bash
fx fmt
```

With no file argument, `fx fmt` formats every `.tfx` file in the project,
including test and run files. Changes are written back to the files.

To format one file or a folder:

```bash
fx fmt src/main.tfx
fx fmt src
```

## What fx fmt does

- Indents blocks with 4 spaces.
- Puts opening braces on the same line as the block header.
- Breaks statements and declarations onto clear lines.
- Normalizes spacing around operators, commas, and braces.
- Keeps your comments where they belong.
- Leaves names, block calls, and logic alone. If a file has a syntax error,
  the formatter reports it instead of rewriting broken code.

## Check formatting without changing files

Use `--check` in scripts, CI, or pre-commit hooks:

```bash
fx fmt --check
```

If any file needs formatting, `fx fmt --check` exits with code 1 and lists the
files. Run `fx fmt` to fix them, then commit the result.

## Editor and pipe integration

`--stdin` reads code from standard input and writes formatted code to standard
output. That is useful for formatting one buffer in an editor:

```bash
fx fmt --stdin < src/main.tfx
```

`--stdout` formats one file and prints the result instead of changing the file:

```bash
fx fmt src/main.tfx --stdout
```

Rules for these flags:

| Option           | What it does                                                      |
| ---------------- | ----------------------------------------------------------------- |
| `--check`        | Reports files that would change and exits 1 if any need changes.  |
| `--stdin`        | Reads source from standard input and writes formatted code out.   |
| `--stdout`       | Prints formatted code for one file; requires a single file input. |
| `-c`, `--config` | Uses a specific config file.                                      |

You can't combine `--check` with `--stdout`. `--stdout` needs exactly one file
argument.

## Example

Unformatted:

```tfx
let score = 0;
when greenFlag{repeat(3){score+=1
looks.sayForSecs(operators.join("Score: ",score),1);}}
```

After `fx fmt`:

```tfx
let score = 0;
when greenFlag {
    repeat (3) {
        score += 1;
        looks.sayForSecs(operators.join("Score: ", score), 1);
    }
}
```

Next, catch likely mistakes with [linting](/tools/linting).
