package testsupport

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/cvwo_assignment/backend/internal/router"
	"github.com/jmoiron/sqlx"
)

type Harness struct {
	DB       *sqlx.DB
	Database *Database
	Server   *httptest.Server
}

// New provisions a clean migrated database and real router for one independent case.
// It fails (never skips) when Docker/PostgreSQL is unavailable. Do not use t.Parallel:
// signing/cookie environment is process-global, and each Harness is serial.
func New(t testing.TB) *Harness {
	t.Helper()
	t.Setenv("JWT_ACCESS_TOKEN_SECRET", AccessSecret)
	t.Setenv("JWT_REFRESH_TOKEN_SECRET", RefreshSecret)
	t.Setenv("IS_PRODUCTION", "false")
	t.Setenv("DB_DEFAULT_ROLE", "student")
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	db, err := StartDatabase(ctx, "")
	if err != nil {
		t.Fatalf("regression infrastructure: %v", err)
	}
	t.Cleanup(func() {
		if err := db.Close(); err != nil {
			t.Errorf("regression infrastructure cleanup: %v", err)
		}
	})
	server := httptest.NewServer(router.Setup(db.Conn))
	t.Cleanup(server.Close)
	return &Harness{DB: db.Conn, Database: db, Server: server}
}

func (h *Harness) Migrate(t testing.TB) {
	t.Helper()
	if err := h.Database.Migrate(); err != nil {
		t.Fatalf("production migrations: %v", err)
	}
}
func (h *Harness) Reset(t testing.TB) {
	t.Helper()
	if err := h.Database.Reset(context.Background()); err != nil {
		t.Fatalf("fixture reset: %v", err)
	}
}
func (h *Harness) Client(t testing.TB) *http.Client {
	t.Helper()
	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatal(err)
	}
	return &http.Client{Jar: jar, Timeout: 10 * time.Second}
}

// Request sends JSON when body is non-nil, or literal bytes when it is []byte.
// The caller owns response.Body; use JSON for bounded decoding and automatic close.
func (h *Harness) Request(t testing.TB, client *http.Client, method, path string, body any) *http.Response {
	t.Helper()
	var data []byte
	if raw, ok := body.([]byte); ok {
		data = raw
	} else if body != nil {
		var err error
		data, err = json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
	}
	request, err := http.NewRequest(method, h.Server.URL+path, bytes.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	request.Header.Set("Content-Type", "application/json")
	response, err := client.Do(request)
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	return response
}

func (h *Harness) JSON(t testing.TB, client *http.Client, method, path string, body any, status int, target any) *http.Response {
	t.Helper()
	response := h.Request(t, client, method, path, body)
	defer response.Body.Close()
	if response.StatusCode != status {
		// Do not print bodies: authentication responses may carry credentials.
		t.Fatalf("%s %s status = %d, want %d", method, path, response.StatusCode, status)
	}
	if target != nil {
		if err := json.NewDecoder(io.LimitReader(response.Body, 2<<20)).Decode(target); err != nil {
			t.Fatalf("%s %s JSON: %v", method, path, err)
		}
	}
	return response
}
