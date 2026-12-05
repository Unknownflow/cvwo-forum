package regression_test

import (
	"fmt"
	"github.com/cvwo_assignment/backend/internal/models"
	"github.com/cvwo_assignment/backend/internal/testsupport"
	"net/http"
	"testing"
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
