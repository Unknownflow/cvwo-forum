package regression_test

import (
	"fmt"
	"net/http"
	"testing"

	"github.com/cvwo_assignment/backend/internal/models"
	"github.com/cvwo_assignment/backend/internal/testsupport"
)

const password = "RegressionPass1"

func signup(t *testing.T, h *testsupport.Harness, name string) *http.Client {
	t.Helper()
	c := h.Client(t)
	h.JSON(t, c, "POST", "/auth/signup", map[string]any{"username": name, "password": password}, 201, nil)
	return c
}
func topic(t *testing.T, h *testsupport.Harness, c *http.Client, title string) models.TopicResponse {
	t.Helper()
	h.JSON(t, c, "POST", "/topics/", map[string]any{"title": title, "author": "forged"}, 201, nil)
	var all []models.TopicResponse
	h.JSON(t, c, "GET", "/topics/?key=title&order=asc", nil, 200, &all)
	for _, v := range all {
		if v.Title == title {
			return v
		}
	}
	t.Fatal("created topic missing")
	return models.TopicResponse{}
}
func post(t *testing.T, h *testsupport.Harness, c *http.Client, id int, header string) models.PostResponse {
	t.Helper()
	h.JSON(t, c, "POST", "/posts/", map[string]any{"header": header, "body": "body " + header, "topicID": id, "author": "forged", "userID": 999}, 201, nil)
	var all []models.PostResponse
	h.JSON(t, c, "GET", fmt.Sprintf("/topics/%d/posts?key=created_at&order=asc", id), nil, 200, &all)
	for _, v := range all {
		if v.Header == header {
			return v
		}
	}
	t.Fatal("created post missing")
	return models.PostResponse{}
}
func comment(t *testing.T, h *testsupport.Harness, c *http.Client, id int, body string) models.CommentResponse {
	t.Helper()
	h.JSON(t, c, "POST", "/comments/", map[string]any{"body": body, "postID": id, "author": "forged", "userID": 999}, 201, nil)
	var all []models.CommentResponse
	h.JSON(t, c, "GET", fmt.Sprintf("/posts/%d/comments?key=created_at&order=asc", id), nil, 200, &all)
	for _, v := range all {
		if v.Body == body {
			return v
		}
	}
	t.Fatal("created comment missing")
	return models.CommentResponse{}
}
func reject(t *testing.T, h *testsupport.Harness, c *http.Client, method, path string, body any) {
	t.Helper()
	r := h.Request(t, c, method, path, body)
	defer r.Body.Close()
	if r.StatusCode < 400 {
		t.Fatalf("%s %s accepted with %d", method, path, r.StatusCode)
	}
}
func TestContributionsRequireTheirAuthenticatedAuthor(t *testing.T) {
	h := testsupport.New(t)
	alice := signup(t, h, "alice")
	bob := signup(t, h, "bob")
	a := topic(t, h, alice, "Alice topic")
	p := post(t, h, alice, a.ID, "Alice post")
	c := comment(t, h, alice, p.ID, "Alice comment")
	if a.Author != "alice" || p.Author != "alice" || c.Author != "alice" {
		t.Fatal("payload spoofed author")
	}
	for _, v := range []struct {
		kind string
		id   int
		body any
	}{{"topics", a.ID, map[string]any{"title": "stolen", "author": "bob"}}, {"posts", p.ID, map[string]any{"header": "stolen", "body": "stolen", "topicID": a.ID}}, {"comments", c.ID, map[string]any{"body": "stolen", "author": "bob", "postID": p.ID}}} {
		t.Run(v.kind, func(t *testing.T) {
			path := fmt.Sprintf("/%s/%d", v.kind, v.id)
			h.JSON(t, bob, "PUT", path, v.body, 403, nil)
			h.JSON(t, bob, "DELETE", path, nil, 403, nil)
		})
	}
	var got models.PostResponse
	h.JSON(t, alice, "GET", fmt.Sprintf("/posts/%d", p.ID), nil, 200, &got)
	if got.Header != p.Header || got.CommentsCount != 1 {
		t.Fatalf("forbidden requests changed post: %+v", got)
	}
}
func assertIntegrity(t *testing.T, h *testsupport.Harness) {
	t.Helper()
	for name, query := range map[string]string{"topicPostCounters": "SELECT count(*) FROM topics t WHERE t.posts_count <> (SELECT count(*) FROM posts p WHERE p.topic_id=t.id)", "postCommentCounters": "SELECT count(*) FROM posts p WHERE p.comments_count <> (SELECT count(*) FROM comments c WHERE c.post_id=p.id)", "postVoteCounters": "SELECT count(*) FROM posts p WHERE p.likes_count <> (SELECT COALESCE(sum(l.like_type),0) FROM likes l WHERE l.post_id=p.id)", "commentVoteCounters": "SELECT count(*) FROM comments c WHERE c.likes_count <> (SELECT COALESCE(sum(l.like_type),0) FROM likes l WHERE l.comment_id=c.id)", "duplicateVotes": "SELECT count(*) FROM (SELECT user_id,post_id,comment_id FROM likes GROUP BY user_id,post_id,comment_id HAVING count(*)>1) duplicate_votes"} {
		var mismatches int
		if err := h.DB.Get(&mismatches, query); err != nil {
			t.Fatal(err)
		}
		if mismatches != 0 {
			t.Fatalf("%s has %d inconsistent rows", name, mismatches)
		}
	}
}
