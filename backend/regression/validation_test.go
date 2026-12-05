package regression_test

import (
	"encoding/json"
	"fmt"
	"reflect"
	"testing"

	"github.com/cvwo_assignment/backend/internal/models"
	"github.com/cvwo_assignment/backend/internal/testsupport"
)

func TestInvalidContentWritesLeaveHierarchyUnchanged(t *testing.T) {
	h := testsupport.New(t)
	for _, kind := range []string{"topics", "posts", "comments"} {
		t.Run(kind, func(t *testing.T) {
			h.Reset(t)
			defer assertIntegrity(t, h)
			c := signup(t, h, "alice")
			a := topic(t, h, c, "Original")
			p := post(t, h, c, a.ID, "Original")
			reply := comment(t, h, c, p.ID, "Original")
			id := a.ID
			valid := map[string]any{"title": "valid", "author": "alice"}
			if kind == "posts" {
				id = p.ID
				valid = map[string]any{"header": "valid", "body": "valid", "topicID": a.ID}
			}
			if kind == "comments" {
				id = reply.ID
				valid = map[string]any{"body": "valid", "author": "alice", "postID": p.ID}
			}
			bad := []any{[]byte("{"), map[string]any{}, map[string]any{"title": 33, "header": 33, "body": 33}, map[string]any{"title": " ", "header": " ", "body": " ", "author": "alice", "topicID": a.ID, "postID": p.ID}}
			for _, payload := range bad {
				for _, method := range []string{"POST", "PUT"} {
					path := "/" + kind + "/"
					if method == "PUT" {
						path += fmt.Sprint(id)
					}
					reject(t, h, c, method, path, payload)
				}
			}
			for _, badID := range []string{"invalid", "0", "-1", "99999"} {
				for _, method := range []string{"GET", "PUT", "DELETE"} {
					reject(t, h, c, method, "/"+kind+"/"+badID, valid)
				}
			}
			if kind != "topics" {
				field := "topicID"
				if kind == "comments" {
					field = "postID"
				}
				for _, parent := range []int{0, -1, 99999} {
					payload := map[string]any{}
					for k, v := range valid {
						payload[k] = v
					}
					payload[field] = parent
					reject(t, h, c, "POST", "/"+kind+"/", payload)
				}
				payload := map[string]any{}
				for k, v := range valid {
					if k != field {
						payload[k] = v
					}
				}
				reject(t, h, c, "POST", "/"+kind+"/", payload)
			}
			var got models.PostResponse
			h.JSON(t, c, "GET", fmt.Sprintf("/posts/%d", p.ID), nil, 200, &got)
			p.CommentsCount = 1
			if !reflect.DeepEqual(got, p) {
				t.Fatalf("invalid action changed post: %+v", got)
			}
			var topicGot models.TopicResponse
			h.JSON(t, c, "GET", fmt.Sprintf("/topics/%d", a.ID), nil, 200, &topicGot)
			if topicGot.Title != "Original" || topicGot.PostsCount != 1 {
				t.Fatal("invalid action changed topic")
			}
			var commentGot models.CommentResponse
			h.JSON(t, c, "GET", fmt.Sprintf("/comments/%d", reply.ID), nil, 200, &commentGot)
			if commentGot.Body != "Original" {
				t.Fatal("invalid action changed comment")
			}
		})
	}
}
func TestUnsupportedSortsAndMalformedVoteRequestsDoNotMutate(t *testing.T) {
	h := testsupport.New(t)
	defer assertIntegrity(t, h)
	c := signup(t, h, "alice")
	a := topic(t, h, c, "Original")
	p := post(t, h, c, a.ID, "Original")
	reply := comment(t, h, c, p.ID, "Original")
	for _, path := range []string{"/topics/", fmt.Sprintf("/topics/%d/posts", a.ID), fmt.Sprintf("/posts/%d/comments", p.ID), "/posts/likes/", "/comments/likes/"} {
		for _, query := range []string{"", "?key=unsupported&order=asc", "?key=created_at&order=sideways", "?key=likes_count;DELETE&order=desc"} {
			reject(t, h, c, "GET", path+query, nil)
		}
	}
	for _, kind := range []string{"posts", "comments"} {
		id := p.ID
		field := "postID"
		if kind == "comments" {
			id = reply.ID
			field = "commentID"
		}
		for _, body := range []any{[]byte("{"), map[string]any{}, map[string]any{field: id, "likeType": "wrong"}, map[string]any{field: id, "likeType": 0}, map[string]any{field: id, "likeType": 2}, map[string]any{field: 99999, "likeType": 1}, map[string]any{field: -1, "likeType": 1}} {
			reject(t, h, c, "POST", "/"+kind+"/likes/", body)
		}
		for _, query := range []string{"", "?like_type=bad", "?like_type=0", "?like_type=2"} {
			reject(t, h, c, "DELETE", fmt.Sprintf("/%s/likes/%d", kind, id)+query, nil)
		}
		assertVote(t, h, c, kind, id, 0)
	}
}
func TestTrailingJSONCannotAuthenticateOrMutate(t *testing.T) {
	h := testsupport.New(t)
	c := signup(t, h, "alice")
	a := topic(t, h, c, "Original")
	p := post(t, h, c, a.ID, "Original")
	reply := comment(t, h, c, p.ID, "Original")
	defer assertIntegrity(t, h)
	for _, row := range []struct {
		method, path string
		body         any
	}{{"POST", "/auth/signup", map[string]any{"username": "bob", "password": password}}, {"POST", "/auth/login", map[string]any{"username": "alice", "password": password}}, {"POST", "/topics/", map[string]any{"title": "Extra", "author": "alice"}}, {"PUT", fmt.Sprintf("/topics/%d", a.ID), map[string]any{"title": "Changed", "author": "alice"}}, {"POST", "/posts/", map[string]any{"header": "Extra", "body": "Extra", "topicID": a.ID}}, {"PUT", fmt.Sprintf("/posts/%d", p.ID), map[string]any{"header": "Changed", "body": "Changed", "topicID": a.ID}}, {"POST", "/comments/", map[string]any{"body": "Extra", "author": "alice", "postID": p.ID}}, {"PUT", fmt.Sprintf("/comments/%d", reply.ID), map[string]any{"body": "Changed", "author": "alice", "postID": p.ID}}, {"POST", "/posts/likes/", map[string]any{"postID": p.ID, "likeType": 1}}, {"POST", "/comments/likes/", map[string]any{"commentID": reply.ID, "likeType": 1}}} {
		t.Run(row.method+row.path, func(t *testing.T) {
			data, err := json.Marshal(row.body)
			if err != nil {
				t.Fatal(err)
			}
			r := h.Request(t, c, row.method, row.path, append(data, []byte(" {}")...))
			r.Body.Close()
			if r.StatusCode != 400 {
				t.Fatalf("trailing JSON status=%d want400", r.StatusCode)
			}
			if len(r.Cookies()) != 0 {
				t.Fatal("invalid body issued session cookies")
			}
		})
	}
	var got models.PostResponse
	h.JSON(t, c, "GET", fmt.Sprintf("/posts/%d", p.ID), nil, 200, &got)
	if got.Header != "Original" || got.CommentsCount != 1 || got.LikesCount != 0 {
		t.Fatal("trailing JSON mutated content")
	}
	expectIDs(t, h, c, "/topics/?key=title&order=asc", []int{a.ID})
	expectIDs(t, h, c, fmt.Sprintf("/topics/%d/posts?key=created_at&order=asc", a.ID), []int{p.ID})
}
