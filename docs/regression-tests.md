# Regression tests

The suites exercise the real Go router, production migrations, PostgreSQL and built React application. They do not use production credentials or read root/frontend `.env` files. Missing infrastructure fails clearly; no suite skips, watches, or retries failures.

The [45-story matrix](regression-story-matrix.md) names the assertions, source files and resolved defects for the complete suite. Exact-SHA execution evidence is recorded on [verification #31](https://github.com/Unknownflow/cvwo-forum/issues/31).

## Setup and commands

Use Go **1.25.5**, Node **22.17.0**, Yarn classic **1.22.22**, Python 3 (for exporting CI diagnostics), and running Docker. These match CI; Go modules remain read-only and Yarn uses the committed `frontend/yarn.lock`. The app frameworks and CRA build system are unchanged. Install Yarn explicitly, then install dependencies from `frontend/`:

```sh
npm install --global yarn@1.22.22
yarn install --frozen-lockfile --non-interactive
yarn playwright install chromium
```

Linux CI uses `yarn playwright install --with-deps chromium`. Provision the default test image with `docker pull postgres:18`. `FORUM_TEST_POSTGRES_IMAGE` can select another locally available PostgreSQL image (for example `postgres:latest`). Images must already be installed: the harness fails immediately instead of pulling implicitly. This selects only an image, never an existing connection. No `DB_*`, database URL or application `.env` is needed.

From the repository root:

```sh
node scripts/regression.mjs api
node scripts/regression.mjs browser
```

Equivalent commands in `frontend/` are `yarn regression:api` and `yarn regression:browser`. Arguments are forwarded: `yarn regression:api -run TestFreshMigrations` or `yarn regression:browser --grep "built application"`. `yarn typecheck`, `yarn typecheck:e2e`, and `yarn lint` run frontend checks separately. For the same dotenv-free production build as CI, run `REACT_APP_API_BASE_URL=/api node scripts/regression-build.cjs` at the repository root (PowerShell: `$env:REACT_APP_API_BASE_URL="/api"; node scripts/regression-build.cjs`). All commands return a failing exit status on failure.

The browser launcher builds React and the Go test host once in an owned temporary directory. It sets `REACT_APP_API_BASE_URL=/api` and bypasses CRA dotenv loading. Each case receives a fresh browser context, app host, migrated PostgreSQL database and available loopback port. The real router is mounted at `/api/` with SPA fallback elsewhere. The production server is never launched.

## Isolation and cleanup

Every harness owns a randomly named `forum_test_<24 hex characters>` PostgreSQL container/database, generated database credentials, ownership label and dynamic loopback port. There are no shared mounts or development volumes. Existing development containers and ports 3000/5432/8000/8080 are untouched. Reset verifies both generated ownership configuration and PostgreSQL's actual current database/user before truncating; missing or unrecognized configuration is refused. Requests do not use fixture transactions.

Run serially: no `t.Parallel` or shared browser storage. Each new harness/case starts empty. Independent subcases sharing a harness must use `h.Reset(t)`. Go cleanup closes its server/database, verifies the container ownership label and removes only its container/anonymous volume. Browser teardown asks the host to stop over stdin; EOF also stops it when its runner exits, including Windows. Emergency cleanup requires both the exact random name and ownership label. Cleanup errors must fail visibly.

If the OS forcibly terminates every test process, inspect `docker ps -a --filter label=cvwo.regression.owner`; remove only a confirmed abandoned test container. Never use broad prune/reset commands.

## API helper contract

Place `*_test.go` in `backend/regression`, package `regression_test`; import `github.com/cvwo_assignment/backend/internal/testsupport`.

```go
h := testsupport.New(t)
student := h.Client(t)
h.JSON(t, student, http.MethodPost, "/auth/signup",
    map[string]string{"username": "alice", "password": "RegressionPass1"},
    http.StatusCreated, nil)
```

- `New(t)` creates clean PostgreSQL, applies unchanged production migrations and starts `router.Setup(h.DB)` through `httptest.Server`, with automatic cleanup.
- `Client(t)` creates an independent cookie jar with a ten-second request timeout.
- `JSON(t, client, method, path, body, expectedStatus, target)` checks status, decodes into a non-nil target, closes the body, and returns response headers/cookies. Status diagnostics exclude authentication response bodies.
- `Request(t, client, method, path, body)` returns a response the caller closes. Nil means an empty body; `[]byte` supplies literal/malformed bytes; other values become JSON. API paths have no `/api` prefix.
- `h.Server.URL` supports custom requests. `h.Migrate(t)` reruns production migrations. `h.Reset(t)` performs guarded fixture reset. `h.DB` supports hidden integrity/fixture checks; observe student behavior through HTTP.
- Test-only `testsupport.AccessSecret`/`RefreshSecret`, `IS_PRODUCTION=false`, and a student default role are explicit. Use those constants for expired/tampered fixtures without sleeps. Cookie-mode cases may `t.Setenv("IS_PRODUCTION", "true")`.

Keep fixtures explicit: two students (alice/bob), independent discussion hierarchies, unrelated matching search content, distinguishable timestamps/titles/vote totals. Get IDs from responses. Do not rely on insertion order for ties or log tokens, hashes, signing keys or database credentials.

## Browser helper contract

Add `frontend/e2e/*.spec.ts`; import `{ test, expect }` from `./fixtures`. Fixtures provide `page`, `request`, `baseURL` and `app.url` against the case's own host. Navigate normal UI paths; HTTP requests use `/api/...`. `page.request` shares browser cookies; standalone `request` has its own session. Use accessible roles/names/labels and persisted outcomes. Keep baseline journeys real; intercept only a bounded HTTP failure/delay case. No screenshot baselines.

## Diagnosis

Playwright writes ignored `frontend/playwright-report/` and `frontend/test-results/` with retained failure traces, debugging screenshots and redacted `application.log` attachments. Use `yarn playwright show-report` or `yarn playwright show-trace <trace.zip>`. These artifacts aid debugging and do not define appearance expectations. Go reports named failures, expected/actual statuses and malformed JSON.

Check Docker availability, the selected image, browser installation, and the first failing named case. The API smoke checks fresh/repeated migrations, protected real-router access and clean fixture reset. The browser smoke submits the built React registration form to the real migrated backend.


## Continuous integration

`.github/workflows/regression.yml` runs on every pull request and branch push, including the default branch. There are no path filters. This also permits testing a new workflow on an integration branch before changing the default branch. The three stable job/check names are:

- `frontend checks`: locked Yarn installation, application TypeScript, e2e TypeScript, ESLint, and the dotenv-free CRA production build.
- `API regression`: real disposable PostgreSQL API/fixture cases once, plus all remaining Go packages once.
- `browser regression`: locked Yarn installation, explicit Chromium plus Linux system dependencies, and all discovered `frontend/e2e/*.spec.ts` against a newly built app/API/database once.

An administrator can select these checks in the repository's branch rules after their first run. This change does not configure branch protection. A passing bootstrap workflow covers only cases committed at that SHA; it does not certify the complete story matrix before all scenario work and final verification are integrated.

The Ubuntu 24.04 jobs pin the toolchain above and official action release commits. The action runtimes use Node 24; this is separate from the pinned Node 22 application toolchain. Release/runtime sources: [checkout v7.0.1](https://github.com/actions/checkout/blob/v7.0.1/action.yml), [setup-node v7.2.0](https://github.com/actions/setup-node/blob/v7.2.0/action.yml), [setup-go v7.1.0](https://github.com/actions/setup-go/blob/v7.1.0/action.yml), [upload-artifact v7.0.2](https://github.com/actions/upload-artifact/blob/v7.0.2/action.yml). Playwright 1.58.2 is locked in Yarn. Each behavioral job explicitly pulls `postgres:18`, records its resolved digest, and sets `FORUM_TEST_POSTGRES_IMAGE=postgres:18`; the runtime uses `--pull=never`. The major tag receives supported PostgreSQL updates; the logged digest identifies the exact image used by a run. No PostgreSQL service, shared database, application secrets, dotenv files, or development compose setup is used. CI installs locked dependencies from checkout; the Go setup cache contains dependency/build data, never database fixtures or browser sessions. Steps propagate failure through `pipefail`, with no continue-on-error, test retries, expected failures, or watch mode.

On failure, each job uploads a distinct `*-failure-<run>-<attempt>` artifact with seven-day retention. It contains only sanitized command logs (including install/build/launcher failures before Playwright starts), bounded application log attachments when available, and `cases.md` with Playwright's executed names/status/durations and links to credential-safe timeline ZIPs when a failure trace is available. The exporter is `python3 scripts/regression-diagnostics.py --output regression-diagnostics`; it reads only `.regression-logs/*.log`, application text log attachments in `frontend/test-results`, named outcomes from `frontend/regression-report.json`, and failure `trace.zip` archives in `frontend/test-results`. Run it once with a new output directory. Logs redact credential fields, JWTs, database connection strings and source frames; tests must continue to avoid logging credentials or response bodies.

CI exports `timeline-N.zip`, a real Playwright Trace Viewer archive rebuilt from an explicit allowlist for **Playwright 1.58.2, trace schema v8 only**. Open it from `frontend/` with `yarn playwright show-trace <timeline-N.zip>` or the public [Trace Viewer](https://playwright.dev/docs/trace-viewer). It retains action categories, ordering, durations, generic failure markers, and network request methods, known route templates, response statuses and total timings. Route identifiers become `:id`; unknown routes become `/withheld`; the host is `diagnostic.invalid`. Raw action/test-step titles, selectors, arguments, results, error text, logs, headers, cookies, query strings, bodies, DOM, screenshots, attachments, source/stack paths, storage and arbitrary ZIP entries are discarded. IDs and metadata are regenerated, and parent/step hierarchy is flattened. Network phase detail is collapsed into total duration. Use the named case and sanitized command/application logs alongside the timeline to identify the assertion and source location; detailed page inspection still requires a private local reproduction.

The exporter validates every trace stream's producer/version before writing a ZIP. Unknown versions or malformed streams produce a fixed `timeline-N-withheld.txt` notice and **never** fall back to raw copying. A Playwright upgrade must update this deliberately narrow format adapter and pass the diagnostic test before changing the pinned dependency. The supported recording switches alone cannot guarantee credential safety: action arguments, free-form titles and error messages may still hold secrets. See the pinned [tracing options](https://github.com/microsoft/playwright/blob/v1.58.2/docs/src/api/class-tracing.md) and [test trace options](https://github.com/microsoft/playwright/blob/v1.58.2/packages/playwright/types/test.d.ts).

Raw Playwright HTML/JSON, traces, screenshots, network payloads, source attachments and storage state remain private and are **not uploaded**. Local failure-only tracing is unchanged: use `yarn playwright show-trace <trace.zip>` or `yarn playwright show-report` from `frontend/`. Screenshots remain optional debugging aids, never pass/fail baselines.

`node --test scripts/regression-diagnostics.test.cjs` exercises the exporter CLI with a real intentionally failed child Playwright assertion against an isolated loopback page. It confirms sentinel secrets were captured on action/network/DOM/source surfaces, adds hostile metadata/unknown fields/resources, audits the exported ZIP, verifies unknown/malformed format refusal, and opens the safe ZIP through the public `playwright show-trace` CLI in headless Chromium. The outer test must pass and the child must exit nonzero; this diagnostic fixture is separate from the 23 canonical browser cases and introduces no expected-failure, retry or skip in them. The browser CI job runs this validation and uploads only its safe sample under `browser-safe-timeline-validation-<run>-<attempt>`, proving the actual artifact upload path even on a green workflow.

For a local equivalent of the browser CI report, set `PLAYWRIGHT_JSON_OUTPUT_FILE=regression-report.json` and run `node scripts/regression.mjs browser --reporter=list,json,html` from the root (PowerShell: set the environment variable separately). Both suite commands always rebuild/start their owned runtime as needed; do not execute raw `playwright test` as a substitute. If the report is absent, `cases.md` explicitly directs you to installation/startup/build logs rather than claiming cases executed.

After a coordinated branch publication, find the run for its exact commit using `gh run list --repo Unknownflow/cvwo-forum --commit <sha>`; use `gh run view <run-id> --repo Unknownflow/cvwo-forum --log-failed` and download its failure artifact. A missing Docker daemon/image/browser, build failure, or failed assertion is a red job. Fix the cause and run again explicitly; do not hide failures with skips or retries.


## Clean-checkout verification

Use a fresh checkout of the complete integration commit. Confirm `git status --porcelain` is empty and `frontend/node_modules`, root/frontend `.env`, and browser storage-state files are absent before installation. Record `git rev-parse HEAD`, tool versions, image digest, command start/end times and exit status outside the checkout. Install locked frontend dependencies and Chromium explicitly using the setup commands above. From `backend/`, run `go mod download` and `go mod verify` with `GOFLAGS=-mod=readonly`.

Run `yarn --cwd frontend typecheck`, `yarn --cwd frontend typecheck:e2e`, `yarn --cwd frontend lint`, and the dotenv-free root production-build command above. Run the API and browser wrappers once each, retaining separate logs and actual exits. Repeat both complete commands in new processes at the same immutable commit. Only dependency downloads/build caches may be reused; each invocation must create fresh databases/hosts/browser contexts. API and browser may run concurrently because their generated owners, ports, databases and logs are independent. Do not interpret an expected guard failure or a filtered case as a complete passing suite.

The API job also covers other Go packages. To perform the same broader check locally without executing the API suite again, list packages with `go list ./...` in `backend/`, omit the exact `/regression` and `/internal/testsupport` package suffixes, then run `go test <remaining packages> -count=1 -timeout=5m`. Record the package list and exit. There are currently no test files in those remaining packages; this verifies compilation, not additional behavioral cases.

Inspect verbose/JSON outcomes: the complete source described by the matrix currently produces 151 named Go pass events (27 parent cases including 3 safety guards), zero failures/skips, and 23 Playwright cases. Preserve actual discovered names (`yarn --cwd frontend playwright test --list` lists without executing fixtures) and reconcile the matrix after any scenario rename/addition. No `skip`, `only`, expected-failure or retry workaround is allowed. Check tracked status/diff, committed lockfile hashes, generated artifacts and labelled container inventory after each verification round. Existing user-container identities must remain unchanged.

## Deliberate infrastructure and sensitivity checks

Run these guard checks separately from the passing-suite count. Capture the error, named case where available and nonzero outer exit; restore command-scoped environment immediately. Never stop Docker or a developer service to simulate missing infrastructure.

- `node scripts/regression.mjs api -run '^TestFreshMigrationsCanRerunAndServeProtectedForum$' -v` with `FORUM_TEST_POSTGRES_IMAGE=cvwo-regression-deliberately-missing:verification` must fail with `Docker and image ... required`; `--pull=never` prevents an implicit download and no owned database is created. First confirm that deliberately nonexistent image is absent.
- `yarn --cwd frontend playwright test --grep 'built application submits registration to the real migrated API'` with `FORUM_TEST_HOST_BINARY` and `FORUM_TEST_BUILD` absent must fail with `Missing regression runtime`. Raw Playwright is intentionally used only to prove the wrapper guard; normal execution always uses the wrapper.
- Invoking the browser wrapper through the resolved Node executable with an empty child `PATH` must fail `spawn go ENOENT` before Playwright starts. Export its command log and verify `cases.md` explicitly reports an unavailable report rather than claiming tests executed. `TestMissingDockerReportsRequiredInfrastructure` independently removes PATH only inside its own test and verifies the required Docker message.

For temporary sensitivity demonstrations, use an isolated checkout, back up exact bytes outside it, mutate one public behavior at a time and compile/build first. Require the existing named behavior assertion to fail with nonzero exit. Compilation/startup failures do not count. Restore exact bytes in a `finally` path, compare hashes and clean diff, rerun the restored case green, then run both full unmutated suites. Representative classes are authentication bypass, wrong counter/vote transition, broken submission/navigation, and failed optimistic recovery. Keep mutation patches, raw logs, exits and restoration hashes private outside the repository; record a safe summary on #31. A source line-ending change can alter checkout SHA256 without changing the Git blob: verify normalized bytes and Git object identity explicitly when reconciling proof from another checkout.

## Adding a behavioral case

Choose the confirmed public boundary: real HTTP/router/database for server contracts, or built-app browser interaction for routing, sessions and recovery. State the student-visible expected outcome before implementation. Add one focused named scenario, observe its intended assertion fail, make the smallest scoped correction, and rerun it green. Use fixtures from the helper contracts above; add unrelated matching content to expose search/identity leakage and use independent literals for expected ordering/totals. Refetch stored results after successful writes. For a controlled browser failure, intercept only its bounded HTTP request and assert feedback, accurate displayed state, unchanged durable content/counts, and successful retry. Keep normal paths real. Add the exact discovered case/title and relevant defect link to the matrix, then run the affected complete suite.

## Acting on diagnostics

First distinguish installation/build/startup failure from an executed assertion. For startup failures, use the command log even when Playwright never wrote a report. For executed cases, start with the first named failure and expected/actual public outcome, then the bounded application log. Open the exported timeline ZIP to inspect action/network durations and the failing action. Inspect a local raw retained trace if page/argument details are necessary; it contains synthetic network/session data and must remain private. Reproduce with the canonical wrapper and an exact `-run` or `--grep` filter, then run the complete affected suite after the fix. Never copy dotenv files, credentials, token values, storage state or full Docker inspection output into issue comments/artifacts.

To export a local failure, create `.regression-logs/` with only intended command logs, preserve the Playwright JSON result if available, then run `python scripts/regression-diagnostics.py --output <new-directory>`. Inspect the exported allowlisted files before sharing. Sanitization is defensive, so tests/logs must avoid credential bodies in the first place. CI uploads sanitized command/application text, named case/status summaries and credential-safe timeline ZIPs for seven days. Raw traces/screenshots/HTML remain local; a fresh local reproduction may be necessary for full page/argument details. A successful workflow naturally has no failure artifact; use its real check logs/counts rather than infer that a failure-upload step ran.
