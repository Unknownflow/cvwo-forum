package handlers

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/cvwo_assignment/backend/internal/auth"
	"github.com/cvwo_assignment/backend/internal/models"
	"github.com/cvwo_assignment/backend/internal/service"
	"github.com/go-chi/chi/v5"
)

// The handler depends on the Service interface
type CommentHandler struct {
	Service service.CommentService
}

func (h *CommentHandler) ReadComment(w http.ResponseWriter, r *http.Request) {
	commentID := chi.URLParam(r, "id")
	commentIDInt, err := strconv.Atoi(commentID)
	if err != nil {
		RespondError(w, http.StatusBadRequest, "Invalid request param")
		return
	}
	comment, err := h.Service.GetCommentByID(commentIDInt)

	if err != nil {
		RespondError(w, http.StatusInternalServerError, err.Error())
		return
	}
	RespondJSON(w, http.StatusOK, comment)
}

func (h *CommentHandler) CreateComment(w http.ResponseWriter, r *http.Request) {
	var newComment models.CommentRequest
	err := json.NewDecoder(r.Body).Decode(&newComment)
	defer r.Body.Close()

	if err != nil {
		RespondError(w, http.StatusBadRequest, "Invalid request body format")
		return
	}

	claims, ok := auth.GetUserFromContext(r.Context())
	if !ok {
		return
	}

	err = h.Service.CreateComment(claims.ID, newComment)
	if err != nil {
		RespondError(w, http.StatusInternalServerError, err.Error())
		return
	}

	RespondJSON(w, http.StatusCreated, newComment)
}

func (h *CommentHandler) UpdateComment(w http.ResponseWriter, r *http.Request) {
	var newComment models.CommentRequest
	err := json.NewDecoder(r.Body).Decode(&newComment)
	defer r.Body.Close()

	if err != nil {
		RespondError(w, http.StatusBadRequest, "Invalid request body format")
		return
	}

	commentID := chi.URLParam(r, "id")
	commentIDInt, err := strconv.Atoi(commentID)
	if err != nil {
		RespondError(w, http.StatusBadRequest, "Invalid comment ID in URL")
		return
	}
	current, readErr := h.Service.GetCommentByID(commentIDInt)
	if readErr != nil {
		RespondError(w, http.StatusNotFound, "Content not found")
		return
	}
	claims, ok := auth.GetUserFromContext(r.Context())
	if !ok || current.Author != claims.Username {
		RespondError(w, http.StatusForbidden, "Only the author may change this content")
		return
	}
	newComment.ID = commentIDInt
	err = h.Service.UpdateComment(newComment)

	if err != nil {
		if errors.Is(err, service.ErrNotFound) {
			RespondError(w, http.StatusNotFound, "Comment not found")
			return
		}
		RespondError(w, http.StatusInternalServerError, err.Error())
		return
	}

	RespondJSON(w, http.StatusOK, newComment)
}

func (h *CommentHandler) DeleteComment(w http.ResponseWriter, r *http.Request) {
	commentID := chi.URLParam(r, "id")
	commentIDInt, err := strconv.Atoi(commentID)
	if err != nil {
		RespondError(w, http.StatusBadRequest, "Invalid comment ID in URL")
		return
	}
	current, readErr := h.Service.GetCommentByID(commentIDInt)
	if readErr != nil {
		RespondError(w, http.StatusNotFound, "Content not found")
		return
	}
	claims, ok := auth.GetUserFromContext(r.Context())
	if !ok || current.Author != claims.Username {
		RespondError(w, http.StatusForbidden, "Only the author may change this content")
		return
	}
	err = h.Service.DeleteComment(commentIDInt)

	if err != nil {
		if errors.Is(err, service.ErrNotFound) {
			RespondError(w, http.StatusNotFound, "Comment not found")
			return
		}
		RespondError(w, http.StatusInternalServerError, err.Error())
		return
	}

	// 4. Success Response
	RespondJSON(w, http.StatusOK, map[string]string{
		"message": "Comment deleted successfully",
		"id":      commentID,
	})
}
