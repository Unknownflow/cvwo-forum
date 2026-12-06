package handlers

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/cvwo_assignment/backend/internal/auth"
	"github.com/cvwo_assignment/backend/internal/database"
)

// respondJSON sends a JSON response with the given status code
func RespondJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}

// respondError sends an error response
func RespondError(w http.ResponseWriter, status int, message string) {
	http.Error(w, message, status)
}

func GetDBConnection(w http.ResponseWriter) (*database.Database, bool) {
	db, err := database.GetDB()
	if err != nil {
		RespondError(w, http.StatusInternalServerError, "Server down")
		return nil, false
	}
	return db, true
}

// Decode exactly one JSON value before a handler performs any writes.
func decodeJSON(r *http.Request, target any) error {
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(target); err != nil {
		return err
	}
	var trailing any
	if err := decoder.Decode(&trailing); !errors.Is(err, io.EOF) {
		return errors.New("request must contain exactly one JSON value")
	}
	return nil
}

// authorizeAuthorChange applies the same lookup and ownership response policy to
// every contribution. Resource-specific reads stay in their handlers.
func authorizeAuthorChange(w http.ResponseWriter, r *http.Request, author string, readErr error) bool {
	if readErr != nil {
		RespondError(w, http.StatusNotFound, "Content not found")
		return false
	}
	claims, ok := auth.GetUserFromContext(r.Context())
	if !ok || author != claims.Username {
		RespondError(w, http.StatusForbidden, "Only the author may change this content")
		return false
	}
	return true
}
