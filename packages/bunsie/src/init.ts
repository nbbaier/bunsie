import { mkdir, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";

export interface InitOptions {
  force: boolean;
  name?: string;
  targetDir: string;
}

interface ScaffoldFile {
  content: string;
  path: string;
}

const MARKER_FILES = ["package.json", "ssg.config.ts"] as const;
const RUNTIME_INSTALL_CMD = ["bun", "add", "bunsie", "@kitajs/html"] as const;
const DEV_INSTALL_CMD = ["bun", "add", "-d", "@types/bun"] as const;

function packageJson(name: string): string {
  return `${JSON.stringify(
    {
      name,
      private: true,
      scripts: {
        build: "bunsie build",
        dev: "bunsie dev",
      },
      type: "module",
    },
    null,
    2
  )}\n`;
}

function tsconfigJson(): string {
  return `${JSON.stringify(
    {
      compilerOptions: {
        esModuleInterop: true,
        forceConsistentCasingInFileNames: true,
        jsx: "react-jsx",
        jsxImportSource: "@kitajs/html",
        module: "ESNext",
        moduleResolution: "bundler",
        skipLibCheck: true,
        strict: true,
        target: "ESNext",
        types: ["bun"],
      },
      include: ["pages", "layouts", "ssg.config.ts"],
    },
    null,
    2
  )}\n`;
}

function ssgConfig(): string {
  return `import type { SsgConfig } from "bunsie";

export default {
  pagesDir: "pages",
  contentDir: "content",
  layoutsDir: "layouts",
  publicDir: "public",
  outDir: "dist",
} satisfies Partial<SsgConfig>;
`;
}

function gitignore(): string {
  return `node_modules/
dist/
.DS_Store
`;
}

function defaultLayout(title: string): string {
  return `import {
  getPaths,
  isTopLevelPath,
  type PathInfo,
} from "bunsie";

function pathToLabel(path: PathInfo): string {
  if (path.url === "/") {
    return "Home";
  }

  const label = path.url.slice(1);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export default function DefaultLayout({ children }: { children: string }) {
  const paths = getPaths()
    .filter(isTopLevelPath)
    .sort((a, b) => {
      if (a.url === "/") {
        return -1;
      }
      if (b.url === "/") {
        return 1;
      }
      return a.url.localeCompare(b.url);
    });

  return (
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta content="width=device-width, initial-scale=1.0" name="viewport" />
        <title>${title}</title>
        <link href="/style.css" rel="stylesheet" />
      </head>
      <body>
        <nav>
          {paths.map((path) => (
            <a href={path.url}>{pathToLabel(path)}</a>
          ))}
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
`;
}

function indexPage(): string {
  return `export default function HomePage() {
  return (
    <div>
      <h1>Welcome to bunsie</h1>
      <p>A minimal static site generator powered by Bun.</p>
    </div>
  );
}
`;
}

function aboutPage(): string {
  return `export default function AboutPage() {
  return (
    <div>
      <h1>About</h1>
      <p>
        This site was scaffolded with <code>bunsie init</code>. Edit{" "}
        <code>pages/about.tsx</code> to customize this page.
      </p>
    </div>
  );
}
`;
}

function blogIndexPage(): string {
  return `import { getPaths, type PathInfo } from "bunsie";

const BLOG_POST_PREFIX = "/blog/";

function getDateValue(date: unknown): number {
  if (typeof date !== "string") {
    return Number.NEGATIVE_INFINITY;
  }

  const parsed = Date.parse(date);
  if (Number.isNaN(parsed)) {
    return Number.NEGATIVE_INFINITY;
  }

  return parsed;
}

function isBlogPostPath(path: PathInfo): boolean {
  return (
    path.url.startsWith(BLOG_POST_PREFIX) &&
    typeof path.params.slug === "string"
  );
}

function getPostTitle(path: PathInfo): string {
  const title = path.frontmatter?.title;
  if (typeof title === "string" && title.length > 0) {
    return title;
  }

  return path.params.slug;
}

export default function BlogIndexPage() {
  const posts = getPaths()
    .filter(isBlogPostPath)
    .sort((a, b) => {
      const byDate =
        getDateValue(b.frontmatter?.date) - getDateValue(a.frontmatter?.date);
      if (byDate !== 0) {
        return byDate;
      }

      return a.url.localeCompare(b.url);
    });

  return (
    <div>
      <h1>Blog</h1>
      <ul>
        {posts.map((post) => (
          <li>
            <a href={post.url}>{getPostTitle(post)}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}
`;
}

function blogSlugPage(): string {
  return `import type { StaticPath } from "bunsie";
import { getCollection } from "bunsie";

export async function getStaticPaths(): Promise<StaticPath[]> {
  const posts = await getCollection("blog");
  return posts.map((post) => ({
    params: { slug: post.slug },
    props: { frontmatter: post.frontmatter, html: post.html },
  }));
}

export default function BlogPost(props: {
  params: { slug: string };
  frontmatter: Record<string, unknown>;
  html: string;
}) {
  return (
    <article>
      <h1>{String(props.frontmatter.title ?? props.params.slug)}</h1>
      {props.frontmatter.date ? (
        <time>{String(props.frontmatter.date)}</time>
      ) : (
        ""
      )}
      <div>{props.html}</div>
    </article>
  );
}
`;
}

function helloPost(): string {
  return `---
title: Hello World
date: 2026-01-01
---

This is the **first** blog post built with bunsie.

- Fast builds with Bun
- JSX templates via @kitajs/html
- Markdown with frontmatter support
`;
}

function styleCss(): string {
  return `* {
  box-sizing: border-box;
  padding: 0;
  margin: 0;
}

body {
  max-width: 720px;
  padding: 2rem;
  margin: 0 auto;
  font-family: system-ui, -apple-system, sans-serif;
  line-height: 1.6;
  color: #1a1a1a;
}

nav {
  display: flex;
  gap: 1rem;
  padding-bottom: 1rem;
  margin-bottom: 2rem;
  border-bottom: 1px solid #e0e0e0;
}

nav a {
  color: #0066cc;
  text-decoration: none;
}

nav a:hover {
  text-decoration: underline;
}

h1 {
  margin-bottom: 0.5rem;
}

article time {
  display: block;
  margin-bottom: 1rem;
  color: #666;
}

code {
  padding: 0.15rem 0.3rem;
  font-size: 0.9em;
  background: #f4f4f4;
  border-radius: 3px;
}

p {
  margin-bottom: 0.75rem;
}

ul {
  padding-left: 1.5rem;
  margin-bottom: 0.75rem;
}
`;
}

function getScaffoldFiles(name: string): ScaffoldFile[] {
  return [
    { content: packageJson(name), path: "package.json" },
    { content: tsconfigJson(), path: "tsconfig.json" },
    { content: ssgConfig(), path: "ssg.config.ts" },
    { content: gitignore(), path: ".gitignore" },
    { content: defaultLayout(name), path: "layouts/default.tsx" },
    { content: indexPage(), path: "pages/index.tsx" },
    { content: aboutPage(), path: "pages/about.tsx" },
    { content: blogIndexPage(), path: "pages/blog/index.tsx" },
    { content: blogSlugPage(), path: "pages/blog/[slug].tsx" },
    { content: helloPost(), path: "content/blog/hello.md" },
    { content: styleCss(), path: "public/style.css" },
  ];
}

function fileExists(path: string): Promise<boolean> {
  return Bun.file(path).exists();
}

async function findExistingMarkers(targetDir: string): Promise<string[]> {
  const exists = await Promise.all(
    MARKER_FILES.map((marker) => fileExists(join(targetDir, marker)))
  );
  return MARKER_FILES.filter((_, index) => exists[index]);
}

function sanitizePackageName(input: string): string {
  const normalized = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/gu, "-")
    .replace(/^-+|-+$/gu, "");

  return normalized.length > 0 ? normalized : "bunsie-site";
}

function resolveInitName(name: string | undefined, targetDir: string): string {
  if (name) {
    return sanitizePackageName(name);
  }

  const directoryName = basename(resolve(targetDir));
  return sanitizePackageName(directoryName);
}

async function runInstallCommand(
  command: readonly string[],
  targetDir: string
): Promise<boolean> {
  const install = Bun.spawn([...command], {
    cwd: targetDir,
    stderr: "inherit",
    stdout: "inherit",
  });
  return (await install.exited) === 0;
}

async function installDependencies(
  targetDir: string
): Promise<readonly (readonly string[])[]> {
  if (!(await runInstallCommand(RUNTIME_INSTALL_CMD, targetDir))) {
    return [RUNTIME_INSTALL_CMD, DEV_INSTALL_CMD];
  }

  if (!(await runInstallCommand(DEV_INSTALL_CMD, targetDir))) {
    return [DEV_INSTALL_CMD];
  }

  return [];
}

export async function init(options: InitOptions): Promise<void> {
  const targetDir = resolve(options.targetDir);
  const name = resolveInitName(options.name, targetDir);
  const existingMarkers = await findExistingMarkers(targetDir);

  if (existingMarkers.length > 0 && !options.force) {
    throw new Error(
      `Project already exists in ${targetDir} (${existingMarkers.join(", ")}). Pass --force to overwrite scaffold files.`
    );
  }

  await mkdir(targetDir, { recursive: true });

  const files = getScaffoldFiles(name);
  const results = await Promise.all(
    files.map(async (file) => {
      const filePath = join(targetDir, file.path);

      if (!options.force && (await fileExists(filePath))) {
        return null;
      }

      await mkdir(join(filePath, ".."), { recursive: true });
      await writeFile(filePath, file.content, "utf8");
      return file.path;
    })
  );
  const written = results.filter((path) => path !== null);

  if (written.length === 0) {
    throw new Error(`No scaffold files were written to ${targetDir}`);
  }

  console.log(`Scaffolded ${written.length} files in ${targetDir}`);

  const failedCommands = await installDependencies(targetDir);
  if (failedCommands.length > 0) {
    console.warn("");
    console.warn("Could not install dependencies automatically.");
    for (const command of failedCommands) {
      console.warn(`Run: ${command.join(" ")}`);
    }
  }

  console.log("");
  console.log("Next steps:");
  if (targetDir !== process.cwd()) {
    console.log(`  cd ${targetDir}`);
  }
  for (const command of failedCommands) {
    console.log(`  ${command.join(" ")}`);
  }
  console.log("  bun run dev");
  console.log("  bun run build");
}
