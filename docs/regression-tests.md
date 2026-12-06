# Regression tests

The suites exercise the real Go router, production migrations, PostgreSQL and built React application. They do not use production credentials or read root/frontend `.env` files. Missing infrastructure fails clearly; no suite skips, watches, or retries failures.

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

The Ubuntu 24.04 jobs pin the toolchain above and official action release commits. Playwright 1.58.2 is locked in Yarn. Each behavioral job explicitly pulls `postgres:18`, records its resolved digest, and sets `FORUM_TEST_POSTGRES_IMAGE=postgres:18`; the runtime uses `--pull=never`. The major tag receives supported PostgreSQL updates; the logged digest identifies the exact image used by a run. No PostgreSQL service, shared database, application secrets, dotenv files, or development compose setup is used. CI installs locked dependencies from checkout; the Go setup cache contains dependency/build data, never database fixtures or browser sessions. Steps propagate failure through `pipefail`, with no continue-on-error, test retries, expected failures, or watch mode.

On failure, each job uploads a distinct `*-failure-<run>-<attempt>` artifact with seven-day retention. It contains only sanitized command logs (including install/build/launcher failures before Playwright starts), bounded application log attachments when available, and `cases.md` with Playwright's executed names/status/durations. The exporter is `python3 scripts/regression-diagnostics.py --output regression-diagnostics`; it reads only `.regression-logs/*.log`, application text log attachments in `frontend/test-results`, and named outcomes from `frontend/regression-report.json`. Run it once with a new output directory. Logs redact credential fields, JWTs, database connection strings and source frames; tests must continue to avoid logging credentials or response bodies.

Raw Playwright HTML/JSON, traces, screenshots, network payloads, source attachments and storage state are **not uploaded**: they can contain synthetic passwords/session cookies. Raw traces remain available locally through the existing failure-only recording; inspect them with `yarn playwright show-trace <trace.zip>` or `yarn playwright show-report` from `frontend/`, and keep them private. CI-safe summaries deliberately omit those payloads, so reproducing a browser failure locally is necessary when its full trace is needed. Screenshots are optional debugging aids, never pass/fail baselines.

For a local equivalent of the browser CI report, set `PLAYWRIGHT_JSON_OUTPUT_FILE=regression-report.json` and run `node scripts/regression.mjs browser --reporter=list,json,html` from the root (PowerShell: set the environment variable separately). Both suite commands always rebuild/start their owned runtime as needed; do not execute raw `playwright test` as a substitute. If the report is absent, `cases.md` explicitly directs you to installation/startup/build logs rather than claiming cases executed.

After a coordinated branch publication, find the run for its exact commit using `gh run list --repo Unknownflow/cvwo-forum --commit <sha>`; use `gh run view <run-id> --repo Unknownflow/cvwo-forum --log-failed` and download its failure artifact. A missing Docker daemon/image/browser, build failure, or failed assertion is a red job. Fix the cause and run again explicitly; do not hide failures with skips or retries.
