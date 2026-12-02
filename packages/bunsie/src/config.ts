import { join, resolve } from "node:path";
import type { SsgConfig } from "./types";

const defaults: Omit<SsgConfig, "root"> = {
  contentDir: "content",
  layoutsDir: "layouts",
  outDir: "dist",
  pagesDir: "pages",
  publicDir: "public",
};

export async function loadConfig(root: string): Promise<SsgConfig> {
  const absRoot = resolve(root);
  let userConfig: Partial<SsgConfig> = {};

  const configPath = join(absRoot, "ssg.config.ts");
  const file = Bun.file(configPath);
  if (await file.exists()) {
    const mod = await import(configPath);
    userConfig = mod.default ?? mod;
  }

  const merged = { ...defaults, ...userConfig, root: absRoot };
  return resolvePaths(merged);
}

function resolvePaths(config: SsgConfig): SsgConfig {
  return {
    contentDir: resolve(config.root, config.contentDir),
    layoutsDir: resolve(config.root, config.layoutsDir),
    outDir: resolve(config.root, config.outDir),
    pagesDir: resolve(config.root, config.pagesDir),
    publicDir: resolve(config.root, config.publicDir),
    root: config.root,
  };
}
