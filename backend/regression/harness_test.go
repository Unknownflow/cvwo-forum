package regression_test

import (
	"net/http"
	"testing"

	"github.com/cvwo_assignment/backend/internal/testsupport"
)

func TestFreshMigrationsCanRerunAndServeProtectedForum(t *testing.T) {
	h := testsupport.New(t)
	h.Migrate(t)
	response := h.Request(t, h.Client(t), http.MethodGet, "/topics/", nil)
	defer response.Body.Close()
	if response.StatusCode != http.StatusUnauthorized {
		t.Fatalf("anonymous topics status = %d, want 401", response.StatusCode)
	}
}
