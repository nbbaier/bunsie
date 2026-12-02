# bunsie

`bunsie` is a convention-first static site generator for Bun. It renders TSX pages with `@kitajs/html`, reads Markdown content collections with YAML frontmatter, and writes a fully static site to disk.

## Requirements

- [Bun](https://bun.sh) v1.0+

## Installation

```bash
bun add bunsie @kitajs/html
bun add -d @types/bun
```

## Quick Start

Scaffold a new site:

```bash
bunx bunsie init my-site
cd my-site
bun run dev
```

Or initialize in the current directory:

```bash
mkdir my-site && cd my-site
bunx bunsie init
bun run dev
```

Create a production build:

```bash
bun run build
```

## Project Structure

```text
your-site/
├── ssg.config.ts
├── pages/
│   ├── index.tsx
│   └── blog/[slug].tsx
├── content/
│   └── blog/hello.md
├── layouts/
│   └── default.tsx
├── public/
│   └── style.css
└── dist/
```

## Configuration

`bunsie` reads an optional `ssg.config.ts` from the project root and merges it with defaults:

```ts
import type { SsgConfig } from "bunsie";

export default {
  pagesDir: "pages",
  contentDir: "content",
  layoutsDir: "layouts",
  publicDir: "public",
  outDir: "dist",
} satisfies Partial<SsgConfig>;
```

## Runtime APIs

- `getCollection(name, contentDir?)` — read `content/<name>/*.md` entries sorted by slug
- `getEntry(name, slug, contentDir?)` — read a single Markdown entry
- `setContentDir(dir)` — set the content directory for programmatic use
- `getPaths()` — return `{ url, params, frontmatter? }` for every built path
- `isTopLevelPath(path)` — filter predicate for `/` and single-segment paths
- `loadConfig(root)`, `build(config)`, `dev(config, port?)` — programmatic build and dev server APIs

## Documentation

Full CLI and API reference: [docs/cli.md](https://github.com/nbbaier/bunsie/blob/main/docs/cli.md)

## License

[MIT](LICENSE)
