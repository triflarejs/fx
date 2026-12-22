---
title: Security
description: Control network access, filesystem access, and trust for extensions and test runs.
---

Fx builds and runs code from your project and from extensions. By default it
uses the strictest settings: no network access, no filesystem access, and
extensions sandboxed. This page explains each setting and when to relax it.

## The defaults

```yaml
fx:
  security:
    network: false
    filesystem: false
    extensions: sandboxed
```

| Setting      | Default     | What it controls                                                                       |
| ------------ | ----------- | -------------------------------------------------------------------------------------- |
| `network`    | `false`     | Fetching remote extension sources and allowing network access in the headless runtime. |
| `filesystem` | `false`     | Allowing project code to read the host project directory in the headless runtime.      |
| `extensions` | `sandboxed` | How project extensions run: in a restricted sandbox, or with full access.              |

Keep the defaults for shared or downloaded projects. Only relax a setting when
you understand the code that needs it.

## Extensions and trust

Extensions are JavaScript, so they can do more than normal blocks. Fx can load
an extension in two modes:

- **Sandboxed:** setup code runs in a restricted sandbox, which is enough to
  read the block list for normal extensions. No network or file access.
- **Unsandboxed:** the extension runs with full access to the environment. Some
  extensions need this to work, but it gives the code a lot of power.

### Allow an unsandboxed extension in a build or check

Two things must both be true:

1. The extension is marked as trusted in your project:
   - Set `unsandboxed: true` on its `vendor` entry, **or**
   - Add the extension's ID to `project.unsandboxed`.
2. `fx.security.extensions` is set to `unsandboxed`:

```yaml
project:
  unsandboxed:
    - myExtension

fx:
  security:
    extensions: unsandboxed

vendor:
  myExtension:
    url: ./my-extension.js
    file: extensions/myExtension.js
    unsandboxed: true
```

Use one of the two trust markers; using both is fine and makes the intent
clear.

If the extension needs unsandboxed access but trust isn't configured, Fx stops
with a message that explains how to allow it.

### Trust extensions during tests and runs

`fx test` and `fx run` also respect your trust settings. For a one-off run, use
the `--allow-project-extensions` flag:

```bash
fx test --allow-project-extensions
fx run --allow-project-extensions
```

This trusts the project's unsandboxed extensions for that command only. Use it
when you trust the project you are testing.

## Network access

`fx.security.network` is off by default.

- When Fx needs to fetch a remote extension source during checking or building,
  network access must be allowed. Vendoring the extension into your project and
  using the local file avoids remote fetches.
- In the headless runtime used by tests and runs, network access is allowed when
  `fx.security.network: true` is in the project config, or for one command with
  `--allow-external-io`:

```bash
fx test --allow-external-io
fx run --allow-external-io
```

The flag works by itself; it does not need `fx.security.network: true`.

> **Tip:** `fx vendor add <url>` downloads the source when you run it. After
> the file is vendored and locked, builds and tests use the local copy.

## Filesystem access

`fx.security.filesystem` is off by default. Leave it off unless project code in
a headless test or run genuinely needs to read files from the project folder.
Most projects never need this.

## Good habits

- **Vendor extensions you rely on.** A local, locked file is easier to review
  and doesn't change without notice.
- **Keep extension files small and readable.** Read code before marking it
  unsandboxed.
- **Never mark an unknown extension unsandboxed** just to make an error go away.
- **Use `--allow-project-extensions` and `--allow-external-io` only when you
  trust the project and understand what it does.
- **Commit `fx.lock`.** Then `fx vendor verify` can catch unexpected changes to
  vendored files.
- **Be careful with `--lan` in previews.** It makes your local preview server
  reachable from your network. See [Previewing in the editor](/tools/previewing).

## What the launcher protects

The version launcher is a separate trust layer:

- Release downloads are verified with SHA-256.
- The manifest must use HTTPS, except for localhost development URLs.
- `FX_ALLOW_FILE_URL` must be set to allow `file:` manifest URLs for local
  testing.

See [Versions and the launcher](/reference/version-manager) for details.

Next, look up any command in the [Command reference](/reference/commands).
