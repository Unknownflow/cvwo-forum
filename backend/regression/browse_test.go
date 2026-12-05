package regression_test

import (
	"fmt"
	"github.com/cvwo_assignment/backend/internal/models"
	"github.com/cvwo_assignment/backend/internal/testsupport"
	"net/http"
	"reflect"
	"testing"
)

func expectIDs(t *testing.T, h *testsupport.Harness, c *http.Client, path string, want []int) {
	t.Helper()
	var rows []struct {
		ID int `json:"id"`
	}
	h.JSON(t, c, "GET", path, nil, 200, &rows)
	got := make([]int, len(rows))
	for i, v := range rows {
		got[i] = v.ID
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%s IDs=%v want %v", path, got, want)
	}
}
func TestSortsScopedSearchLikesAndProfiles(t *testing.T) {
	h := testsupport.New(t)
	alice := signup(t, h, "alice")
	bob := signup(t, h, "bob")
	z := topic(t, h, alice, "Zulu")
	a := topic(t, h, bob, "Alpha")
	m := topic(t, h, bob, "Middle")
	p1 := post(t, h, alice, z.ID, "Needle high")
	p2 := post(t, h, alice, z.ID, "Second")
	p3 := post(t, h, alice, z.ID, "Third")
	foreign := post(t, h, bob, a.ID, "Needle unrelated")
	c1 := comment(t, h, alice, p1.ID, "Needle high")
	c2 := comment(t, h, alice, p1.ID, "Needle low")
	c3 := comment(t, h, alice, p1.ID, "Other")
	comment(t, h, bob, foreign.ID, "Needle unrelated")
	execSQL(t, h, "UPDATE posts SET body='nEeDlE body' WHERE id=$1", p2.ID)
	execSQL(t, h, "UPDATE posts SET created_at=TIMESTAMPTZ '2020-01-01 UTC' + (CASE id WHEN $1 THEN 3 WHEN $2 THEN 1 ELSE 2 END)*INTERVAL '1 day' WHERE topic_id=$3", p1.ID, p2.ID, z.ID)
	execSQL(t, h, "UPDATE comments SET created_at=TIMESTAMPTZ '2020-01-01 UTC' + (CASE id WHEN $1 THEN 3 WHEN $2 THEN 1 ELSE 2 END)*INTERVAL '1 day' WHERE post_id=$3", c1.ID, c2.ID, p1.ID)
	for _, kind := range []string{"posts", "comments"} {
		ids := []int{p1.ID, p2.ID, p3.ID}
		if kind == "comments" {
			ids = []int{c1.ID, c2.ID, c3.ID}
		}
		vote(t, h, bob, kind, ids[0], 1)
		vote(t, h, alice, kind, ids[0], 1)
		vote(t, h, bob, kind, ids[1], -1)
		vote(t, h, bob, kind, ids[2], 1)
	}
	for _, row := range []struct {
		key, order string
		want       []int
	}{{"title", "asc", []int{a.ID, m.ID, z.ID}}, {"title", "desc", []int{z.ID, m.ID, a.ID}}, {"posts_count", "asc", []int{m.ID, a.ID, z.ID}}, {"posts_count", "desc", []int{z.ID, a.ID, m.ID}}} {
		t.Run("topics_"+row.key+"_"+row.order, func(t *testing.T) { expectIDs(t, h, alice, "/topics/?key="+row.key+"&order="+row.order, row.want) })
	}
	for _, kind := range []string{"posts", "comments"} {
		ids := []int{p1.ID, p2.ID, p3.ID}
		path := fmt.Sprintf("/topics/%d/posts", z.ID)
		if kind == "comments" {
			ids = []int{c1.ID, c2.ID, c3.ID}
			path = fmt.Sprintf("/posts/%d/comments", p1.ID)
		}
		for _, row := range []struct {
			key, order string
			want       []int
		}{{"likes_count", "desc", []int{ids[0], ids[2], ids[1]}}, {"likes_count", "asc", []int{ids[1], ids[2], ids[0]}}, {"created_at", "asc", []int{ids[1], ids[2], ids[0]}}, {"created_at", "desc", []int{ids[0], ids[2], ids[1]}}} {
			t.Run(kind+"_"+row.key+"_"+row.order, func(t *testing.T) { expectIDs(t, h, alice, path+"?key="+row.key+"&order="+row.order, row.want) })
		}
		expectIDs(t, h, alice, path+"?key=created_at&order=asc&searchTerm=Needle", []int{ids[1], ids[0]})
		expectIDs(t, h, alice, path+"?key=created_at&order=asc&searchTerm=absent", []int{})
		expectIDs(t, h, alice, path+"?key=created_at&order=desc&searchTerm=", []int{ids[0], ids[2], ids[1]})
		for _, row := range []struct {
			key, order string
			want       []int
		}{{"likes_count", "desc", []int{ids[0], ids[2]}}, {"likes_count", "asc", []int{ids[2], ids[0]}}, {"created_at", "asc", []int{ids[2], ids[0]}}, {"created_at", "desc", []int{ids[0], ids[2]}}} {
			expectIDs(t, h, bob, "/"+kind+"/likes/?key="+row.key+"&order="+row.order, row.want)
		}
		expectIDs(t, h, alice, "/"+kind+"/likes/?key=created_at&order=asc", []int{})
	}
	var profile []models.PostResponse
	h.JSON(t, bob, "GET", "/posts/user/alice", nil, 200, &profile)
	if len(profile) != 3 {
		t.Fatalf("profile duplicates or missing posts: %+v", profile)
	}
	for _, v := range profile {
		if v.Author != "alice" || v.TopicID != z.ID || v.Title != "Zulu" {
			t.Fatal("profile lost author/discussion context")
		}
	}
}
