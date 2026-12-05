// Package testsupport owns disposable infrastructure for real application tests.
// It never loads dotenv files or accepts an existing database connection string.
package testsupport

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/cvwo_assignment/backend/internal/database"
	"github.com/jmoiron/sqlx"
	_ "github.com/lib/pq"
)

const AccessSecret = "forum-regression-only-access-signing-secret"
const RefreshSecret = "forum-regression-only-refresh-signing-secret"

// Database owns exactly one ephemeral container, without host mounts or volumes.
type Database struct {
	Conn      *sqlx.DB
	Container string
	name      string
	once      sync.Once
	closeErr  error
}

// ConfigureEnvironment sets explicit test-only signing and cookie configuration.
func ConfigureEnvironment() {
	os.Setenv("JWT_ACCESS_TOKEN_SECRET", AccessSecret)
	os.Setenv("JWT_REFRESH_TOKEN_SECRET", RefreshSecret)
	os.Setenv("IS_PRODUCTION", "false")
	os.Setenv("DB_DEFAULT_ROLE", "student")
}

var ownerPattern = regexp.MustCompile(`^forum_test_[a-f0-9]{24}$`)

// StartDatabase provisions a new isolated PostgreSQL instance. owner may be empty
// to generate a unique name; callers supplying a name must generate 12 random bytes.
// Migrations run from backend/, matching the production migration runner.
func StartDatabase(ctx context.Context, owner string) (_ *Database, err error) {
	if owner == "" {
		random := make([]byte, 12)
		if _, err := rand.Read(random); err != nil {
			return nil, err
		}
		owner = "forum_test_" + hex.EncodeToString(random)
	}
	if !ownerPattern.MatchString(owner) {
		return nil, fmt.Errorf("refusing unrecognized disposable database owner")
	}
	random := make([]byte, 24)
	if _, err := rand.Read(random); err != nil {
		return nil, err
	}
	password := hex.EncodeToString(random)
	image := os.Getenv("FORUM_TEST_POSTGRES_IMAGE")
	if image == "" {
		image = "postgres:18"
	}
	d := &Database{Container: owner, name: owner}
	// Only mark ownership after docker run succeeds; a pre-existing name is never removed.
	command := exec.CommandContext(ctx, "docker", "run", "--pull=never", "--detach", "--rm", "--name", owner,
		"--label", "cvwo.regression.owner="+owner, "--publish", "127.0.0.1::5432",
		"--env", "POSTGRES_USER", "--env", "POSTGRES_PASSWORD", "--env", "POSTGRES_DB", image)
	command.Env = append(os.Environ(), "POSTGRES_USER=forum_test", "POSTGRES_PASSWORD="+password, "POSTGRES_DB="+owner)
	if output, err := command.CombinedOutput(); err != nil {
		return nil, fmt.Errorf("start disposable PostgreSQL (Docker and image %s required): %w: %s", image, err, strings.TrimSpace(string(output)))
	}
	defer func() {
		if err != nil {
			err = errors.Join(err, d.Close())
		}
	}()
	output, err := exec.CommandContext(ctx, "docker", "port", owner, "5432/tcp").CombinedOutput()
	if err != nil {
		return nil, fmt.Errorf("find owned PostgreSQL port: %w", err)
	}
	host, port, err := net.SplitHostPort(strings.TrimSpace(string(output)))
	if err != nil || host != "127.0.0.1" || port == "5432" || port == "3000" || port == "8000" || port == "8080" {
		return nil, fmt.Errorf("refusing unexpected disposable PostgreSQL address")
	}
	d.Conn, err = sqlx.Open("postgres", fmt.Sprintf("host=127.0.0.1 port=%s user=forum_test password=%s dbname=%s sslmode=disable connect_timeout=2", port, password, owner))
	if err != nil {
		return nil, fmt.Errorf("open disposable PostgreSQL: %w", err)
	}
	for {
		if err = d.Conn.PingContext(ctx); err == nil {
			break
		}
		select {
		case <-ctx.Done():
			return nil, fmt.Errorf("disposable PostgreSQL did not become ready: %w", ctx.Err())
		case <-time.After(100 * time.Millisecond):
		}
	}
	if err = d.Migrate(); err != nil {
		return nil, err
	}
	return d, nil
}

var migrationDirectory sync.Mutex

func (d *Database) Migrate() error {
	// The production runner intentionally uses file://migrations. Go test starts
	// in each package directory, so temporarily select the module root, serially.
	migrationDirectory.Lock()
	defer migrationDirectory.Unlock()
	original, err := os.Getwd()
	if err != nil {
		return err
	}
	directory := original
	for {
		if _, err := os.Stat(filepath.Join(directory, "migrations", "000001_init_schema.up.sql")); err == nil {
			break
		}
		parent := filepath.Dir(directory)
		if parent == directory {
			return fmt.Errorf("run regression tools from backend or one of its subdirectories: production migrations not found")
		}
		directory = parent
	}
	if err := os.Chdir(directory); err != nil {
		return err
	}
	defer os.Chdir(original)
	return database.RunMigrations(d.Conn)
}

// Reset refuses absent/unrecognized ownership and verifies the actual connection
// before truncating. Tests must not run in parallel against the same Database.
func (d *Database) Reset(ctx context.Context) error {
	if d == nil || d.Conn == nil || !ownerPattern.MatchString(d.name) || d.Container != d.name {
		return fmt.Errorf("refusing reset: missing disposable database ownership")
	}
	var name, user string
	if err := d.Conn.QueryRowContext(ctx, "SELECT current_database(), current_user").Scan(&name, &user); err != nil {
		return err
	}
	if name != d.name || user != "forum_test" {
		return fmt.Errorf("refusing reset: connection does not match owned disposable database")
	}
	_, err := d.Conn.ExecContext(ctx, "TRUNCATE likes, comments, posts, topics, refresh_tokens, users RESTART IDENTITY CASCADE")
	return err
}

func (d *Database) Close() error {
	d.once.Do(func() {
		if d.Conn != nil {
			_ = d.Conn.Close()
		}
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		// The random name and ownership label must both match before removal.
		output, err := exec.CommandContext(ctx, "docker", "inspect", "--format", `{{index .Config.Labels "cvwo.regression.owner"}}`, d.Container).CombinedOutput()
		if err != nil {
			d.closeErr = fmt.Errorf("inspect owned PostgreSQL for cleanup: %w", err)
			return
		}
		if strings.TrimSpace(string(output)) != d.name {
			d.closeErr = fmt.Errorf("refusing cleanup: ownership label mismatch")
			return
		}
		if _, err := exec.CommandContext(ctx, "docker", "rm", "--force", "--volumes", d.Container).CombinedOutput(); err != nil {
			d.closeErr = fmt.Errorf("remove owned PostgreSQL: %w", err)
		}
	})
	return d.closeErr
}
