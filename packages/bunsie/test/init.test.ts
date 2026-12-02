import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { init } from "../src/init";

const repoRoot = join(import.meta.dir, "../../..");
const bunsieDir = join(repoRoot, "packages/bunsie");

beforeAll(async () => {
  if (await Bun.file(join(bunsieDir, "dist/index.d.mts")).exists()) {
    return;
  }
  const result = Bun.spawnSync(["bun", "run", "build:cli"], {
    cwd: repoRoot,
    stderr: "pipe",
    stdout: "pipe",
  });
  if (result.exitCode !== 0) {
    throw new Error(
      `build:cli failed:\n${result.stdout.toString()}${result.stderr.toString()}`
    );
  }
});

let targetDir: string;
let spawnSpy: ReturnType<typeof spyOn<typeof Bun, "spawn">> | undefined;
let logSpy: ReturnType<typeof spyOn<typeof console, "log">> | undefined;
let warnSpy: ReturnType<typeof spyOn<typeof console, "warn">> | undefined;

beforeEach(async () => {
  targetDir = await mkdtemp(join(tmpdir(), "bunsie-init-"));
  logSpy = spyOn(console, "log").mockImplementation(() => {
    // Silence CLI output during tests.
  });
  warnSpy = spyOn(console, "warn").mockImplementation(() => {
    // Silence CLI warnings during tests.
  });
});

afterEach(async () => {
  spawnSpy?.mockRestore();
  logSpy?.mockRestore();
  warnSpy?.mockRestore();
  await rm(targetDir, { force: true, recursive: true });
});

function mockSpawnExitCodes(exitCodes: number[]) {
  const calls: { cmd: string[]; cwd: string | undefined }[] = [];

  spawnSpy = spyOn(Bun, "spawn").mockImplementation(((
    cmd: string[],
    options?: { cwd?: string }
  ) => {
    const command = Array.isArray(cmd) ? [...cmd] : [];
    const cwd =
      options && typeof options === "object" && "cwd" in options
        ? String(options.cwd)
        : undefined;
    calls.push({ cmd: command, cwd });

    const code = exitCodes[calls.length - 1] ?? 0;
    return { exited: Promise.resolve(code) } as ReturnType<typeof Bun.spawn>;
  }) as typeof Bun.spawn);

  return calls;
}

describe("init", () => {
  test("installs runtime dependencies and @types/bun devDependency", async () => {
    const calls = mockSpawnExitCodes([0, 0]);

    await init({ force: false, targetDir });

    expect(calls).toEqual([
      { cmd: ["bun", "add", "bunsie", "@kitajs/html"], cwd: targetDir },
      { cmd: ["bun", "add", "-d", "@types/bun"], cwd: targetDir },
    ]);

    const tsconfig = (await Bun.file(
      join(targetDir, "tsconfig.json")
    ).json()) as {
      compilerOptions: { types?: string[] };
    };
    expect(tsconfig.compilerOptions.types).toEqual(["bun"]);
  });

  test("stops after runtime install failure and prints both manual commands", async () => {
    const calls = mockSpawnExitCodes([1]);

    await init({ force: false, targetDir });

    expect(calls).toEqual([
      { cmd: ["bun", "add", "bunsie", "@kitajs/html"], cwd: targetDir },
    ]);

    const warnings = (warnSpy?.mock.calls ?? []).map((args) => args.join(" "));
    expect(warnings).toContain("Run: bun add bunsie @kitajs/html");
    expect(warnings).toContain("Run: bun add -d @types/bun");
  });

  test("prints only @types/bun command when dev dependency install fails", async () => {
    const calls = mockSpawnExitCodes([0, 1]);

    await init({ force: false, targetDir });

    expect(calls).toEqual([
      { cmd: ["bun", "add", "bunsie", "@kitajs/html"], cwd: targetDir },
      { cmd: ["bun", "add", "-d", "@types/bun"], cwd: targetDir },
    ]);

    const warnings = (warnSpy?.mock.calls ?? []).map((args) => args.join(" "));
    expect(warnings).not.toContain("Run: bun add bunsie @kitajs/html");
    expect(warnings).toContain("Run: bun add -d @types/bun");
  });

  test("scaffolded tsconfig.json typechecks Bun APIs in site pages", async () => {
    mockSpawnExitCodes([0, 0]);
    await init({ force: false, targetDir });
    spawnSpy?.mockRestore();

    const nodeModulesDir = join(targetDir, "node_modules");
    await mkdir(join(nodeModulesDir, "@kitajs"), { recursive: true });
    await mkdir(join(nodeModulesDir, "@types"), { recursive: true });
    await symlink(bunsieDir, join(nodeModulesDir, "bunsie"));
    await symlink(
      join(repoRoot, "node_modules/@kitajs/html"),
      join(nodeModulesDir, "@kitajs/html")
    );
    await symlink(
      join(repoRoot, "node_modules/@types/bun"),
      join(nodeModulesDir, "@types/bun")
    );

    await writeFile(
      join(targetDir, "pages/bun-api.tsx"),
      `export default function BunApiPage() {
  const cwd = process.cwd();
  const exists = Bun.file(cwd).size;
  return <p>{String(exists)}</p>;
}
`,
      "utf8"
    );

    const tsc = Bun.spawnSync(
      ["bunx", "tsc", "-p", join(targetDir, "tsconfig.json"), "--noEmit"],
      {
        cwd: repoRoot,
        stderr: "pipe",
        stdout: "pipe",
      }
    );

    expect(tsc.stdout.toString()).toBe("");
    expect(tsc.exitCode).toBe(0);
  });
});
