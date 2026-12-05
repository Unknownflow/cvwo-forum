package regression_test

import (
	"testing"

	"github.com/cvwo_assignment/backend/internal/testsupport"
)

func TestSignupSessionFailureRollsBackAccount(t *testing.T) {
	h := testsupport.New(t)
	execSQL(t, h, `CREATE FUNCTION reject_session() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'regression session failure'; END $$; CREATE TRIGGER reject_session BEFORE INSERT ON refresh_tokens FOR EACH ROW EXECUTE FUNCTION reject_session()`)
	reject(t, h, h.Client(t), "POST", "/auth/signup", map[string]any{"username": "alice", "password": password})
	var users, sessions int
	if err := h.DB.Get(&users, "SELECT count(*) FROM users"); err != nil {
		t.Fatal(err)
	}
	if err := h.DB.Get(&sessions, "SELECT count(*) FROM refresh_tokens"); err != nil {
		t.Fatal(err)
	}
	if users != 0 || sessions != 0 {
		t.Fatalf("failed signup retained users=%d sessions=%d", users, sessions)
	}
	execSQL(t, h, "DROP TRIGGER reject_session ON refresh_tokens; DROP FUNCTION reject_session()")
	signup(t, h, "alice")
}
func TestRefreshFailurePreservesCredentialForRetry(t *testing.T) {
	h := testsupport.New(t)
	c := signup(t, h, "alice")
	old := cookieValue(t, h, c, "refresh_token")
	execSQL(t, h, `CREATE FUNCTION reject_session() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'regression session failure'; END $$; CREATE TRIGGER reject_session BEFORE INSERT ON refresh_tokens FOR EACH ROW EXECUTE FUNCTION reject_session()`)
	h.JSON(t, refreshClient(t, h, old), "GET", "/topics/?key=title&order=asc", nil, 401, nil)
	execSQL(t, h, "DROP TRIGGER reject_session ON refresh_tokens; DROP FUNCTION reject_session()")
	retried := refreshClient(t, h, old)
	h.JSON(t, retried, "GET", "/topics/?key=title&order=asc", nil, 200, nil)
	if cookieValue(t, h, retried, "refresh_token") == old {
		t.Fatal("retry did not rotate credential")
	}
}
