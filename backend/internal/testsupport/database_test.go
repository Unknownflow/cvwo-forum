package testsupport_test

import (
	"context"
	"github.com/cvwo_assignment/backend/internal/testsupport"
	"strings"
	"testing"
)

func TestResetRefusesUnownedDatabase(t *testing.T) {
	for _, db := range []*testsupport.Database{nil, {}} {
		if err := db.Reset(context.Background()); err == nil {
			t.Fatal("unowned database reset must be refused")
		}
	}
}

func TestProvisioningRefusesUnrecognizedOwner(t *testing.T) {
	for _, owner := range []string{"postgres", "forum_test_production", "forum_test_../../shared"} {
		if _, err := testsupport.StartDatabase(context.Background(), owner); err == nil {
			t.Fatal("unrecognized owner must be refused before contacting Docker")
		}
	}
}

func TestMissingDockerReportsRequiredInfrastructure(t *testing.T) {
	t.Setenv("PATH", "")
	_, err := testsupport.StartDatabase(context.Background(), "")
	if err == nil || !strings.Contains(err.Error(), "start disposable PostgreSQL") || !strings.Contains(err.Error(), "required") {
		t.Fatalf("missing Docker must report required regression infrastructure, got %v", err)
	}
}
