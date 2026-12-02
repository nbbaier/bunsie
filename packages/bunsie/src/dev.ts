import type { FSWatcher } from "node:fs";
import { watch } from "node:fs";
import { extname, isAbsolute, join, normalize } from "node:path";
import type { ServerWebSocket } from "bun";
import { build } from "./build";
import type { SsgConfig } from "./types";

const MIME_TYPES: Record<string, string> = {
  ".css": "text/css",
  ".gif": "image/gif",
  ".html": "text/html",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "application/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const LEADING_SLASHES_REGEX = /^\/+/u;
const TRAILING_SLASH_REGEX = /\/+$/u;
const PARENT_PATH_SEGMENT_REGEX = /(?<prefix>^|[\\/])\.\.(?<suffix>[\\/]|$)/u;

const WS_CLIENT_SCRIPT = `<script>
(function() {
  const ws = new WebSocket("ws://" + location.host + "/__ws");
  ws.onmessage = function(e) {
    if (e.data === "reload") location.reload();
  };
  ws.onclose = function() {
    setTimeout(function() { location.reload(); }, 1000);
  };
})();
</script>`;

function getSafeFilePath(outDir: string, pathname: string): string | null {
  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  const cleanedPathname = decodedPathname
    .replace(LEADING_SLASHES_REGEX, "")
    .replace(TRAILING_SLASH_REGEX, "");
  const normalizedPath = normalize(cleanedPathname);

  if (
    PARENT_PATH_SEGMENT_REGEX.test(normalizedPath) ||
    isAbsolute(normalizedPath)
  ) {
    return null;
  }

  const relativePath =
    pathname.endsWith("/") || !extname(normalizedPath)
      ? join(normalizedPath, "index.html")
      : normalizedPath;

  return join(outDir, relativePath);
}

function injectLiveReloadScript(html: string): string {
  if (html.includes("</body>")) {
    return html.replace("</body>", `${WS_CLIENT_SCRIPT}</body>`);
  }
  return `${html}${WS_CLIENT_SCRIPT}`;
}

function getContentType(filePath: string): string {
  const ext = extname(filePath);
  return MIME_TYPES[ext] ?? "application/octet-stream";
}

async function serveFile(filePath: string): Promise<Response> {
  const file = Bun.file(filePath);
  if (!(await file.exists())) {
    return new Response("Not Found", { status: 404 });
  }

  if (extname(filePath) === ".html") {
    const html = await file.text();
    return new Response(injectLiveReloadScript(html), {
      headers: { "Content-Type": "text/html" },
    });
  }

  return new Response(file, {
    headers: { "Content-Type": getContentType(filePath) },
  });
}

function scheduleRebuild(
  config: SsgConfig,
  clients: Set<ServerWebSocket<unknown>>
): () => void {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  return () => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }

    debounceTimer = setTimeout(async () => {
      console.log("Change detected, rebuilding...");
      try {
        await build(config);
        for (const ws of clients) {
          ws.send("reload");
        }
      } catch (err) {
        console.error("Rebuild failed:", err);
      }
    }, 100);
  };
}

function watchDirectories(
  directories: string[],
  onChange: () => void
): FSWatcher[] {
  const watchers: FSWatcher[] = [];

  for (const directory of directories) {
    try {
      watchers.push(watch(directory, { recursive: true }, onChange));
    } catch {
      // Directory may not exist
    }
  }

  return watchers;
}

export async function dev(config: SsgConfig, port = 3000) {
  // Initial build
  await build(config);

  const clients = new Set<ServerWebSocket<unknown>>();

  const server = Bun.serve({
    fetch(req, httpServer) {
      const url = new URL(req.url);

      // WebSocket upgrade
      if (url.pathname === "/__ws") {
        if (httpServer.upgrade(req)) {
          return;
        }
        return new Response("WebSocket upgrade failed", { status: 400 });
      }

      // Serve static files from dist
      const filePath = getSafeFilePath(config.outDir, url.pathname);
      if (!filePath) {
        return new Response("Bad Request", { status: 400 });
      }

      return serveFile(filePath);
    },
    port,
    websocket: {
      close(ws) {
        clients.delete(ws);
      },
      message() {
        // Dev websocket only pushes server -> client reload events.
      },
      open(ws) {
        clients.add(ws);
      },
    },
  });

  console.log(`Dev server running at http://localhost:${port}`);

  // Watch for changes
  const rebuild = scheduleRebuild(config, clients);
  const watchers = watchDirectories(
    [config.pagesDir, config.contentDir, config.layoutsDir, config.publicDir],
    rebuild
  );

  // Clean shutdown
  process.on("SIGINT", () => {
    console.log("\nShutting down...");
    for (const w of watchers) {
      w.close();
    }
    server.stop();
    process.exit(0);
  });
}
