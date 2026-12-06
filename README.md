# NUS Forum

A discussion platform for National University of Singapore students to exchange ideas, ask questions and participate in campus conversations. Built for the CVWO Winter Assignment 2025 with React, Go and PostgreSQL.

[Frontend deployment](https://nus-forum.vercel.app/) · [Backend deployment](https://nus-forum-server.onrender.com) · [Regression test guide](docs/regression-tests.md)

## Features

- **Discussions:** Create topics, publish posts and reply with comments. Authors can edit and delete their own content.
- **Discovery:** Search topics and discussions, and sort results within the relevant topic or post.
- **Voting:** Upvote or downvote posts and comments, and revisit liked content from the Likes page.
- **Profiles:** Browse posts published by other users.
- **Accounts:** Register, sign in and sign out, with cookie-based access and refresh tokens protecting forum routes.

## Technology

| Layer    | Technologies                                                           |
| -------- | ---------------------------------------------------------------------- |
| Frontend | React 18, TypeScript, Material UI, React Router, TanStack Query, Axios |
| Backend  | Go, chi, sqlx, JWT authentication                                      |
| Database | PostgreSQL, versioned SQL migrations with golang-migrate               |
| Testing  | Go HTTP/database regression tests, Playwright functional browser tests |
| Tooling  | Yarn Classic, Docker Compose, GitHub Actions                           |

## Run with Docker

Install and start Docker with Docker Compose. Go, Node.js, Yarn and PostgreSQL run inside containers, so you do not need to install them locally.

1. Clone the repository:

   ```sh
   git clone https://github.com/Unknownflow/cvwo-forum.git
   cd cvwo-forum
   ```

2. Copy [`.env.example`](.env.example) to `.env` in the repository root and [`frontend/.env.example`](frontend/.env.example) to `frontend/.env`. Update the database credentials and replace both JWT secret placeholders with separate, randomly generated values. For Docker, keep `DB_HOST=postgres`, `DB_PORT=5432`, `DB_DEFAULT_ROLE=user` and `IS_PRODUCTION=false`. Set `REACT_APP_API_BASE_URL=http://localhost:8000` in `frontend/.env`.

3. Build the application images:

   ```sh
   docker compose build
   ```

4. Start the services:

   ```sh
   docker compose up -d
   ```

5. Open [http://localhost:3000](http://localhost:3000) and register an account once the frontend is ready. The backend applies database migrations on startup.

### Manage the application

| Service     | Address                                        |
| ----------- | ---------------------------------------------- |
| Frontend    | [http://localhost:3000](http://localhost:3000) |
| Backend API | [http://localhost:8000](http://localhost:8000) |
| PostgreSQL  | `localhost:5432`                               |
| Adminer     | [http://localhost:8080](http://localhost:8080) |

In Adminer, select PostgreSQL, use server `postgres`, and enter the database name and credentials from your root `.env`.

```sh
# Check services and follow startup logs
docker compose ps
docker compose logs -f

# Stop and remove containers; keep database data
docker compose down
```

Database data persists in the named `pgdata` volume. After changing application code or `frontend/.env`, run `docker compose build` and `docker compose up -d` again.

## Development without Docker

Use the CI toolchain: Go **1.25.5**, Node.js **22.17.0** and Yarn Classic **1.22.22** (`npm install --global yarn@1.22.22`), plus a local PostgreSQL server.

1. Copy the root and frontend environment templates as described above. Set `DB_HOST=localhost` and update the database connection values in the root `.env` to match your local PostgreSQL installation. Create the configured database and ensure its user can apply migrations.
2. Start Go from `backend/` so it can load `../.env` and run migrations:

   ```sh
   cd backend
   go mod download
   go run ./cmd/server/main.go
   ```

3. In a second terminal at the repository root, start React:

   ```sh
   cd frontend
   yarn install --frozen-lockfile --non-interactive
   yarn start
   ```

Use `REACT_APP_API_BASE_URL=http://localhost:8000` in `frontend/.env` and open [http://localhost:3000](http://localhost:3000), an origin allowed by the API's CORS configuration. Restart React after changing frontend environment variables. Keep local credentials in the untracked `.env` files.

## Testing and quality checks

The regression suites exercise the real API, production migrations and isolated PostgreSQL databases. Functional browser tests also run the built React application. They cover authentication, permissions, data integrity, discussion workflows, search, sorting, voting and recovery from failed requests. Appearance-only assertions are excluded.

After installing frontend dependencies, prepare Docker and Chromium:

```sh
docker pull postgres:18
yarn --cwd frontend playwright install chromium
```

On Linux, use `playwright install --with-deps chromium` when browser system dependencies are needed. Run both suites from the repository root:

```sh
node scripts/regression.mjs api
node scripts/regression.mjs browser
```

Each suite provisions and cleans up its own test resources. Application `.env` files and development databases are not used. The current suite includes 151 named Go outcomes, including parent cases and infrastructure guards, and 23 functional browser cases.

Run frontend checks separately:

```sh
yarn --cwd frontend typecheck
yarn --cwd frontend typecheck:e2e
yarn --cwd frontend lint
yarn --cwd frontend build
```

The [regression workflow](.github/workflows/regression.yml) runs frontend checks, API regressions and browser regressions on every pull request and branch push. See the [test guide](docs/regression-tests.md) for CI-equivalent builds, isolation, failure diagnostics and adding tests, and the [coverage matrix](docs/regression-story-matrix.md) for the behaviors covered.

## Project structure

```text
.
├── backend/
│   ├── cmd/server/       # API entry point
│   ├── internal/
│   │   ├── handlers/    # HTTP request and response handling
│   │   ├── middlewares/ # Authentication and CORS
│   │   ├── repository/  # PostgreSQL queries and transactions
│   │   ├── router/      # Router assembly
│   │   ├── routes/      # Endpoint registration
│   │   ├── service/     # Business logic
│   │   └── testsupport/ # Isolated API/database test fixtures
│   ├── migrations/     # Versioned database schema
│   └── regression/     # API tests and test-only app host
├── frontend/
│   ├── e2e/            # Functional browser tests
│   └── src/            # React pages, components, hooks and API clients
├── scripts/            # Regression runners, builds and safe diagnostics
├── docs/               # Test guide, coverage matrix and project conventions
├── .github/workflows/  # Continuous integration
└── docker-compose.yml  # Application, PostgreSQL and Adminer services
```

## API overview

Paths below are relative to the API base URL. Forum endpoints require authentication through HTTP-only access and refresh cookies. Token refresh is handled by authentication middleware when a protected request needs a new access token.

| Resource                | Endpoints                                                                     |
| ----------------------- | ----------------------------------------------------------------------------- |
| Authentication          | `POST /auth/signup`, `POST /auth/login`, `POST /auth/logout`                  |
| Topics                  | `GET/POST /topics`, `GET/PUT/DELETE /topics/{id}`                             |
| Posts                   | `POST /posts`, `GET/PUT/DELETE /posts/{id}`, `GET /topics/{id}/posts`         |
| Comments                | `POST /comments`, `GET/PUT/DELETE /comments/{id}`, `GET /posts/{id}/comments` |
| Profiles                | `GET /posts/user/{user}`                                                      |
| Post votes and Likes    | `GET/POST /posts/likes`, `GET/DELETE /posts/likes/{id}`                       |
| Comment votes and Likes | `GET/POST /comments/likes`, `GET/DELETE /comments/likes/{id}`                 |

See the [route definitions](backend/internal/routes/routes.go) and [request and response models](backend/internal/models) for implementation details.

## License

Distributed under the [MIT License](LICENSE).
