package regression_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/cvwo_assignment/backend/internal/models"
	"github.com/cvwo_assignment/backend/internal/testsupport"
)

type concurrentResult struct {
	status int
	err    error
}

// Hold a disposable row lock until every HTTP mutation reaches PostgreSQL. This
// makes the overlap observable without sleeps, retries, or production hooks.
func overlap(t *testing.T, h *testsupport.Harness, c *http.Client, table string, id int, method, path string, body any) []int {
	t.Helper()
	tx, err := h.DB.Beginx()
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	if _, err = tx.Exec("SELECT id FROM "+table+" WHERE id=$1 FOR UPDATE", id); err != nil {
		t.Fatal(err)
	}
	const count = 6
	results := make(chan concurrentResult, count)
	data, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < count; i++ {
		go func() {
			req, err := http.NewRequest(method, h.Server.URL+path, bytes.NewReader(data))
			if err != nil {
				results <- concurrentResult{err: err}
				return
			}
			req.Header.Set("Content-Type", "application/json")
			res, err := c.Do(req)
			if err != nil {
				results <- concurrentResult{err: err}
				return
			}
			res.Body.Close()
			results <- concurrentResult{status: res.StatusCode}
		}()
	}
	deadline := time.Now().Add(5 * time.Second)
	for {
		var waiting int
		if err = h.DB.Get(&waiting, "SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock'"); err != nil {
			t.Fatal(err)
		}
		if waiting == count {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("only %d/%d operations reached the controlled overlap", waiting, count)
		}
		time.Sleep(10 * time.Millisecond)
	}
	if err = tx.Rollback(); err != nil {
		t.Fatal(err)
	}
	statuses := make([]int, 0, count)
	for i := 0; i < count; i++ {
		r := <-results
		if r.err != nil {
			t.Fatal(r.err)
		}
		statuses = append(statuses, r.status)
	}
	return statuses
}
func TestOverlappingDeletesDecrementCountersOnlyOnce(t *testing.T) {
	h := testsupport.New(t)
	for _, kind := range []string{"posts", "comments"} {
		t.Run(kind, func(t *testing.T) {
			h.Reset(t)
			defer assertIntegrity(t, h)
			c := signup(t, h, "alice")
			a := topic(t, h, c, "Topic")
			p := post(t, h, c, a.ID, "Post")
			id := p.ID
			if kind == "comments" {
				id = comment(t, h, c, p.ID, "Reply").ID
			}
			statuses := overlap(t, h, c, kind, id, "DELETE", fmt.Sprintf("/%s/%d", kind, id), nil)
			success := 0
			for _, status := range statuses {
				if status == 200 {
					success++
				} else if status < 400 {
					t.Fatalf("unexpected delete status %d", status)
				}
			}
			if success != 1 {
				t.Fatalf("successful overlapping deletes=%d want1", success)
			}
			if kind == "posts" {
				var got models.TopicResponse
				h.JSON(t, c, "GET", fmt.Sprintf("/topics/%d", a.ID), nil, 200, &got)
				if got.PostsCount != 0 {
					t.Fatalf("post total=%d", got.PostsCount)
				}
			} else {
				var got models.PostResponse
				h.JSON(t, c, "GET", fmt.Sprintf("/posts/%d", p.ID), nil, 200, &got)
				if got.CommentsCount != 0 {
					t.Fatalf("comment total=%d", got.CommentsCount)
				}
			}
		})
	}
}
func TestOverlappingVotesKeepOneEffectiveVote(t *testing.T) {
	h := testsupport.New(t)
	for _, kind := range []string{"posts", "comments"} {
		t.Run(kind, func(t *testing.T) {
			h.Reset(t)
			defer assertIntegrity(t, h)
			c := signup(t, h, "alice")
			a := topic(t, h, c, "Topic")
			p := post(t, h, c, a.ID, "Post")
			id := p.ID
			field := "postID"
			if kind == "comments" {
				id = comment(t, h, c, p.ID, "Reply").ID
				field = "commentID"
			}
			for _, sign := range []int{1, -1} {
				statuses := overlap(t, h, c, kind, id, "POST", "/"+kind+"/likes/", map[string]any{field: id, "likeType": sign})
				for _, status := range statuses {
					if status != 201 {
						t.Fatalf("overlapping vote=%d", status)
					}
				}
				assertVote(t, h, c, kind, id, sign)
			}
			statuses := overlap(t, h, c, kind, id, "DELETE", fmt.Sprintf("/%s/likes/%d?like_type=1", kind, id), nil)
			for _, status := range statuses {
				if status != 200 && status != 404 {
					t.Fatalf("overlapping removal=%d", status)
				}
			}
			assertVote(t, h, c, kind, id, 0)
			var duplicates int
			if err := h.DB.Get(&duplicates, "SELECT count(*) FROM (SELECT user_id,post_id,comment_id FROM likes GROUP BY user_id,post_id,comment_id HAVING count(*) > 1) duplicates"); err != nil {
				t.Fatal(err)
			}
			if duplicates != 0 {
				t.Fatal("duplicate effective votes")
			}
		})
	}
}
