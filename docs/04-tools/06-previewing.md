---
title: Previewing in the editor
description: Use fx open and fx dev to load your build in the PenguinMod editor, with automatic rebuilds while you edit.
---

The fastest way to try a project is to open it in the PenguinMod editor. Fx starts a small local web server and gives the editor a link to your built project.

## One-time preview: fx open

```bash
fx open
```

`fx open` builds the project once, starts a local server, and opens the PenguinMod editor in your browser with the project loaded. It does not watch files for changes. If you edit your source, run `fx open` again or use `fx dev`.

- The input can be a project folder or a source file. `.pmp` archives are not accepted here; use the editor or `fx build` for those.
- Use `--no-open` if you want the link printed without launching a browser.

## Live preview: fx dev

```bash
fx dev
```

`fx dev` builds the project, serves it, and watches your source files, config file, and `assets/` folder. When you save a change, Fx rebuilds and reuses unchanged targets from an in-memory cache. Reload the project in the PenguinMod editor to pick up the new build.

If a rebuild has an error, Fx shows the error and keeps serving the last good build, so the editor still has something to load while you fix it.

## Server options

Both `fx open` and `fx dev` accept these options:

| Option                  | What it does                                                               |
| ----------------------- | -------------------------------------------------------------------------- |
| `input`                 | Source file or project directory. Defaults to the current project.         |
| `-c`, `--config <path>` | Use a specific config file.                                                |
| `-p`, `--port <number>` | Port to use. Default is 3000.                                              |
| `--host <address>`      | Address to listen on. Default is `127.0.0.1` (this computer only).         |
| `--lan`                 | Listen on `0.0.0.0` so other devices on your network can reach the server. |
| `--strict-port`         | Fail if the chosen port is busy. Without this, Fx tries the next 20 ports. |
| `--open`                | Open the editor in your browser. This is the default.                      |
| `--no-open`             | Print the link instead of opening a browser.                               |
| `--no-cache`            | Ignore the build cache. `fx dev` disables its in-memory cache.             |
| `--timings`             | Show compile stage timings.                                                |

> **Caution:** `--lan` exposes the preview server to your local network. Use it only on networks you trust.

## What the server serves

When the server is running, you can visit these paths:

- `/project.pmp` — the current build.
- `/<slug>.pmp` — the same build under the project's slug name, such as `/my-game.pmp`.
- `/project.sb3` — the same build with an `.sb3` file name.
- `/` — a small page with a download link and a link to the PenguinMod editor.

The editor link looks like this:

```text
https://penguinmod.com/editor?project_url=http%3A%2F%2F127.0.0.1%3A3000%2Fproject.pmp
```

The project is served from your computer; your source files are not uploaded.

## Choosing a port

If port 3000 is in use, Fx tries 3001, 3002, and so on, up to 20 ports, and prints the address it actually uses. To make a busy port an error instead, use:

```bash
fx open --strict-port
```

To choose a different starting port:

```bash
fx dev --port 4000
```

## Stop the server

Press `Ctrl+C` in the terminal to stop the server when you are done.

## Preview vs build

`fx open` and `fx dev` build in memory for the preview server. They don't replace your normal build output. When you want a `.pmp` file to keep or share, run [fx build](/tools/building-and-packaging).

Next, learn about [building and packaging](/tools/building-and-packaging).
