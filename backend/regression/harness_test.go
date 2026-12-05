package regression_test

import (
	"net/http"
	"testing"

	"github.com/cvwo_assignment/backend/internal/testsupport"
)

func TestFreshMigrationsCanRerunAndServeProtectedForum(t *testing.T) {
	h := testsupport.New(t)
	for _, stage := range []string{"fresh", "repeated"} {
		if stage == "repeated" {
			h.Migrate(t)
		}
		var version uint
		var dirty bool
		if err := h.DB.QueryRow("SELECT version, dirty FROM schema_migrations").Scan(&version, &dirty); err != nil {
			t.Fatal(err)
		}
		if version < 4 || dirty {
			t.Fatalf("%s production migrations: version=%d dirty=%v", stage, version, dirty)
		}
	}
	response := h.Request(t, h.Client(t), http.MethodGet, "/topics/", nil)
	defer response.Body.Close()
	if response.StatusCode != http.StatusUnauthorized {
		t.Fatalf("anonymous topics status = %d, want 401", response.StatusCode)
	}
}

// Reset is intentionally visible at the fixture boundary: the same registration
// must succeed again in a clean database, without relying on a shared transaction.
func TestFixtureResetRemovesPreviousStudent(t *testing.T) {
	h := testsupport.New(t)
	student := map[string]string{"username": "reset_student", "password": "RegressionPass1"}
	h.JSON(t, h.Client(t), http.MethodPost, "/auth/signup", student, http.StatusCreated, nil)
	h.Reset(t)
	h.JSON(t, h.Client(t), http.MethodPost, "/auth/signup", student, http.StatusCreated, nil)
}
