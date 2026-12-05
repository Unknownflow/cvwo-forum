package repository

import (
	"database/sql"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/cvwo_assignment/backend/internal/models"
	"github.com/cvwo_assignment/backend/internal/token"
	"github.com/jmoiron/sqlx"
)

type AuthRepository interface {
	ValidateUser(userReq models.UserRequest) (bool, error)
	SaveUser(user models.User) (models.UserResponse, *token.TokenPair, error)
	GetPassword(userReq models.UserRequest) string
	GetUserID(username string) int
	GetUserRole(username string) string
	SaveRefreshToken(userID int, token string, expiresAt time.Time) error
	GetRefreshToken(userID int) (*models.RefreshToken, error)
	RevokeRefreshToken(tokenString string) error
	RevokeAllUserTokens(userID int) error
	DeleteExpiredTokens() error
	RotateRefreshToken(userID int, oldToken, newToken string, expiresAt time.Time) error
}

type authRepository struct {
	db *sqlx.DB
}

func NewAuthRepository(db *sqlx.DB) AuthRepository {
	return &authRepository{db: db}
}

func (r *authRepository) ValidateUser(userReq models.UserRequest) (bool, error) {
	// Check if name is empty
	if strings.TrimSpace(userReq.Username) == "" {
		return false, errors.New("username is required")
	}

	// Check if password is empty
	if strings.TrimSpace(userReq.Password) == "" {
		return false, errors.New("password is required")
	}

	query := `SELECT username FROM users WHERE username = $1`
	var existingUsername string
	err := r.db.QueryRow(query, userReq.Username).Scan(&existingUsername)

	if err == nil {
		// User was found - username exists
		return false, errors.New("username already exists")
	}

	if err != sql.ErrNoRows {
		// Some other database error occurred
		return false, fmt.Errorf("database error: %w", err)
	}

	return true, nil
}

func (r *authRepository) SaveUser(user models.User) (models.UserResponse, *token.TokenPair, error) {
	var userResp models.UserResponse
	user.Role = os.Getenv("DB_DEFAULT_ROLE")
	query := `INSERT INTO users (username, password, role)
			  VALUES ($1, $2, $3)
			  RETURNING id, username, role`

	tx, err := r.db.Beginx()
	if err != nil {
		return models.UserResponse{}, nil, err
	}
	defer tx.Rollback()
	err = tx.QueryRowx(query, user.Username, user.Password, user.Role).StructScan(&userResp)

	if err != nil {
		tx.Rollback()
		return models.UserResponse{}, nil, fmt.Errorf("failed to insert user: %w", err)
	}

	pair, err := token.GenerateTokenPair(userResp.ID, userResp.Username, userResp.Role)
	if err != nil {
		return models.UserResponse{}, nil, err
	}
	if _, err = tx.Exec("INSERT INTO refresh_tokens(user_id,token,expires_at) VALUES($1,$2,$3)", userResp.ID, pair.RefreshToken, time.Now().UTC().Add(7*24*time.Hour)); err != nil {
		return models.UserResponse{}, nil, err
	}

	if err := tx.Commit(); err != nil {
		return models.UserResponse{}, nil, fmt.Errorf("failed to commit transaction: %w", err)
	}

	return userResp, pair, nil
}

func (r *authRepository) GetPassword(userReq models.UserRequest) string {
	var origPassword string
	query := `SELECT password FROM users WHERE username = $1`
	r.db.QueryRow(query, userReq.Username).Scan(&origPassword)
	return origPassword
}

func (r *authRepository) GetUserID(username string) int {
	var userID int
	query := `SELECT id FROM users WHERE username = $1`
	r.db.QueryRow(query, username).Scan(&userID)
	return userID
}

func (r *authRepository) SaveRefreshToken(userID int, token string, expiresAt time.Time) error {
	query := `
        INSERT INTO refresh_tokens (user_id, token, expires_at)
        VALUES ($1, $2, $3)
    `
	_, err := r.db.Exec(query, userID, token, expiresAt)
	return err
}

func (r *authRepository) GetRefreshToken(userID int) (*models.RefreshToken, error) {
	query := `
        SELECT *
        FROM refresh_tokens
        WHERE user_id = $1 AND is_revoked = FALSE AND expires_at > NOW()
    `
	var token models.RefreshToken
	err := r.db.QueryRowx(query, userID).StructScan(&token)

	if err != nil {
		return nil, err
	}

	return &token, nil
}

func (r *authRepository) RevokeRefreshToken(tokenString string) error {
	query := `UPDATE refresh_tokens SET is_revoked = TRUE WHERE token = $1`
	_, err := r.db.Exec(query, tokenString)
	return err
}

func (r *authRepository) RevokeAllUserTokens(userID int) error {
	query := `UPDATE refresh_tokens SET is_revoked = TRUE WHERE user_id = $1`
	_, err := r.db.Exec(query, userID)
	return err
}

func (r *authRepository) DeleteExpiredTokens() error {
	query := `DELETE FROM refresh_tokens WHERE expires_at <= NOW() OR is_revoked = true`
	_, err := r.db.Exec(query)
	return err
}

func (r *authRepository) GetUserRole(username string) string {
	var role string
	_ = r.db.Get(&role, "SELECT role FROM users WHERE username = $1", username)
	return role
}

// The conditional row update serializes competing uses of the same credential.
// Its revocation and replacement commit together so a failed replacement is retryable.
func (r *authRepository) RotateRefreshToken(userID int, oldToken, newToken string, expiresAt time.Time) error {
	tx, err := r.db.Beginx()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	result, err := tx.Exec("UPDATE refresh_tokens SET is_revoked = TRUE WHERE token = $1 AND user_id = $2 AND is_revoked = FALSE AND expires_at > NOW()", oldToken, userID)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if n != 1 {
		return errors.New("refresh credential is invalid or consumed")
	}
	if _, err = tx.Exec("INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1,$2,$3)", userID, newToken, expiresAt); err != nil {
		return err
	}
	return tx.Commit()
}
