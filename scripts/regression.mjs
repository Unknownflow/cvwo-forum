import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const frontend = join(root, "frontend");
const backend = join(root, "backend");
const [suite, ...extra] = process.argv.slice(2);
async function run(command, args, cwd, env = {}) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code, signal) =>
      code === 0
        ? resolve()
        : reject(new Error(`${command} exited ${code ?? signal}`))
    );
  });
}
try {
  if (suite === "api") {
    await run(
      "go",
      [
        "test",
        "./regression",
        "./internal/testsupport",
        "-count=1",
        "-timeout=20m",
        ...extra,
      ],
      backend
    );
  } else if (suite === "browser") {
    const owned = await mkdtemp(join(tmpdir(), "cvwo-regression-"));
    try {
      const host = join(
        owned,
        process.platform === "win32" ? "host.exe" : "host"
      );
      const build = join(owned, "build");
      await run("go", ["build", "-o", host, "./regression/host"], backend);
      await run(
        process.execPath,
        [join(root, "scripts", "regression-build.cjs")],
        frontend,
        { REACT_APP_API_BASE_URL: "/api", BUILD_PATH: build }
      );
      await run(
        process.execPath,
        [
          join(frontend, "node_modules", "@playwright", "test", "cli.js"),
          "test",
          ...extra,
        ],
        frontend,
        { FORUM_TEST_HOST_BINARY: host, FORUM_TEST_BUILD: build }
      );
    } finally {
      await rm(owned, { recursive: true, force: true });
    }
  } else {
    throw new Error(
      "Usage: node scripts/regression.mjs api|browser [runner arguments]"
    );
  }
} catch (error) {
  console.error(`Regression run failed: ${error.message}`);
  process.exitCode = 1;
}
