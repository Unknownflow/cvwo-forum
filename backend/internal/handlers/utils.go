package handlers

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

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
