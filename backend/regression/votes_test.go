package regression_test

import (
	"fmt"
	"net/http"
	"testing"

	"github.com/cvwo_assignment/backend/internal/models"
	"github.com/cvwo_assignment/backend/internal/testsupport"
	"github.com/cvwo_assignment/backend/internal/token"
)

func vote(t *testing.T, h *testsupport.Harness, c *http.Client, kind string, id, value int) {
	t.Helper()
	field := "postID"
	if kind == "comments" {
		field = "commentID"
	}
	h.JSON(t, c, "POST", "/"+kind+"/likes/", map[string]any{field: id, "likeType": value, "userID": 999}, 201, nil)
}
func assertVote(t *testing.T, h *testsupport.Harness, c *http.Client, kind string, id, want int) {
	t.Helper()
	var state struct {
		LikeType int `json:"likeType"`
		UserID   int `json:"userID"`
	}
	h.JSON(t, c, "GET", fmt.Sprintf("/%s/likes/%d", kind, id), nil, 200, &state)
	if want != 0 {
		claims, err := token.ValidateAccessToken(cookieValue(t, h, c, "access_token"))
		if err != nil {
			t.Fatal(err)
		}
		if state.UserID != claims.ID {
			t.Fatal("vote identity did not come from authenticated account")
		}
	}
	if state.LikeType != want {
		t.Fatalf("%s vote=%d want %d", kind, state.LikeType, want)
	}
	var target struct {
		LikesCount int `json:"likesCount"`
	}
	h.JSON(t, c, "GET", fmt.Sprintf("/%s/%d", kind, id), nil, 200, &target)
	if target.LikesCount != want {
		t.Fatalf("%s total=%d want %d", kind, target.LikesCount, want)
	}
}
func TestVoteTransitionsPersistAndSingleReadsAgree(t *testing.T) {
	h := testsupport.New(t)
	for _, kind := range []string{"posts", "comments"} {
		t.Run(kind, func(t *testing.T) {
			h.Reset(t)
			defer assertIntegrity(t, h)
			author := signup(t, h, "alice")
			voter := signup(t, h, "bob")
			a := topic(t, h, author, "Discussion")
			p := post(t, h, author, a.ID, "Contribution")
			id := p.ID
			if kind == "comments" {
				id = comment(t, h, author, p.ID, "Reply").ID
			}
			old := 0
			for _, next := range []int{1, 0, -1, 0, 1, -1, 1, 0} {
				t.Run(fmt.Sprintf("%d_to_%d", old, next), func(t *testing.T) {
					if old != 0 {
						h.JSON(t, voter, "DELETE", fmt.Sprintf("/%s/likes/%d?like_type=%d", kind, id, old), nil, 200, nil)
					}
					if next != 0 {
						vote(t, h, voter, kind, id, next)
					}
					assertVote(t, h, voter, kind, id, next)
					var liked []models.PostResponse
					h.JSON(t, voter, "GET", "/"+kind+"/likes/?key=likes_count&order=desc", nil, 200, &liked)
					want := 0
					if next == 1 {
						want = 1
					}
					if len(liked) != want {
						t.Fatalf("liked membership=%d want %d", len(liked), want)
					}
					var others []models.PostResponse
					h.JSON(t, author, "GET", "/"+kind+"/likes/?key=created_at&order=asc", nil, 200, &others)
					if len(others) != 0 {
						t.Fatal("Likes leaked across accounts")
					}
				})
				old = next
			}
		})
	}
}
func TestRepeatedVotesCannotDuplicateOrDriftTotals(t *testing.T) {
	h := testsupport.New(t)
	for _, kind := range []string{"posts", "comments"} {
		t.Run(kind, func(t *testing.T) {
			h.Reset(t)
			defer assertIntegrity(t, h)
			c := signup(t, h, "alice")
			a := topic(t, h, c, "Discussion")
			p := post(t, h, c, a.ID, "Contribution")
			id := p.ID
			if kind == "comments" {
				id = comment(t, h, c, p.ID, "Reply").ID
			}
			vote(t, h, c, kind, id, 1)
			field := "postID"
			if kind == "comments" {
				field = "commentID"
			}
			r := h.Request(t, c, "POST", "/"+kind+"/likes/", map[string]any{field: id, "likeType": 1})
			r.Body.Close()
			assertVote(t, h, c, kind, id, 1)
			h.JSON(t, c, "DELETE", fmt.Sprintf("/%s/likes/%d?like_type=-1", kind, id), nil, 200, nil)
			assertVote(t, h, c, kind, id, 0)
			reject(t, h, c, "DELETE", fmt.Sprintf("/%s/likes/%d?like_type=1", kind, id), nil)
			assertVote(t, h, c, kind, id, 0)
		})
	}
}
