package repository

import (
	"database/sql"
	"errors"
	"fmt"

	"github.com/cvwo_assignment/backend/internal/models"
	"github.com/jmoiron/sqlx"
)

type LikesRepository interface {
	ReadPostsLikedByUser(userID int, key string, order string) ([]models.PostResponse, error)
	ReadCommentsLikedByUser(userID int, key string, order string) ([]models.CommentResponse, error)
	ReadByPostID(postLikes models.PostLikes) (models.PostLikesResponse, error)
	ReadByCommentID(commentLikes models.CommentLikes) (models.CommentLikesResponse, error)
	CreatePostLike(postLikes models.PostLikes) error
	CreateCommentLike(commentLikes models.CommentLikes) error
	DeletePostLike(postLikes models.PostLikes) (int64, error)
	DeleteCommentLike(commentLikes models.CommentLikes) (int64, error)
}

type likesRepository struct {
	db *sqlx.DB
}

func NewLikesRepository(db *sqlx.DB) LikesRepository {
	return &likesRepository{db: db}
}

func (r *likesRepository) ReadPostsLikedByUser(userID int, key string, order string) ([]models.PostResponse, error) {
	// liked posts will exclude user created posts
	var resp []models.PostResponse
	query := fmt.Sprintf(`SELECT topics.title, posts.id, posts.header, posts.body, posts.created_at,
			  posts.topic_id, posts.likes_count, posts.comments_count, users.username AS "author" FROM posts
			  INNER JOIN topics ON posts.topic_id = topics.id
			  LEFT JOIN likes ON posts.id = likes.post_id
			  LEFT JOIN users ON posts.user_id = users.id
			  WHERE likes.user_id = $1 AND likes.like_type = 1 AND posts.user_id <> $2
			  ORDER BY %s %s`, key, order)
	err := r.db.Select(&resp, query, userID, userID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, sql.ErrNoRows
		}
		return nil, fmt.Errorf("failed to execute query: %w", err)
	}
	return resp, nil
}

func (r *likesRepository) ReadCommentsLikedByUser(userID int, key string, order string) ([]models.CommentResponse, error) {
	// liked comments will exclude user craeted comments
	var resp []models.CommentResponse
	query := fmt.Sprintf(`SELECT topics.id AS "topic_id", posts.header, comments.id, comments.body, comments.created_at,
			  comments.post_id, comments.likes_count, users.username AS "author" FROM comments
			  INNER JOIN posts ON comments.post_id = posts.id
			  INNER JOIN topics ON posts.topic_id = topics.id
			  LEFT JOIN likes ON comments.id = likes.comment_id
			  LEFT JOIN users ON comments.user_id = users.id
			  WHERE likes.user_id = $1 AND likes.like_type = 1 AND comments.user_id <> $2
			  ORDER BY %s %s`, key, order)
	err := r.db.Select(&resp, query, userID, userID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, sql.ErrNoRows
		}
		return nil, fmt.Errorf("failed to execute query: %w", err)
	}
	return resp, nil
}

func (r *likesRepository) ReadByPostID(postLikes models.PostLikes) (models.PostLikesResponse, error) {
	var resp models.PostLikesResponse
	query := `SELECT id, post_id, user_id, like_type, liked_at FROM likes
			  WHERE user_id = $1 AND post_id = $2`
	err := r.db.Get(&resp, query, postLikes.UserID, postLikes.PostID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return models.PostLikesResponse{}, nil
		}
		return models.PostLikesResponse{}, fmt.Errorf("failed to execute query: %w", err)
	}
	return resp, nil
}

func (r *likesRepository) ReadByCommentID(commentLikes models.CommentLikes) (models.CommentLikesResponse, error) {
	var resp models.CommentLikesResponse
	query := `SELECT id, comment_id, user_id, like_type, liked_at FROM likes
			  WHERE user_id = $1 AND comment_id = $2`
	err := r.db.QueryRowx(query, commentLikes.UserID, commentLikes.CommentID).StructScan(&resp)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return models.CommentLikesResponse{}, nil
		}
		return models.CommentLikesResponse{}, fmt.Errorf("failed to execute query: %w", err)
	}
	return resp, nil
}

func (r *likesRepository) CreatePostLike(v models.PostLikes) error {
	_, err := r.changeVote("posts", "post_id", v.PostID, v.UserID, v.LikeType, false)
	return err
}
func (r *likesRepository) CreateCommentLike(v models.CommentLikes) error {
	_, err := r.changeVote("comments", "comment_id", v.CommentID, v.UserID, v.LikeType, false)
	return err
}
func (r *likesRepository) DeletePostLike(v models.PostLikes) (int64, error) {
	return r.changeVote("posts", "post_id", v.PostID, v.UserID, v.LikeType, true)
}
func (r *likesRepository) DeleteCommentLike(v models.CommentLikes) (int64, error) {
	return r.changeVote("comments", "comment_id", v.CommentID, v.UserID, v.LikeType, true)
}

// Lock the target before examining votes: all changes to its vote set and total
// serialize and commit together, including requests for a previously neutral vote.
func (r *likesRepository) changeVote(table, targetColumn string, targetID, userID, value int, remove bool) (int64, error) {
	if value != 1 && value != -1 {
		return 0, errors.New("vote must be 1 or -1")
	}
	tx, err := r.db.Beginx()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	var lockedID int
	if err = tx.Get(&lockedID, fmt.Sprintf("SELECT id FROM %s WHERE id=$1 FOR UPDATE", table), targetID); err != nil {
		return 0, err
	}
	var old int
	err = tx.Get(&old, fmt.Sprintf("SELECT like_type FROM likes WHERE user_id=$1 AND %s=$2", targetColumn), userID, targetID)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}
	exists := err == nil
	if remove && !exists {
		return 0, nil
	}
	next := value
	if remove {
		next = 0
	}
	if exists {
		if _, err = tx.Exec(fmt.Sprintf("DELETE FROM likes WHERE user_id=$1 AND %s=$2", targetColumn), userID, targetID); err != nil {
			return 0, err
		}
	}
	if next != 0 {
		if _, err = tx.Exec(fmt.Sprintf("INSERT INTO likes(user_id,%s,like_type) VALUES($1,$2,$3)", targetColumn), userID, targetID, next); err != nil {
			return 0, err
		}
	}
	if _, err = tx.Exec(fmt.Sprintf("UPDATE %s SET likes_count=likes_count+$1 WHERE id=$2", table), next-old, targetID); err != nil {
		return 0, err
	}
	if err = tx.Commit(); err != nil {
		return 0, err
	}
	return 1, nil
}
