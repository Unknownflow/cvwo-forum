package service

import (
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/cvwo_assignment/backend/internal/models"
	"github.com/cvwo_assignment/backend/internal/repository"
	"github.com/cvwo_assignment/backend/internal/token"
	"golang.org/x/crypto/bcrypt"
)

type AuthService interface {
	CreateUser(userReq models.UserRequest) (models.UserResponse, *token.TokenPair, error)
	VerifyUser(userReq models.UserRequest) (bool, models.UserResponse)
	GenerateRefreshExpiry(username string, refreshToken string) error
	RefreshSession(oldRefreshToken string) (*token.TokenPair, error)
	EndPreviousUserSessions(username string) error
	EndSession(refreshToken string) error
}

type authService struct {
	repo repository.AuthRepository
}

const MIN_LENGTH = 8
const MAX_LENGTH = 64

func NewAuthService(repo repository.AuthRepository) AuthService {
	return &authService{repo: repo}
}

func (s *authService) CreateUser(userReq models.UserRequest) (models.UserResponse, *token.TokenPair, error) {
	// Validate user input
	_, err := s.repo.ValidateUser(userReq)
	if err != nil {
		return models.UserResponse{}, nil, err
	}

	// check that the length of the password is more than min length
	if utf8.RuneCountInString(userReq.Password) < MIN_LENGTH {
		return models.UserResponse{}, nil, fmt.Errorf("password length is less than %d", MIN_LENGTH)
	}

	// check that the length of the password is less than max length
	if utf8.RuneCountInString(userReq.Password) > MAX_LENGTH {
		return models.UserResponse{}, nil, fmt.Errorf("password length is more than %d", MAX_LENGTH)
	}

	// check that the password is alphanumeric
	if !isAlphanumeric(userReq.Password) {
		return models.UserResponse{}, nil, fmt.Errorf("password should have upper and lower case letters and numbers")
	}

	hashedPassword, err := hashPassword(userReq.Password)
	if err != nil {
		return models.UserResponse{}, nil, err
	}
	newUser := models.User{
		Username: strings.TrimSpace(userReq.Username),
		Password: hashedPassword,
	}

	resp, pair, err := s.repo.SaveUser(newUser)

	if err != nil {
		return models.UserResponse{}, nil, err
	}

	return resp, pair, nil
}

func (s *authService) VerifyUser(userReq models.UserRequest) (bool, models.UserResponse) {
	var userResp models.UserResponse
	origPassword := s.repo.GetPassword(userReq)
	success := verifyPassword(userReq.Password, origPassword)
	userID := s.repo.GetUserID(userReq.Username)
	userResp = models.UserResponse{
		ID:       userID,
		Role:     s.repo.GetUserRole(userReq.Username),
		Username: userReq.Username,
	}
	return success, userResp
}

func (s *authService) GenerateRefreshExpiry(username string, refreshToken string) error {
	// revoke previous refresh tokens
	userID := s.repo.GetUserID(username)
	err := s.repo.RevokeAllUserTokens(userID)
	if err != nil {
		return err
	}

	err = s.repo.DeleteExpiredTokens()
	if err != nil {
		return err
	}

	// refresh token expire in 7 days
	expiresAt := time.Now().UTC().Add(7 * 24 * time.Hour)
	err = s.repo.SaveRefreshToken(userID, refreshToken, expiresAt)
	return err
}

func (s *authService) RefreshSession(oldRefreshToken string) (*token.TokenPair, error) {
	// Check that the refresh token is of valid format
	claims, err := token.ValidateRefreshToken(oldRefreshToken)
	if err != nil {
		return nil, errors.New("invalid refresh token format")
	}

	userID := s.repo.GetUserID(claims.Username)
	if userID == 0 || userID != claims.ID {
		return nil, errors.New("refresh identity mismatch")
	}
	newTokenPair, err := token.GenerateTokenPair(userID, claims.Username, s.repo.GetUserRole(claims.Username))
	if err != nil {
		return nil, err
	}
	if err := s.repo.RotateRefreshToken(userID, oldRefreshToken, newTokenPair.RefreshToken, time.Now().UTC().Add(7*24*time.Hour)); err != nil {
		return nil, err
	}

	return newTokenPair, nil
}

func (s *authService) EndPreviousUserSessions(username string) error {
	userID := s.repo.GetUserID(username)
	err := s.repo.RevokeAllUserTokens(userID)
	return err
}

func (s *authService) EndSession(refreshToken string) error {
	err := s.repo.RevokeRefreshToken(refreshToken)
	return err
}

func hashPassword(password string) (string, error) {
	bytes, err := bcrypt.GenerateFromPassword([]byte(password), 14)
	return string(bytes), err
}

func verifyPassword(password, hash string) bool {
	err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(password))
	return err == nil
}

func isAlphanumeric(text string) bool {
	// checks if the text contains upper case, lower case letters and numbers
	hasDigit := false
	hasUpper := false
	hasLower := false

	for _, r := range text {
		if unicode.IsDigit(r) {
			hasDigit = true
		}

		if unicode.IsUpper(r) {
			hasUpper = true
		}

		if unicode.IsLower(r) {
			hasLower = true
		}
	}

	return hasDigit && hasUpper && hasLower
}
