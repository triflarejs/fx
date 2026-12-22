---
title: Vendoring extensions
description: Add, update, verify, and remove vendored extension files with fx vendor.
---

Vendoring means keeping a copy of an extension inside your project and
recording its hash. That makes builds repeatable and offline-friendly: everyone
who builds the project gets the same extension code.

## Quick start

```bash
fx vendor add https://example.com/extension.js --name myExtension
fx vendor list
fx vendor verify
```

`fx vendor add` copies the extension into `extensions/myExtension.js`, adds it
under `vendor:` in `fx.yaml`, and writes its hash to `fx.lock`.

Now use the extension in your code:

```tfx
when greenFlag {
    myExtension.start();
}
```

## Actions

Run `fx vendor <action> [source]`.

| Action     | What it does                                                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list`     | Shows the extensions recorded in `fx.lock`. This is the default action.                                                                                             |
| `add`      | Adds a new extension from a URL or local file, writes it to your project, and creates a lock entry.                                                                 |
| `install`  | Fetches remote extensions from `vendor` entries and writes their files if needed. Also writes extension files for enabled extension features when they are missing. |
| `update`   | Like `install`, but reports and updates remote extensions whose content changed.                                                                                    |
| `outdated` | Checks remote extensions against `fx.lock` and warns when newer content is available. It doesn't change files.                                                      |
| `verify`   | Checks every locked extension file for existence and a matching SHA-256 hash.                                                                                       |
| `remove`   | Removes an extension's config entry, lock entry, and vendored file.                                                                                                 |
| `migrate`  | Upgrades old vendor and feature configuration to the current shape.                                                                                                 |

### Add an extension

```bash
fx vendor add ./my-extension.js
fx vendor add ./my-extension.js --name math
fx vendor add https://example.com/tools.js --name tools
```

- The name defaults to the file name without `.js`. Use `--name` to choose a
  different name. The name becomes the category for the extension's blocks.
- The file is written to `extensions/<slug>.js` by default. Use `fx.vendorDir` to
  change the folder.
- If the target file already exists, `--force` overwrites it.
- For a local file, the recorded source is the path you passed. Copy that file
  into the repository if other people need to build the project.

### Install and update

```bash
fx vendor install
fx vendor update
fx vendor update --dry-run
```

`install` and `update` look at every entry under `vendor:`:

- For a **remote** entry (`http://` or `https://`), Fx fetches the source,
  compares its hash with `fx.lock`, and writes the file and lock entry when the
  content is new or changed.
- For a **local** entry, Fx only checks whether the vendored file exists and
  reports it as present or missing. It does not copy local sources for you.
- For each enabled extension feature (`json` or `temporaryvariables`), `install`
  also writes its bundled extension file if it is missing.
- `--dry-run` reports what would happen without writing files.
- Missing local files produce a `W_VENDOR_MISSING` warning.

### Check for outdated extensions

```bash
fx vendor outdated
```

`outdated` fetches remote sources and compares them to your locked hashes. It
never changes files or `fx.lock`. If something changed upstream, it reports a
warning (`W_VENDOR_OUTDATED`) so you can review the change and run
`fx vendor update`.

### Verify locked files

```bash
fx vendor verify
```

`verify` reads `fx.lock` and checks that each file exists and matches its
recorded SHA-256 hash. If a file was edited, deleted, or replaced, it exits
with code 1 and reports `E_VENDOR_VERIFY`. That protects you from accidentally
building with different extension code.

### Remove an extension

```bash
fx vendor remove myExtension
```

This removes the `vendor` entry, its `fx.lock` entry, and the vendored file.
Remove calls to the extension's blocks from your code first.

### Migrate old configuration

```bash
fx vendor migrate
```

Use this if you have an older project with vendor or feature config in the old
layout. It upgrades the config and reports conflicts as warnings. `fx migrate`
runs the same migration as part of upgrading a whole project.

## Where vendor settings live

In `fx.yaml`:

```yaml
fx:
  vendorDir: extensions
  security:
    extensions: sandboxed

vendor:
  math:
    url: https://example.com/math.js
    file: extensions/math.js
    unsandboxed: false
  localTools: ./tools/local.js
```

| Setting / key    | What it does                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| `fx.vendorDir`   | Folder for new vendored files. Default is `extensions`.                                                  |
| `vendor.<name>`  | Entry for one extension. The name is the block category prefix.                                          |
| `url` / `source` | Where the extension comes from. For a local file, a path or `file:` URL.                                 |
| `path`           | Local extension path.                                                                                    |
| `file`           | Vendored copy path, relative to the project. Default `<vendorDir>/<slug>.js`.                            |
| `unsandboxed`    | Set `true` if this extension needs full access.                                                          |
| `volatile`       | Set `true` for a localhost development source whose changes should be picked up without a lock mismatch. |

`fx.lock` stores the locked details:

```json
{
  "version": 1,
  "extensions": {
    "math": {
      "source": "https://example.com/math.js",
      "file": "extensions/math.js",
      "sha256": "…",
      "fetched": "2026-01-01T00:00:00.000Z"
    }
  }
}
```

Commit `fx.lock` and the vendored files whenever you want a reproducible build.

## Flags

| Flag             | Applies to          | What it does                                   |
| ---------------- | ------------------- | ---------------------------------------------- |
| `-c`, `--config` | all actions         | Use a specific config file.                    |
| `--name <name>`  | `add`               | Name the extension. Defaults to the file name. |
| `--force`        | `add`               | Overwrite an existing file.                    |
| `--dry-run`      | `install`, `update` | Show what would change without writing files.  |

## Common problems

- **A vendored file is edited and check/build complains about a hash:** restore
  the file, or if the change is intentional, update the lock with
  `fx vendor update` or re-add it with `fx vendor add --force`. Run
  `fx vendor verify` to see which files don't match.
- **`fx vendor add` says the file exists:** pass `--force` to overwrite, or pick
  a new `--name`.
- **A remote extension can't be fetched:** check your network and URL. Local
  or self-hosted files can be added directly from a path.
- **A check/build says network access is not allowed:** either vendor the
  extension so a local file is used, or allow network for extension sources in
  [security settings](/configuration/security).

Next, learn about bundled features in [Features](/extensions/features).
