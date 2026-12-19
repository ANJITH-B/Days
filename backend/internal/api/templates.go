package api

import (
	"net/http"

	"backend/internal/models"
	"backend/internal/store"
	"backend/internal/templates"
)

func (s *Server) listTemplates(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, templates.All())
}

// applyTemplate adds a copy of a template to the user's routines. The copy is
// theirs to edit; adding the same template twice makes two routines.
func (s *Server) applyTemplate(w http.ResponseWriter, r *http.Request) {
	t, ok := templates.Get(r.PathValue("templateId"))
	if !ok {
		writeError(w, http.StatusNotFound, "Template not found")
		return
	}
	actions := t.NewActions()
	today := models.TodayIn(profileOf(r).Location())
	for i := range actions {
		actions[i].StartsOn = &today
	}
	routine, err := s.store.CreateRoutineWithActions(r.Context(), userID(r),
		store.NewRoutine{Name: t.Name, Description: t.Description, Category: t.Category},
		actions)
	if err != nil {
		fail(w, r, "Template", err)
		return
	}
	writeJSON(w, http.StatusCreated, routine)
}
