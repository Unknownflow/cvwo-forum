const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const root = path.resolve(__dirname, "..");
const frontend = path.join(root, "frontend");
const { chromium, expect } = require(path.join(
  frontend,
  "node_modules/@playwright/test"
));
const cli = path.join(frontend, "node_modules/playwright/cli.js");
const python = process.platform === "win32" ? "python" : "python3";
const sentinel = "DIAGNOSTIC_SENTINEL_password_token_73cf";
function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      ...options,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (data) => (output += data));
    child.stderr.on("data", (data) => (output += data));
    child.on("error", reject);
    child.on("exit", (code) => resolve({ code, output }));
  });
}
test(
  "exported real failure trace hides payloads and opens with actions, timing and failure in Trace Viewer",
  { timeout: 120000 },
  async () => {
    const owned = await fs.mkdtemp(path.join(os.tmpdir(), "forum-diagnostic-"));
    const raw = path.join(owned, "frontend/test-results");
    const output =
      process.env.DIAGNOSTIC_VALIDATION_OUTPUT || path.join(owned, "safe");
    const server = http.createServer((req, res) => {
      res.setHeader("Set-Cookie", `session=${sentinel}; Path=/`);
      res.setHeader("Content-Type", "text/html");
      res.end(
        `<input aria-label="${sentinel}"><p>${sentinel}</p><script>console.log('${sentinel}');localStorage.setItem('token','${sentinel}')</script>`
      );
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    let viewer, browser;
    try {
      const address = `http://127.0.0.1:${server.address().port}`;
      const fixture = path.join(owned, "fixture");
      await fs.mkdir(fixture);
      await fs.writeFile(
        path.join(fixture, "playwright.config.cjs"),
        `module.exports = { testDir: '.', retries: 0, workers: 1, outputDir: ${JSON.stringify(
          raw
        )}, use: { trace: 'retain-on-failure' } };`
      );
      await fs.writeFile(
        path.join(fixture, "diagnostic.spec.cjs"),
        `const { test, expect } = require(${JSON.stringify(
          path.join(frontend, "node_modules/@playwright/test")
        )});
const secret = '${sentinel}';
test('synthetic diagnostic failure', async ({ page }) => {
 await page.goto('${address}/?token=' + secret);
 await test.step(secret, async () => { await page.getByLabel(secret).fill(secret); });
 await page.request.post('${address}/api/auth/login?token=' + secret, {headers: {Authorization: 'Bearer ' + secret},data:{password:secret}});
 await page.getByLabel(secret).press('Tab');
 await expect(page.locator('p')).toHaveText('deliberate mismatch ' + secret, {timeout:200});
});`
      );
      const child = await run(
        process.execPath,
        [
          cli,
          "test",
          "--config",
          path.join(fixture, "playwright.config.cjs"),
          "--reporter=line,json",
        ],
        {
          cwd: owned,
          env: {
            ...process.env,
            CI: "true",
            PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(
              owned,
              "frontend/regression-report.json"
            ),
          },
        }
      );
      assert.equal(
        child.code,
        1,
        "synthetic child must fail its assertion, never pass or skip"
      );
      assert.match(child.output, /1 failed/);
      const inspect = spawnSync(
        python,
        [
          "-c",
          `
import pathlib, zipfile, json
paths = list(pathlib.Path(${JSON.stringify(raw)}).glob('**/trace.zip'))
assert len(paths) == 1
with zipfile.ZipFile(paths[0]) as z:
    entries = {n: z.read(n) for n in z.namelist()}
assert any(n.endswith('.network') and b'${sentinel}' in b for n, b in entries.items())
assert any(n.startswith('resources/src@') and b'${sentinel}' in b for n, b in entries.items())
trace_events = [json.loads(line) for n, b in entries.items() if n.endswith('.trace') for line in b.splitlines()]
assert any(e['type'] == 'frame-snapshot' and '${sentinel}' in json.dumps(e) for e in trace_events)
assert any(e['type'] == 'before' and '${sentinel}' in json.dumps(e.get('params')) for e in trace_events)
assert any(e['type'] == 'before' and e.get('title') == '${sentinel}' for e in trace_events)
assert any(e['type'] == 'after' and '${sentinel}' in json.dumps(e.get('error')) for e in trace_events)
print('raw source, action, step, error, DOM and network sentinel surfaces confirmed')
`,
        ],
        { encoding: "utf8" }
      );
      assert.equal(inspect.status, 0, inspect.stderr);
      const hostileMetadata = spawnSync(
        python,
        [
          "-c",
          `
import pathlib, zipfile, json
p = next(pathlib.Path(${JSON.stringify(raw)}).glob('**/trace.zip'))
with zipfile.ZipFile(p) as z:
    entries = {n: z.read(n) for n in z.namelist()}
for name in entries:
    if not name.endswith('.trace'):
        continue
    events = [json.loads(line) for line in entries[name].splitlines()]
    for event in events:
        event['unknownField'] = '${sentinel}'
        if event['type'] == 'before':
            event['title'] = '${sentinel}'
            event['apiName'] = '${sentinel}'
    events.append({'type':'unknown-event', 'payload':'${sentinel}'})
    entries[name] = ''.join(json.dumps(e) + chr(10) for e in events).encode()
with zipfile.ZipFile(p, 'w') as z:
    z.comment = b'${sentinel}'
    for name, data in entries.items():
        z.writestr(name, data)
    z.writestr('resources/${sentinel}', b'${sentinel}')
`,
        ],
        { encoding: "utf8" }
      );
      assert.equal(hostileMetadata.status, 0, hostileMetadata.stderr);
      const exported = await run(
        python,
        [
          path.join(root, "scripts/regression-diagnostics.py"),
          "--output",
          output,
        ],
        { cwd: owned }
      );
      assert.equal(exported.code, 0, exported.output);
      const traces = (await fs.readdir(output)).filter((name) =>
        name.endsWith(".zip")
      );
      assert.equal(
        traces.length,
        1,
        "CI export must include a real safe trace ZIP"
      );
      const zip = path.join(output, traces[0]);
      assert.match(
        await fs.readFile(path.join(output, "cases.md"), "utf8"),
        /synthetic diagnostic failure: failed.*timeline: timeline-1.zip/
      );
      const audit = spawnSync(
        python,
        [
          "-c",
          `
import zipfile, json
with zipfile.ZipFile(${JSON.stringify(zip)}) as z:
    assert z.namelist() == ['safe.trace', 'safe.network']
    assert z.comment == b''
    assert b'${sentinel}' not in b' '.join(z.read(n) for n in z.namelist())
    events = [json.loads(line) for line in z.read('safe.trace').splitlines()]
    network = [json.loads(line) for line in z.read('safe.network').splitlines()]
assert any(e['snapshot']['request']['url'] == 'https://diagnostic.invalid/api/auth/login' for e in network)
for e in network:
    snapshot = e['snapshot']
    assert set(snapshot) == {'_monotonicTime','startedDateTime','time','request','response','cache','timings'}
    assert set(snapshot['request']) == {'method','url','httpVersion','headers','cookies','queryString','headersSize','bodySize'}
    assert set(snapshot['response']) == {'status','statusText','httpVersion','headers','cookies','content','redirectURL','headersSize','bodySize'}
    assert snapshot['request']['headers'] == snapshot['response']['headers'] == []
    assert snapshot['request']['cookies'] == snapshot['response']['cookies'] == []
    assert snapshot['request']['queryString'] == []
    assert snapshot['response']['content'] == {'size':0,'mimeType':''}
assert any(e['type'] == 'before' for e in events)
assert any(e['type'] == 'after' and 'error' in e for e in events)
assert all(not e.get('params') for e in events)
allowed = {'version','type','origin','browserName','playwrightVersion','options','platform','wallTime','monotonicTime','sdkLanguage','contextId','callId','startTime','class','method','apiName','title','params','endTime','error'}
assert all(set(e) <= allowed for e in events)
assert all(e['endTime'] >= 0 for e in events if e['type'] == 'after')
assert any(e['endTime'] > next(b['startTime'] for b in events if b.get('callId') == e['callId'] and b['type'] == 'before') for e in events if e['type'] == 'after')
print('safe ZIP payload and nonzero timing audit passed')
`,
        ],
        { encoding: "utf8" }
      );
      assert.equal(audit.status, 0, audit.stderr);
      for (const variant of [
        "future-version",
        "future-producer",
        "malformed",
      ]) {
        const poison = spawnSync(
          python,
          [
            "-c",
            `
import pathlib, zipfile, json
p = next(pathlib.Path(${JSON.stringify(raw)}).glob('**/trace.zip'))
backup = p.with_suffix('.backup')
if not backup.exists():
    backup.write_bytes(p.read_bytes())
p.write_bytes(backup.read_bytes())
with zipfile.ZipFile(p) as z:
    entries = {n:z.read(n) for n in z.namelist()}
name = next(n for n in entries if n.endswith('.trace'))
lines = entries[name].splitlines()
header = json.loads(lines[0])
if '${variant}' == 'future-version':
    header['version'] = 999
elif '${variant}' == 'future-producer':
    header['playwrightVersion'] = '9.0.0'
entries[name] = (json.dumps(header).encode() + bytes([10]) + bytes([10]).join(lines[1:])) if '${variant}' != 'malformed' else b'not json'
with zipfile.ZipFile(p, 'w') as z:
    for name, data in entries.items():
        z.writestr(name, data)
`,
          ],
          { encoding: "utf8" }
        );
        assert.equal(poison.status, 0, poison.stderr);
        const refusedOutput = path.join(owned, variant);
        const refused = await run(
          python,
          [
            path.join(root, "scripts/regression-diagnostics.py"),
            "--output",
            refusedOutput,
          ],
          { cwd: owned }
        );
        assert.equal(refused.code, 0, refused.output);
        assert.equal(
          (await fs.readdir(refusedOutput)).some((name) =>
            name.endsWith(".zip")
          ),
          false
        );
        assert.match(
          await fs.readFile(
            path.join(refusedOutput, "timeline-1-withheld.txt"),
            "utf8"
          ),
          /withheld/
        );
      }
      // Exercise the public CLI and shipped Trace Viewer UI, never its private loader.
      viewer = spawn(
        process.execPath,
        [cli, "show-trace", zip, "--host", "127.0.0.1", "--port", "0"],
        {
          env: { ...process.env, BROWSER: "none" },
          stdio: ["ignore", "pipe", "pipe"],
        }
      );
      const viewerURL = await new Promise((resolve, reject) => {
        let text = "";
        const timer = setTimeout(
          () => reject(new Error("Trace Viewer startup timeout")),
          15000
        );
        viewer.stdout.on("data", (chunk) => {
          text += chunk;
          const match = text.match(/http:\/\/127\.0\.0\.1:\d+/);
          if (match) {
            clearTimeout(timer);
            resolve(match[0]);
          }
        });
        viewer.on("error", reject);
      });
      browser = await chromium.launch();
      const page = await browser.newPage();
      const pageErrors = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.goto(viewerURL);
      await expect(
        page.getByText("Page.goto", { exact: true }).first()
      ).toBeVisible();
      await expect(
        page.getByText("Locator.fill", { exact: true }).first()
      ).toBeVisible();
      await page.getByText("Assertion.expect", { exact: true }).first().click();
      await page.getByText("Errors", { exact: true }).click();
      await expect(
        page
          .getByText("Action failed (details withheld)", { exact: false })
          .first()
      ).toBeVisible();
      await page
        .getByText("APIRequestContext.fetch", { exact: true })
        .first()
        .click();
      await page.getByText("Network", { exact: true }).click();
      await expect(
        page.getByText("login", { exact: true }).first()
      ).toBeVisible();
      assert.deepEqual(pageErrors, []);
      console.log(
        "validated safe trace: real child assertion failed; payload audit passed; public Trace Viewer displayed actions and failure"
      );
    } finally {
      await browser?.close();
      viewer?.kill();
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(owned, { recursive: true, force: true });
    }
  }
);
