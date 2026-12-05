import { test as base, expect } from "@playwright/test";
import { spawn, execFile } from "child_process";
import { randomBytes } from "crypto";
import { createInterface } from "readline";
import { resolve } from "path";
import { promisify } from "util";
import { setTimeout, clearTimeout } from "timers";

const execute = promisify(execFile);
type App = { url: string };

export const test = base.extend<{ app: App }>({
    app: [
        async ({}, use, testInfo) => {
            const binary = process.env.FORUM_TEST_HOST_BINARY;
            const build = process.env.FORUM_TEST_BUILD;
            if (!binary || !build)
                throw new Error(
                    "Missing regression runtime. Run yarn regression:browser (not playwright test directly).",
                );
            const owner = `forum_test_${randomBytes(12).toString("hex")}`;
            const host = spawn(binary, ["--build", build, "--owner", owner], {
                cwd: resolve(__dirname, "../../backend"),
                stdio: ["pipe", "pipe", "pipe"],
                env: { ...process.env },
            });
            let logs = "";
            const append = (chunk: Buffer | string) => {
                // Router logs exclude headers/bodies; defensively redact credential-shaped values.
                logs = (
                    logs +
                    chunk
                        .toString()
                        .replace(
                            /(password|access_token|refresh_token|secret)(["'=:\s]+)[^\s,;"}]+/gi,
                            "$1$2[REDACTED]",
                        )
                ).slice(-200_000);
            };
            host.stderr.on("data", append);
            host.stdout.on("data", append);
            const lines = createInterface({ input: host.stdout });
            const exited = new Promise<void>((resolve) => host.once("exit", () => resolve()));
            let infrastructureFailure = false;
            try {
                const url = await new Promise<string>((resolve, reject) => {
                    const timer = setTimeout(
                        () => reject(new Error("Isolated app did not become ready within 100 seconds.")),
                        100_000,
                    );
                    const fail = (error: Error) => {
                        clearTimeout(timer);
                        reject(error);
                    };
                    host.once("error", fail);
                    host.once("exit", (code) => fail(new Error(`Isolated app exited before readiness (${code}).`)));
                    lines.on("line", (line) => {
                        if (!line.startsWith('{"regressionReady":')) return;
                        clearTimeout(timer);
                        const { regressionReady } = JSON.parse(line);
                        resolve(regressionReady);
                    });
                });
                await use({ url });
            } catch (error) {
                infrastructureFailure = true;
                throw error;
            } finally {
                try {
                    host.stdin.on("error", () => {});
                    host.stdin.end("stop\n");
                    let stopTimer: ReturnType<typeof setTimeout> | undefined;
                    await Promise.race([
                        exited,
                        new Promise<void>((resolve) => {
                            stopTimer = setTimeout(resolve, 15_000);
                        }),
                    ]);
                    clearTimeout(stopTimer);
                    if (host.exitCode === null && host.signalCode === null) host.kill();
                    lines.close();
                    // Emergency cleanup is restricted by BOTH random name and matching label.
                    const inspect = await execute(
                        "docker",
                        [
                            "ps",
                            "-aq",
                            "--filter",
                            `name=^/${owner}$`,
                            "--filter",
                            `label=cvwo.regression.owner=${owner}`,
                        ],
                        { timeout: 15_000 },
                    );
                    if (inspect.stdout.trim())
                        await execute("docker", ["rm", "--force", "--volumes", owner], { timeout: 15_000 });
                    if (host.exitCode !== 0)
                        throw new Error(
                            `Isolated app did not shut down cleanly (${host.exitCode ?? host.signalCode}).`,
                        );
                } catch (error) {
                    infrastructureFailure = true;
                    throw error;
                } finally {
                    if (infrastructureFailure || testInfo.status !== testInfo.expectedStatus) {
                        await testInfo.attach("application.log", { body: logs, contentType: "text/plain" });
                    }
                }
            }
        },
        { timeout: 120_000 },
    ],
    baseURL: async ({ app }, use) => {
        await use(app.url);
    },
});
export { expect };
