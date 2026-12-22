---
title: Troubleshooting
description: Fix common errors and understand what Fx diagnostics mean.
---

Most Fx errors tell you the file, line, and column, and many include a rule or
event code such as `FX701` or `E_BUILD`. Start with the message, then check
this page for the fix.

## Read an error first

Run the simplest check that shows the problem:

```bash
fx check
```

A diagnostic looks like this:

```text
src/main.tfx:14:9  error FX201: Unknown variable "scroe"
```

- `src/main.tfx:14:9` is the file, line, and column.
- `FX201` is a lint rule or error code.
- The message says what is wrong.

Add `--verbose` for more detail, or `--json` if you are parsing output with
another tool.

## Project and source problems

| Message or code                         | Likely cause and fix                                                                                                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unknown variable `"..."`                | The name is misspelled, has different capitals, or was declared inside a sprite when a stage script uses it. Declare variables at the top level of the sprite or stage. |
| Unknown block or function `"..."`       | The block name is wrong or its extension is not loaded. Search `fx catalog`, check capitals, and add the extension.                                                     |
| Unknown list `"..."`                    | Declare the list with `list` at the top level of the right sprite or stage.                                                                                             |
| Statements must be inside a script      | Move `if`, calls, and assignments inside a `when ... { }` script or function.                                                                                           |
| Variables go at the top level           | Regular `let`, `list`, and `function` declarations can't be inside a `when` script. Move them out.                                                                      |
| Duplicate sprite `"Cat"`                | Two plain `sprite "Cat"` blocks exist. Rename one, delete one, or enable `partialSprites` and use `partial sprite`.                                                     |
| `partial sprite` is not allowed         | Enable the feature with `fx feature enable partialSprites`.                                                                                                             |
| No code after `return` or stop          | A terminal statement has something after it. Move the statements above it or remove them (`FX101`).                                                                     |
| A `returning function` must return      | Add a `return value;` on every path, including inside `if` branches (`FX308`).                                                                                          |
| Can't return a value from this function | Add `returning` before `function`, or remove the value after `return` (`FX309`).                                                                                        |
| A warp function uses a waiting block    | Remove the waiting block or remove `warp` (`FX506`).                                                                                                                    |
| JSON is not available                   | Enable the feature with `fx feature enable json`, keep `extensions/fx-json.js` in the project, and check the path in `fx.features.json`.                                |
| `null` only valid inside a JSON value   | Move `null` into an object or array literal.                                                                                                                            |
| JSON method calls are not supported     | Use `json.arrayPush(value, array)` and assign the result back instead of `array.push(...)`.                                                                             |
| Temporary variables are not available   | Enable the feature with `fx feature enable temporaryvariables`.                                                                                                         |
| Temporary variable name starts with `$` | Regular variable and list names can't start with `$`; those names are reserved (`FX214`).                                                                               |
| Division by zero                        | Avoid dividing or using `%` by a constant zero (`FX404`).                                                                                                               |

## Asset problems

### Missing asset (`FX701`)

Fx can't find a costume or sound file. Paths are relative to the `.tfx` file
that declares them.

```tfx
costumes: {
    cat: "../assets/cat.svg"
};
```

From `src/main.tfx`, `../assets/cat.svg` means `assets/cat.svg` at the project
root. Check the file name, extension, and capitals.

If you just ran `fx sprite add`, remember that decompiled paths use the archive's
own asset names. Update them to match the files copied into `assets/`.

### Unsupported asset format (`FX702`)

Use SVG, PNG, or JPG for costumes, and WAV or MP3 for sounds. Other files may
still be added, but the editor might not show or play them.

### Unused asset (`FX703`)

A file in `assets/` isn't used by any costume or sound. Reference it or remove
it. Files used through a sprite or stage count; file names inside JSON are just
text as far as Fx knows.

## Configuration problems

| Problem                               | Fix                                                                        |
| ------------------------------------- | -------------------------------------------------------------------------- |
| Config file not found                 | Run from the project folder or pass `-c path/to/fx.yaml`.                  |
| Unknown config key (`FX710`)          | Check the spelling. Use the sections in [fx.yaml](/configuration/fx-yaml). |
| Deprecated key (`FX711`)              | Switch to the current key or run `fx migrate --dry-run` then `fx migrate`. |
| `fx.lint` rule or preset not known    | Use a preset from [Lint rules](/reference/lint-rules) and a real rule ID.  |
| `package:` section seems ignored      | Fx 3 uses `fx package` flags, not the old `package:` config block.         |
| Duplicate or conflicting feature keys | Keep settings under `fx.features`; run `fx feature migrate`.               |

## Extension problems

| Problem                            | Fix                                                                                                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extension not loaded (`FX708`)     | Check the file exists, the vendor entry is right, and the extension ID matches.                                                                                     |
| Unknown block from an extension    | Load the extension first, then find its block names with `fx catalog <id>`.                                                                                         |
| Hash mismatch for a vendored file  | Restore the file, or if the change is intentional, run `fx vendor update` or re-add it with `--force`. Run `fx vendor verify`.                                      |
| Extension needs unsandboxed access | Mark it trusted in `vendor` (`unsandboxed: true`) or `project.unsandboxed`, and set `fx.security.extensions: unsandboxed`. See [Security](/configuration/security). |
| Extension source cannot be fetched | Allow network in security settings or vendor the file locally so no download is needed.                                                                             |
| Feature file is missing            | Run `fx feature update json` or `fx feature update temporaryvariables` to write it.                                                                                 |
| Tests or runs reject an extension  | Pass `--allow-project-extensions` for projects you trust.                                                                                                           |
| Test or run needs network          | Pass `--allow-external-io`, or set `fx.security.network: true` in `fx.yaml`.                                                                                        |

## Test and run problems

- **A test fails before any action:** Check the test file rules. Test files can
  only contain `test` blocks, shared variables and lists, and shared helper
  functions.
- **Scripts haven't moved after `start()`:** Call `step()` or `step(n)` to
  advance frames. Use `broadcastAndWait("name")` for a message whose listeners
  must finish.
- **A key press does nothing:** Call `keyDown(" ")` for space, `keyDown("ArrowUp")` for the up arrow, or `keyDown("a")` for a letter. Step frames, then call `keyUp` with the same string. Test actions use keyboard key strings, not block menu names.
- **A function can't be found:** Call `Sprite.fn()` or `Stage.fn()`. Bare
  `fn()` works only when exactly one target declares that function.
- **A test times out:** Increase `--timeout`, and check for a loop that never
  ends or a `waitUntil` that never becomes true.
- **JSON variable reads as text:** JSON values are stored as JSON text in a
  variable. Use `json.get` in a project function, or compare the JSON text.
- **`fx run` can't find `main`:** Add exactly one `function main()` across your
  run files. It takes no parameters.
- **`run.prompt` fails without a terminal:** Pipe answers into standard input,
  for example `printf 'Alice\n' | fx run`, or pass a prompt value through the
  runtime API.
- **`run.stop()` doesn't stop the rest of the function:** Use `return;` to
  leave immediately.
- **Async extension work doesn't finish in tests:** Try `fx test --slow`.
- **Random results differ between runs:** Pass `--seed <number>` to make
  `operators.random` repeatable.

## Preview problems

- **Port 3000 is busy:** Fx tries the next 20 ports automatically and prints
  the address it actually uses. Use `--strict-port` to make a busy port an
  error, or `--port 4000` to choose another.
- **The editor can't load the project:** Keep the terminal running, open the
  exact URL printed by `fx open` or `fx dev`, and check that a firewall isn't
  blocking the local port.
- **Other devices can't reach the preview:** Use `fx dev --lan` (or
  `fx open --lan`). Only use it on networks you trust.
- **Changes don't show up in `fx open`:** `fx open` builds once. Use `fx dev`
  for automatic rebuilds on save, then reload the project in the editor.

## Build and package problems

- **`fx build src/main.tfx` ignores my other files:** Passing a file builds only
  that file. Run `fx build` with no file argument from the project folder.
- **`fx package --target none` writes nothing:** That is what `none` means: it
  validates/builds for packaging without writing a file.
- **A decompiled project can't find its assets:** `fx decompile` does not
  extract assets. Unpack the archive, copy files into your project, and fix the
  paths. See [Decompiling](/tools/decompiling).
- **A decompiled file uses `json.*` but JSON isn't enabled:** Run
  `fx feature enable json`.
- **Old decompiled settings are ignored:** Archive settings are written as a
  comment in the source; copy them into `fx.yaml` by hand.

## Launcher and install problems

| Error or code                                              | Fix                                                                                                      |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `fx: command not found`                                    | Add `~/.fx/bin` (or your install folder) to `PATH`, then open a new terminal.                            |
| `Error loading shared library libstdc++.so.6` on Alpine    | Run `apk add libstdc++` and try again. The musl build needs the C++ runtime.                             |
| A read-only home folder fails with `EACCES` or `ENOENT`    | Use a current release. Normal commands run without writing to `FX_HOME`.                                 |
| `FX_E_NO_VERSION`                                          | Install a version with `fx self install <version> --default`, pin `fx.version`, or pass `--fx-version`.  |
| `FX_E_NOT_INSTALLED`                                       | Run `fx self install <version>`, or pass `--fx-version <version>` so the launcher can fetch it.          |
| `FX_E_PIN_LATEST`                                          | Change `fx.version` in `fx.yaml` to an exact version or range.                                           |
| `FX_E_UNSUPPORTED`                                         | Use Fx 3 or newer. Fx 1 and Fx 2 are not supported by the Fx 3 launcher.                                 |
| `FX_E_CHECKSUM`                                            | The download was corrupted or from an unexpected source. Check your network and release URL, then retry. |
| `FX_E_YANKED`                                              | That release was withdrawn. Choose another version.                                                      |
| `FX_E_LOCKED`                                              | Another install is in progress. Wait for it to finish, then retry.                                       |
| `FX_E_MANIFEST`                                            | Check your network, proxy, and release URL. The manifest must use HTTPS (HTTP is allowed for localhost). |
| Checksum mismatch or network error during `fx self update` | Try again, or point `fx self config set release-url <url>` at a reachable mirror.                        |

For the full launcher behavior, see
[Versions and the launcher](/reference/version-manager).

## Still stuck?

1. Run `fx check` and read the first error only. Fixing one error often removes
   several later ones.
2. Run `fx fmt` and `fx lint --fix` to clean up easy problems.
3. Reduce the problem: comment out scripts or copy a small example into a new
   project made with `fx init`.
4. Check the command options with `fx <command> --help`.
5. Use `--verbose` to see more detail about what Fx tried.
