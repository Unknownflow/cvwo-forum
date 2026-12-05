# Regression tests

The suites exercise the real Go router, production migrations, PostgreSQL and built React application. They do not use production credentials or read root/frontend `.env` files. Missing infrastructure fails clearly; no suite skips, watches, or retries failures.

## Setup and commands

Use Go 1.25, Node 22, Yarn 1 and running Docker. From `frontend/`:

```sh
yarn install --frozen-lockfile
yarn playwright install chromium
```

Linux CI uses `yarn playwright install --with-deps chromium`. Provision the default test image with `docker pull postgres:18`. `FORUM_TEST_POSTGRES_IMAGE` can select another locally available PostgreSQL image (for example `postgres:latest`). Images must already be installed: the harness fails immediately instead of pulling implicitly. This selects only an image, never an existing connection. No `DB_*`, database URL or application `.env` is needed.

From the repository root:

```sh
node scripts/regression.mjs api
node scripts/regression.mjs browser
```

Equivalent commands in `frontend/` are `yarn regression:api` and `yarn regression:browser`. Arguments are forwarded: `yarn regression:api -run TestFreshMigrations` or `yarn regression:browser --grep "built application"`. `yarn typecheck`, `yarn typecheck:e2e`, `yarn lint` and `yarn build` run existing frontend checks separately. All commands return a failing exit status on failure.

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
