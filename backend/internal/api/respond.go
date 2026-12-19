package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"regexp"

	"backend/internal/store"
)

type errorBody struct {
	Error struct {
		Message string `json:"message"`
	} `json:"error"`
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		slog.Error("write response", "err", err)
	}
}

func writeError(w http.ResponseWriter, status int, message string) {
	var body errorBody
	body.Error.Message = message
	writeJSON(w, status, body)
}

func badRequest(w http.ResponseWriter, message string) { writeError(w, http.StatusBadRequest, message) }

// fail maps store errors to responses: not found → 404, validation → 400, anything else → 500.
func fail(w http.ResponseWriter, r *http.Request, what string, err error) {
	var invalid *store.ValidationError
	switch {
	case errors.Is(err, store.ErrNotFound):
		writeError(w, http.StatusNotFound, what+" not found")
	case errors.As(err, &invalid):
		badRequest(w, invalid.Message)
	default:
		slog.Error("request failed", "method", r.Method, "path", r.URL.Path, "err", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong")
	}
}

const maxBodyBytes = 1 << 20

// decodeBody reads a JSON object into v. Null fields leave their pointer nil,
// so handlers can tell "not sent" from "sent".
func decodeBody(w http.ResponseWriter, r *http.Request, v any) error {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBodyBytes))
	if err != nil {
		return errors.New("Request body is too large")
	}
	if len(body) == 0 || body[0] != '{' {
		return errors.New("Request body must be a JSON object")
	}
	if err := json.Unmarshal(body, v); err != nil {
		var typeErr *json.UnmarshalTypeError
		if errors.As(err, &typeErr) && typeErr.Field != "" {
			return fmt.Errorf("%s has the wrong type", typeErr.Field)
		}
		return errors.New("Request body must be a JSON object")
	}
	return nil
}

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// pathID returns the named path parameter if it's a UUID, writing a 404 otherwise
// (an id that can't exist is just a missing record to the client).
func pathID(w http.ResponseWriter, r *http.Request, name, what string) (string, bool) {
	id := r.PathValue(name)
	if !uuidPattern.MatchString(id) {
		writeError(w, http.StatusNotFound, what+" not found")
		return "", false
	}
	return id, true
}
