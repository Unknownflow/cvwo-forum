package regression_test

import (
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/cvwo_assignment/backend/internal/testsupport"
	"github.com/cvwo_assignment/backend/internal/token"
	"github.com/golang-jwt/jwt/v5"
)

func cookieValue(t *testing.T, h *testsupport.Harness, c *http.Client, name string) string {
	t.Helper()
	u, _ := url.Parse(h.Server.URL)
	for _, v := range c.Jar.Cookies(u) {
		if v.Name == name {
			return v.Value
		}
	}
	t.Fatalf("missing %s cookie", name)
	return ""
}
func refreshClient(t *testing.T, h *testsupport.Harness, value string) *http.Client {
	t.Helper()
	c := h.Client(t)
	u, _ := url.Parse(h.Server.URL)
	c.Jar.SetCookies(u, []*http.Cookie{{Name: "refresh_token", Value: value, Path: "/"}})
	return c
}
func TestRefreshSurvivesOtherAccountsAndRotatesOnce(t *testing.T) {
	h := testsupport.New(t)
	alice := signup(t, h, "alice")
	old := cookieValue(t, h, alice, "refresh_token")
	_ = signup(t, h, "bob")
	fresh := refreshClient(t, h, old)
	accessClaims, err := token.ValidateAccessToken(cookieValue(t, h, alice, "access_token"))
	if err != nil {
		t.Fatal(err)
	}
	accessClaims.ExpiresAt = jwt.NewNumericDate(time.Now().Add(-time.Hour))
	expired, err := jwt.NewWithClaims(jwt.SigningMethodHS256, accessClaims).SignedString([]byte(testsupport.AccessSecret))
	if err != nil {
		t.Fatal(err)
	}
	endpoint, _ := url.Parse(h.Server.URL)
	fresh.Jar.SetCookies(endpoint, []*http.Cookie{{Name: "access_token", Value: expired, Path: "/"}})
	renewal := h.JSON(t, fresh, "POST", "/topics/", map[string]any{"title": "Renewed write", "author": "spoof"}, 201, nil)
	if len(renewal.Cookies()) != 2 {
		t.Fatal("refresh did not replace both session cookies")
	}
	next := cookieValue(t, h, fresh, "refresh_token")
	if next == old {
		t.Fatal("refresh rotation reused the old credential")
	}
	h.JSON(t, refreshClient(t, h, old), "GET", "/topics/?key=title&order=asc", nil, 401, nil)
	var topics []struct {
		Author string `json:"author"`
	}
	h.JSON(t, refreshClient(t, h, next), "GET", "/topics/?key=title&order=asc", nil, 200, &topics)
	if len(topics) != 1 || topics[0].Author != "alice" {
		t.Fatal("refresh did not execute the original write once as Alice")
	}
}
func TestSignupRoleComesFromServer(t *testing.T) {
	h := testsupport.New(t)
	t.Setenv("DB_DEFAULT_ROLE", "student")
	c := h.Client(t)
	h.JSON(t, c, "POST", "/auth/signup", map[string]any{"username": "alice", "password": password, "role": "admin"}, 201, nil)
	claims, err := token.ValidateAccessToken(cookieValue(t, h, c, "access_token"))
	if err != nil {
		t.Fatal(err)
	}
	if claims.Role != "student" {
		t.Fatalf("role = %q, want server role", claims.Role)
	}
	h.JSON(t, c, "POST", "/auth/login", map[string]any{"username": "alice", "password": password, "role": "admin"}, 202, nil)
	claims, err = token.ValidateAccessToken(cookieValue(t, h, c, "access_token"))
	if err != nil || claims.Role != "student" {
		t.Fatal("login trusted payload role")
	}
}
func TestEveryForumRouteRequiresSession(t *testing.T) {
	h := testsupport.New(t)
	for _, row := range []struct{ method, path string }{{"GET", "/topics/?key=title&order=asc"}, {"POST", "/topics/"}, {"GET", "/topics/1"}, {"PUT", "/topics/1"}, {"DELETE", "/topics/1"}, {"GET", "/topics/1/posts?key=created_at&order=asc"}, {"POST", "/posts/"}, {"GET", "/posts/1"}, {"PUT", "/posts/1"}, {"DELETE", "/posts/1"}, {"GET", "/posts/user/alice"}, {"GET", "/posts/1/comments?key=created_at&order=asc"}, {"POST", "/comments/"}, {"GET", "/comments/1"}, {"PUT", "/comments/1"}, {"DELETE", "/comments/1"}, {"GET", "/posts/likes/?key=likes_count&order=desc"}, {"POST", "/posts/likes/"}, {"GET", "/posts/likes/1"}, {"DELETE", "/posts/likes/1?like_type=1"}, {"GET", "/comments/likes/?key=likes_count&order=desc"}, {"POST", "/comments/likes/"}, {"GET", "/comments/likes/1"}, {"DELETE", "/comments/likes/1?like_type=1"}} {
		for _, bad := range []bool{false, true} {
			t.Run(fmt.Sprintf("%s_%s_invalid=%v", row.method, row.path, bad), func(t *testing.T) {
				c := h.Client(t)
				if bad {
					u, _ := url.Parse(h.Server.URL)
					c.Jar.SetCookies(u, []*http.Cookie{{Name: "access_token", Value: "invalid", Path: "/"}})
				}
				h.JSON(t, c, row.method, row.path, map[string]any{"title": "valid", "header": "valid", "body": "valid", "author": "alice", "topicID": 1, "postID": 1, "commentID": 1, "likeType": 1}, 401, nil)
			})
		}
	}
}
func TestCredentialValidationBoundariesAndUsableLogin(t *testing.T) {
	h := testsupport.New(t)
	for _, row := range []struct {
		name, pass string
		valid      bool
	}{{"seven", "Aa12345", false}, {"eight", "Aa123456", true}, {"sixtyfour", "Aa1" + strings.Repeat("x", 61), true}, {"sixtyfive", "Aa1" + strings.Repeat("x", 62), false}, {"uppercase", "PASSWORD1", false}, {"lowercase", "password1", false}, {"digit", "Password", false}, {"punctuation", "Abc123!@", true}, {"empty", "", false}} {
		t.Run(row.name, func(t *testing.T) {
			h.Reset(t)
			c := h.Client(t)
			r := h.Request(t, c, "POST", "/auth/signup", map[string]any{"username": "alice", "password": row.pass})
			r.Body.Close()
			if row.valid {
				if r.StatusCode != 201 {
					t.Fatalf("signup=%d", r.StatusCode)
				}
				loginClient := h.Client(t)
				h.JSON(t, loginClient, "POST", "/auth/login", map[string]any{"username": "alice", "password": row.pass}, 202, nil)
				h.JSON(t, loginClient, "GET", "/topics/?key=title&order=asc", nil, 200, nil)
				h.JSON(t, c, "GET", "/topics/?key=title&order=asc", nil, 200, nil)
				reject(t, h, h.Client(t), "POST", "/auth/signup", map[string]any{"username": "alice", "password": row.pass})
			} else {
				if r.StatusCode < 400 {
					t.Fatalf("invalid signup=%d", r.StatusCode)
				}
				if len(r.Cookies()) != 0 {
					t.Fatal("invalid signup issued cookies")
				}
				var n int
				if err := h.DB.Get(&n, "SELECT count(*) FROM users"); err != nil {
					t.Fatal(err)
				}
				if n != 0 {
					t.Fatal("partial account created")
				}
			}
			h.JSON(t, h.Client(t), "POST", "/auth/login", map[string]any{"username": "alice", "password": "wrong"}, 401, nil)
		})
	}
	for _, body := range []any{[]byte("{"), map[string]any{"username": 23, "password": password}, map[string]any{"username": " ", "password": password}, map[string]any{"password": password}} {
		h.Reset(t)
		reject(t, h, h.Client(t), "POST", "/auth/signup", body)
		var n int
		if err := h.DB.Get(&n, "SELECT count(*) FROM users"); err != nil {
			t.Fatal(err)
		}
		if n != 0 {
			t.Fatal("invalid details created partial account")
		}
	}
}
func TestCookieModesCORSAndLogoutRevocation(t *testing.T) {
	h := testsupport.New(t)
	for _, production := range []bool{false, true} {
		t.Run(fmt.Sprint(production), func(t *testing.T) {
			h.Reset(t)
			t.Setenv("IS_PRODUCTION", fmt.Sprint(production))
			c := h.Client(t)
			r := h.JSON(t, c, "POST", "/auth/signup", map[string]any{"username": "alice", "password": password}, 201, nil)
			if len(r.Cookies()) != 2 {
				t.Fatal("missing session cookie pair")
			}
			for _, cookie := range r.Cookies() {
				same := http.SameSiteLaxMode
				if production {
					same = http.SameSiteNoneMode
				}
				if !cookie.HttpOnly || cookie.Path != "/" || cookie.Secure != production || cookie.SameSite != same {
					t.Fatalf("unsafe %s attributes", cookie.Name)
				}
			}
		})
	}
	t.Setenv("IS_PRODUCTION", "false")
	h.Reset(t)
	alice := signup(t, h, "alice")
	old := cookieValue(t, h, alice, "refresh_token")
	bob := signup(t, h, "bob")
	bobRefresh := cookieValue(t, h, bob, "refresh_token")
	r := h.JSON(t, alice, "POST", "/auth/logout", nil, 200, nil)
	for _, cookie := range r.Cookies() {
		if cookie.MaxAge >= 0 || !cookie.HttpOnly || cookie.Path != "/" {
			t.Fatal("logout did not expire cookies")
		}
	}
	h.JSON(t, refreshClient(t, h, old), "GET", "/topics/?key=title&order=asc", nil, 401, nil)
	h.JSON(t, refreshClient(t, h, bobRefresh), "GET", "/topics/?key=title&order=asc", nil, 200, nil)
	for _, origin := range []string{"http://localhost:3000", "https://untrusted.example"} {
		req, _ := http.NewRequest("OPTIONS", h.Server.URL+"/topics/", nil)
		req.Header.Set("Origin", origin)
		req.Header.Set("Access-Control-Request-Method", "POST")
		res, err := h.Client(t).Do(req)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		allowed := res.Header.Get("Access-Control-Allow-Origin")
		if origin == "http://localhost:3000" {
			if allowed != origin || res.Header.Get("Access-Control-Allow-Credentials") != "true" {
				t.Fatal("configured CORS origin not allowed")
			}
		} else if allowed != "" {
			t.Fatal("untrusted origin allowed")
		}
	}
}
func TestRefreshCredentialCanBeConsumedOnlyOnce(t *testing.T) {
	h := testsupport.New(t)
	c := signup(t, h, "alice")
	old := cookieValue(t, h, c, "refresh_token")
	start := make(chan struct{})
	type requestResult struct {
		response *http.Response
		err      error
	}
	results := make(chan requestResult, 8)
	for i := 0; i < 8; i++ {
		client := refreshClient(t, h, old)
		go func() {
			<-start
			req, _ := http.NewRequest("GET", h.Server.URL+"/topics/?key=title&order=asc", nil)
			res, err := client.Do(req)
			if err != nil {
				results <- requestResult{nil, err}
				return
			}
			results <- requestResult{res, nil}
		}()
	}
	close(start)
	success := 0
	var survivor string
	for i := 0; i < 8; i++ {
		result := <-results
		if result.err != nil {
			t.Fatal(result.err)
		}
		r := result.response
		r.Body.Close()
		if r.StatusCode == 200 {
			success++
			for _, cookie := range r.Cookies() {
				if cookie.Name == "refresh_token" {
					survivor = cookie.Value
				}
			}
		} else if r.StatusCode != 401 {
			t.Fatalf("refresh status=%d", r.StatusCode)
		}
	}
	if success != 1 {
		t.Fatalf("overlapping refresh successes=%d, want exactly one", success)
	}
	if survivor == old {
		t.Fatal("rotation reissued consumed credential")
	}
	h.JSON(t, refreshClient(t, h, old), "GET", "/topics/?key=title&order=asc", nil, 401, nil)
	h.JSON(t, refreshClient(t, h, survivor), "GET", "/topics/?key=title&order=asc", nil, 200, nil)
}
func TestInvalidRefreshCredentialsCannotRenew(t *testing.T) {
	h := testsupport.New(t)
	c := signup(t, h, "alice")
	claims, err := token.ValidateAccessToken(cookieValue(t, h, c, "access_token"))
	if err != nil {
		t.Fatal(err)
	}
	for _, kind := range []string{"malformed", "tampered", "expiredJWT", "expiredDatabase", "revoked", "absent", "identityMismatch"} {
		t.Run(kind, func(t *testing.T) {
			_, err := h.DB.Exec("DELETE FROM refresh_tokens")
			if err != nil {
				t.Fatal(err)
			}
			fixture := *claims
			fixture.ID = claims.ID
			fixture.RegisteredClaims = jwt.RegisteredClaims{ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)), ID: kind}
			secret := testsupport.RefreshSecret
			expires := time.Now().Add(time.Hour)
			revoked := false
			if kind == "tampered" {
				secret = "wrong-test-secret"
			}
			if kind == "expiredJWT" {
				fixture.ExpiresAt = jwt.NewNumericDate(time.Now().Add(-time.Hour))
			}
			if kind == "expiredDatabase" {
				expires = time.Now().UTC().Add(-24 * time.Hour)
			}
			if kind == "revoked" {
				revoked = true
			}
			if kind == "identityMismatch" {
				fixture.ID += 99
			}
			signed, err := jwt.NewWithClaims(jwt.SigningMethodHS256, fixture).SignedString([]byte(secret))
			if err != nil {
				t.Fatal(err)
			}
			if kind == "malformed" {
				signed = "invalid"
			}
			if kind != "absent" {
				_, err = h.DB.Exec("INSERT INTO refresh_tokens(user_id,token,expires_at,is_revoked) VALUES($1,$2,$3,$4)", claims.ID, signed, expires, revoked)
				if err != nil {
					t.Fatal(err)
				}
			}
			r := h.JSON(t, refreshClient(t, h, signed), "GET", "/topics/?key=title&order=asc", nil, 401, nil)
			if len(r.Cookies()) != 0 {
				t.Fatal("invalid refresh issued credentials")
			}
		})
	}
}
func TestWhitespaceUsernameDoesNotCreatePartialAccount(t *testing.T) {
	h := testsupport.New(t)
	c := h.Client(t)
	h.JSON(t, c, "POST", "/auth/signup", map[string]any{"username": " alice ", "password": password}, 201, nil)
	h.JSON(t, h.Client(t), "POST", "/auth/login", map[string]any{"username": "alice", "password": password}, 202, nil)
	h.JSON(t, c, "GET", "/topics/?key=title&order=asc", nil, 200, nil)
	reject(t, h, h.Client(t), "POST", "/auth/signup", map[string]any{"username": " alice ", "password": password})
	var users, sessions int
	if err := h.DB.Get(&users, "SELECT count(*) FROM users"); err != nil {
		t.Fatal(err)
	}
	if err := h.DB.Get(&sessions, "SELECT count(*) FROM refresh_tokens WHERE is_revoked=false"); err != nil {
		t.Fatal(err)
	}
	if users != 1 || sessions != 1 {
		t.Fatalf("users=%d active sessions=%d", users, sessions)
	}
}
