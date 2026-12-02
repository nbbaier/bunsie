# Architecture

How `packages/bunsie/src` fits together. For user-facing behavior, see [`cli.md`](cli.md). For domain terms (page, route, path, static path), see [`GLOSSARY.md`](../GLOSSARY.md).

## Module map

| File               | Role                                                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `cli.ts`           | Entry point for `dist/cli.mjs`. Parses args, then calls `init`, or `loadConfig` + `build`/`dev`.                              |
| `init.ts`          | `bunsie init`: scaffold templates (inline strings) and `bun add`. Independent of the build pipeline.                          |
| `config.ts`        | Loads `ssg.config.ts`, merges defaults, resolves every directory to an absolute path.                                         |
| `build.ts`         | The build pipeline (below).                                                                                                   |
| `module-loader.ts` | `loadModule()` and `bumpModuleLoadVersion()`: `import()` with a `?v=<build>` query so rebuilds see fresh page/layout modules. |
| `router.ts`        | Scans `pages/`, resolves dynamic routes via `getStaticPaths()`, stores path metadata (`getPaths`, `isTopLevelPath`).          |
| `render.ts`        | Renders a page, wraps it in its layout (cached per build), falls back to a built-in HTML shell.                               |
| `content.ts`       | Markdown collections: frontmatter (`Bun.YAML`), body (`Bun.markdown`), `getCollection`/`getEntry`.                            |
| `dev.ts`           | Dev server: initial build, static serving from `outDir`, file watching, WebSocket live reload.                                |
| `index.ts`         | Public API that site pages import as `bunsie`.                                                                                |
| `types.ts`         | Shared types.                                                                                                                 |

## Build pipeline

`build(config)` in `build.ts`:

1. Recreate `outDir` and copy `publicDir` into it.
2. Reset per-build state: set the content dir, bump the module load version, clear the layout cache.
3. `scanRoutes` → `resolvePaths` (loads each page; dynamic pages run `getStaticPaths()`) → `setPaths`.
4. Render every path in parallel and write `<path>/index.html`.

Path metadata is stored in step 3, before any page renders, so pages and layouts can call `getPaths()`.

`dev` runs the same `build` on startup and on every debounced file change, then tells connected browsers to reload.

## Two copies of the package

At build time the CLI runs the bundled `dist/cli.mjs`, while site pages and layouts import `bunsie` from `dist/index.mjs`. Because the two entrypoints are bundled separately, they do not share module-level variables. Any state the CLI sets for pages to read (paths, the content dir) is also written to `process.env` and read back from there; see the comment on `PATHS_ENV_KEY` in `router.ts`. New state of that kind needs the same treatment.

## Testing

`packages/bunsie/test/example-build.test.ts` builds `example/` through the bundled CLI and checks the HTML output. It is the only setup that exercises the two-copies path, so changes to routing, content, or rendering should keep it passing. `example/` doubles as its fixture.
