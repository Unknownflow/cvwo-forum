package regression_test

import (
	"fmt"
	"reflect"
	"testing"

	"github.com/cvwo_assignment/backend/internal/models"
	"github.com/cvwo_assignment/backend/internal/testsupport"
)

func execSQL(t *testing.T, h *testsupport.Harness, q string, args ...any) {
	t.Helper()
	if _, err := h.DB.Exec(q, args...); err != nil {
		t.Fatal(err)
	}
}
func TestWriteFailuresRollbackContentVotesAndCounters(t *testing.T) {
	h := testsupport.New(t)
	defer assertIntegrity(t, h)
	alice := signup(t, h, "alice")
	a := topic(t, h, alice, "Atomic topic")
	p := post(t, h, alice, a.ID, "Atomic post")
	c := comment(t, h, alice, p.ID, "Atomic reply")
	t.Run("postCreation", func(t *testing.T) {
		execSQL(t, h, "ALTER TABLE topics ADD CONSTRAINT reject_count CHECK(posts_count <= 1)")
		reject(t, h, alice, "POST", "/posts/", map[string]any{"header": "Must rollback", "body": "body", "topicID": a.ID})
		execSQL(t, h, "ALTER TABLE topics DROP CONSTRAINT reject_count")
		var rows []models.PostResponse
		h.JSON(t, alice, "GET", fmt.Sprintf("/topics/%d/posts?key=created_at&order=asc", a.ID), nil, 200, &rows)
		if len(rows) != 1 {
			t.Fatal("failed post creation persisted")
		}
	})
	t.Run("commentCreation", func(t *testing.T) {
		execSQL(t, h, "ALTER TABLE posts ADD CONSTRAINT reject_count CHECK(comments_count <= 1)")
		reject(t, h, alice, "POST", "/comments/", map[string]any{"body": "Must rollback", "author": "alice", "postID": p.ID})
		execSQL(t, h, "ALTER TABLE posts DROP CONSTRAINT reject_count")
		var rows []models.CommentResponse
		h.JSON(t, alice, "GET", fmt.Sprintf("/posts/%d/comments?key=created_at&order=asc", p.ID), nil, 200, &rows)
		if len(rows) != 1 {
			t.Fatal("failed comment creation persisted")
		}
	})
	t.Run("commentDeletion", func(t *testing.T) {
		execSQL(t, h, "ALTER TABLE posts ADD CONSTRAINT reject_count CHECK(comments_count >= 1)")
		reject(t, h, alice, "DELETE", fmt.Sprintf("/comments/%d", c.ID), nil)
		execSQL(t, h, "ALTER TABLE posts DROP CONSTRAINT reject_count")
		h.JSON(t, alice, "GET", fmt.Sprintf("/comments/%d", c.ID), nil, 200, nil)
	})

	t.Run("postDeletion", func(t *testing.T) {
		execSQL(t, h, "ALTER TABLE topics ADD CONSTRAINT reject_count CHECK(posts_count >= 1)")
		reject(t, h, alice, "DELETE", fmt.Sprintf("/posts/%d", p.ID), nil)
		execSQL(t, h, "ALTER TABLE topics DROP CONSTRAINT reject_count")
		h.JSON(t, alice, "GET", fmt.Sprintf("/posts/%d", p.ID), nil, 200, nil)
		h.JSON(t, alice, "GET", fmt.Sprintf("/comments/%d", c.ID), nil, 200, nil)
	})
	for _, kind := range []string{"posts", "comments"} {
		t.Run(kind+"Vote", func(t *testing.T) {
			id := p.ID
			field := "postID"
			if kind == "comments" {
				id = c.ID
				field = "commentID"
			}
			execSQL(t, h, "ALTER TABLE "+kind+" ADD CONSTRAINT reject_vote CHECK(likes_count <= 0)")
			reject(t, h, alice, "POST", "/"+kind+"/likes/", map[string]any{field: id, "likeType": 1})
			execSQL(t, h, "ALTER TABLE "+kind+" DROP CONSTRAINT reject_vote")
			assertVote(t, h, alice, kind, id, 0)
			vote(t, h, alice, kind, id, 1)
			execSQL(t, h, "ALTER TABLE "+kind+" ADD CONSTRAINT reject_vote CHECK(likes_count >= 1)")
			reject(t, h, alice, "DELETE", fmt.Sprintf("/%s/likes/%d?like_type=1", kind, id), nil)
			execSQL(t, h, "ALTER TABLE "+kind+" DROP CONSTRAINT reject_vote")
			assertVote(t, h, alice, kind, id, 1)
			h.JSON(t, alice, "DELETE", fmt.Sprintf("/%s/likes/%d?like_type=1", kind, id), nil, 200, nil)
			assertVote(t, h, alice, kind, id, 0)

		})
	}
}
func TestCRUDPersistsURLIdentityHierarchyProfilesAndCascades(t *testing.T) {
	h := testsupport.New(t)
	defer assertIntegrity(t, h)
	alice := signup(t, h, "alice")
	bob := signup(t, h, "bob")
	a := topic(t, h, alice, "Alice")
	b := topic(t, h, bob, "Bob")
	p := post(t, h, alice, a.ID, "Alice post")
	other := post(t, h, bob, b.ID, "Bob post")
	c := comment(t, h, alice, p.ID, "Alice reply")
	vote(t, h, bob, "posts", p.ID, 1)
	vote(t, h, bob, "comments", c.ID, 1)
	h.JSON(t, alice, "PUT", fmt.Sprintf("/topics/%d", a.ID), map[string]any{"id": b.ID, "title": "Alice edited", "author": "bob"}, 200, nil)
	h.JSON(t, alice, "PUT", fmt.Sprintf("/posts/%d", p.ID), map[string]any{"id": other.ID, "header": "Edited", "body": "Updated", "topicID": b.ID, "author": "bob"}, 200, nil)
	h.JSON(t, alice, "PUT", fmt.Sprintf("/comments/%d", c.ID), map[string]any{"id": 9999, "body": "Updated reply", "postID": other.ID, "author": "bob"}, 200, nil)
	var got models.PostResponse
	h.JSON(t, bob, "GET", fmt.Sprintf("/posts/%d", p.ID), nil, 200, &got)
	if got.Header != "Edited" || got.Body != "Updated" || got.Author != "alice" || got.TopicID != a.ID || got.CommentsCount != 1 || got.LikesCount != 1 {
		t.Fatalf("post not persisted correctly: %+v", got)
	}
	var reply models.CommentResponse
	h.JSON(t, bob, "GET", fmt.Sprintf("/comments/%d", c.ID), nil, 200, &reply)
	if reply.Body != "Updated reply" || reply.PostID != p.ID || reply.Author != "alice" {
		t.Fatal("reply lost identity/hierarchy")
	}
	for _, who := range []string{"alice", "bob"} {
		var rows []models.PostResponse
		h.JSON(t, alice, "GET", "/posts/user/"+who, nil, 200, &rows)
		if len(rows) != 1 || rows[0].Author != who || rows[0].Title == "" {
			t.Fatalf("profile %s = %+v", who, rows)
		}
	}
	h.JSON(t, alice, "DELETE", fmt.Sprintf("/comments/%d", c.ID), nil, 200, nil)
	reject(t, h, alice, "GET", fmt.Sprintf("/comments/%d", c.ID), nil)
	h.JSON(t, alice, "GET", fmt.Sprintf("/posts/%d", p.ID), nil, 200, &got)
	if got.CommentsCount != 0 {
		t.Fatal("comment count stale")
	}
	c = comment(t, h, alice, p.ID, "Cascade reply")
	vote(t, h, bob, "comments", c.ID, 1)
	h.JSON(t, alice, "DELETE", fmt.Sprintf("/posts/%d", p.ID), nil, 200, nil)
	reject(t, h, alice, "GET", fmt.Sprintf("/comments/%d", c.ID), nil)
	var topicGot models.TopicResponse
	h.JSON(t, alice, "GET", fmt.Sprintf("/topics/%d", a.ID), nil, 200, &topicGot)
	if topicGot.PostsCount != 0 {
		t.Fatal("topic count stale")
	}
	p = post(t, h, alice, a.ID, "Cascade post")
	c = comment(t, h, alice, p.ID, "Cascade reply")
	vote(t, h, bob, "posts", p.ID, 1)
	vote(t, h, bob, "comments", c.ID, 1)
	h.JSON(t, alice, "DELETE", fmt.Sprintf("/topics/%d", a.ID), nil, 200, nil)
	reject(t, h, alice, "GET", fmt.Sprintf("/posts/%d", p.ID), nil)
	reject(t, h, alice, "GET", fmt.Sprintf("/comments/%d", c.ID), nil)
	var remaining models.PostResponse
	h.JSON(t, bob, "GET", fmt.Sprintf("/posts/%d", other.ID), nil, 200, &remaining)
	if !reflect.DeepEqual(remaining, other) {
		t.Fatal("unrelated hierarchy changed")
	}
	expectIDs(t, h, alice, "/posts/user/alice", []int{})
	expectIDs(t, h, bob, "/posts/likes/?key=likes_count&order=desc", []int{})
	expectIDs(t, h, bob, "/comments/likes/?key=created_at&order=asc", []int{})

	var orphaned int
	if err := h.DB.Get(&orphaned, "SELECT count(*) FROM likes"); err != nil {
		t.Fatal(err)
	}
	if orphaned != 0 {
		t.Fatal("cascade left orphan votes")
	}
}
