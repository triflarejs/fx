---
title: Extensions
description: Add new blocks and events with project extensions, and learn how Fx loads and trusts them.
---

PenguinMod extensions add new blocks and events to a project. Fx can use two
kinds of extensions:

- **Feature extensions** that ship with Fx: `json` and `temporaryvariables`.
  Their files are written into your project by `fx feature enable`.
- **Custom extensions**: JavaScript files that follow PenguinMod's extension
  format, either written by you or downloaded from somewhere.

This page is about custom extensions. For feature extensions, see
[Features](/extensions/features).

## Add a custom extension

The recommended way is to vendor the extension with `fx vendor`:

```bash
fx vendor add https://example.com/my-extension.js --name myExtension
```

Or from a local file:

```bash
fx vendor add ./my-extension.js --name myExtension
```

Vendoring does three things:

1. Copies the extension code into your project, by default under
   `extensions/<name>.js`.
2. Adds an entry under `vendor:` in `fx.yaml`.
3. Records the file hash in `fx.lock`, so later builds notice if the extension
   changes unexpectedly.

The extension is now part of your project. You can commit the `.js` file,
`fx.yaml`, and `fx.lock`. Builds no longer need to download anything.

See [Vendoring extensions](/extensions/vendoring) for the full `fx vendor`
command set.

## Use extension blocks

Extension blocks are called like any other block. The category is the
extension's **ID**, and the block name is the block's opcode:

```tfx
when greenFlag {
    myExtension.greet("Ada");
}
```

Find the exact names with `fx catalog`:

```bash
fx catalog myExtension
fx catalog greet
```

`fx check` and `fx build` load your vendored extension to read its block list.
Until the extension loads, Fx can't compile calls to its blocks (`FX709`).

Extension events work as hats:

```tfx
when myExtension.onGreeting(name) {
    looks.say(operators.join("Hello, ", name));
}
```

## How Fx loads an extension

When you check or build, Fx:

1. Reads the vendored extension file (or the feature file, for bundled features).
2. Runs the extension's setup code in a safe sandbox to read the blocks and
   events it registers.
3. Checks that the extension's source still matches `fx.lock`.
4. Adds the extension ID to the built project so PenguinMod loads it when the
   project opens.

The extension's blocks only run inside PenguinMod or the headless VM during
tests and runs; Fx does not execute your game code at build time.

A good extension:

- Registers itself with `Scratch.extensions.register(...)`.
- Provides a `getInfo()` that returns an `id` and its `blocks`.
- Uses plain JavaScript that runs in a browser or in Fx's sandbox.

If an extension fails to load, Fx shows a warning or error with the reason. A
broken extension should not stop the rest of the project from being checked.

## Sandboxes and trust

Extensions run with different levels of access:

| Mode        | What it means                                                                           |
| ----------- | --------------------------------------------------------------------------------------- |
| Sandboxed   | The default. The extension runs in a restricted sandbox with no network or file access. |
| Unsandboxed | The extension runs with full access. Use only for code you trust.                       |

For an unsandboxed extension, you need to do two things:

1. Mark it as trusted in your project config, using `unsandboxed: true` on its
   `vendor` entry (or list its ID in `project.unsandboxed`).
2. Set `fx.security.extensions: unsandboxed` in `fx.yaml`.

```yaml
fx:
  security:
    extensions: unsandboxed
vendor:
  myExtension:
    url: ./my-extension.js
    file: extensions/myExtension.js
    unsandboxed: true
```

When both are set, checks and builds allow the extension. During `fx test` and
`fx run`, pass `--allow-project-extensions` to trust the project's
unsandboxed extensions for that run. During checks and builds, remote
extension sources may also need network permission; see
[Security](/configuration/security).

Without the trust settings, Fx reports that the extension needs unsandboxed
access and tells you how to allow it.

## Extension config reference

Custom extensions live under `vendor:` in `fx.yaml`. Each entry needs a name and
either a URL/source or a file:

```yaml
vendor:
  myExtension:
    url: https://example.com/my-extension.js
    file: extensions/myExtension.js
    unsandboxed: false
    volatile: false
```

An entry can also be a plain string, treated as the source URL or path:

```yaml
vendor:
  myExtension: https://example.com/my-extension.js
```

| Key           | What it does                                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------------------------------- |
| `url`         | Web address of the extension source. Use `fx vendor update` to refresh it.                                            |
| `source`      | Same as `url`, for local paths or URLs.                                                                               |
| `path`        | Path to a local extension file.                                                                                       |
| `file`        | Where the vendored copy lives. Defaults to `<vendorDir>/<name>.js`.                                                   |
| `unsandboxed` | Set `true` when the extension needs full access.                                                                      |
| `volatile`    | Set `true` for extensions served from localhost during development, so changes are picked up without a lock mismatch. |

`vendorDir` defaults to `extensions`. Change it with:

```yaml
fx:
  vendorDir: my-extensions
```

## Where to put extension code

- Commit vendored extension `.js` files and `fx.lock` with your project.
- Do not edit a vendored file by hand unless you also update `fx.lock`; use
  `fx vendor verify` to check.
- Keep trusted and untrusted extensions separate: only mark an extension
  `unsandboxed` when you know what its code does.

Next, manage extensions in detail with [Vendoring](/extensions/vendoring).
