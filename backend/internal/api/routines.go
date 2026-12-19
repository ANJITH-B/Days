package api

import (
	"net/http"
	"strings"

	"backend/internal/store"
)

type routineBody struct {
	Name        *string `json:"name"`
	Description *string `json:"description"`
	Category    *string `json:"category"`
	IsPaused    *bool   `json:"is_paused"`
}

// nonBlank is a string with something other than whitespace in it.
func nonBlank(s *string) bool { return s != nil && strings.TrimSpace(*s) != "" }

func (s *Server) listRoutines(w http.ResponseWriter, r *http.Request) {
	routines, err := s.store.ListRoutines(r.Context(), userID(r), r.URL.Query().Get("category"))
	if err != nil {
		fail(w, r, "Routine", err)
		return
	}
	writeJSON(w, http.StatusOK, routines)
}

func (s *Server) createRoutine(w http.ResponseWriter, r *http.Request) {
	var body routineBody
	if err := decodeBody(w, r, &body); err != nil || !nonBlank(body.Name) {
		badRequest(w, "name is required")
		return
	}

	if msg := tooLong(map[string]*string{"name": body.Name, "description": body.Description, "category": body.Category}); msg != "" {
		badRequest(w, msg)
		return
	}

	in := store.NewRoutine{Name: strings.TrimSpace(*body.Name), Category: "General"}
	if nonBlank(body.Description) {
		in.Description = *body.Description
	}
	if nonBlank(body.Category) {
		in.Category = *body.Category
	}
	if body.IsPaused != nil {
		in.IsPaused = *body.IsPaused
	}

	routine, err := s.store.CreateRoutine(r.Context(), userID(r), in)
	if err != nil {
		fail(w, r, "Routine", err)
		return
	}
	writeJSON(w, http.StatusCreated, routine)
}

func (s *Server) getRoutine(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "routineId", "Routine")
	if !ok {
		return
	}
	routine, err := s.store.GetRoutine(r.Context(), userID(r), id)
	if err != nil {
		fail(w, r, "Routine", err)
		return
	}
	writeJSON(w, http.StatusOK, routine)
}

func (s *Server) updateRoutine(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "routineId", "Routine")
	if !ok {
		return
	}
	var body routineBody
	if err := decodeBody(w, r, &body); err != nil {
		badRequest(w, err.Error())
		return
	}
	if body.Name != nil && !nonBlank(body.Name) {
		badRequest(w, "name cannot be empty")
		return
	}
	if msg := tooLong(map[string]*string{"name": body.Name, "description": body.Description, "category": body.Category}); msg != "" {
		badRequest(w, msg)
		return
	}

	patch := store.RoutinePatch{Description: body.Description, IsPaused: body.IsPaused}
	if body.Name != nil {
		name := strings.TrimSpace(*body.Name)
		patch.Name = &name
	}
	if nonBlank(body.Category) {
		patch.Category = body.Category
	}

	routine, err := s.store.UpdateRoutine(r.Context(), userID(r), id, patch)
	if err != nil {
		fail(w, r, "Routine", err)
		return
	}
	writeJSON(w, http.StatusOK, routine)
}

func (s *Server) deleteRoutine(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "routineId", "Routine")
	if !ok {
		return
	}
	if err := s.store.DeleteRoutine(r.Context(), userID(r), id); err != nil {
		fail(w, r, "Routine", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
