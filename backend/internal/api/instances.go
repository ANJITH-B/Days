package api

import (
	"net/http"
	"strings"

	"backend/internal/models"
)

func (s *Server) listInstances(w http.ResponseWriter, r *http.Request) {
	loc := profileOf(r).Location()
	date := models.TodayIn(loc)
	if raw := r.URL.Query().Get("date"); raw != "" {
		d, err := models.ParseDate(raw)
		if err != nil {
			badRequest(w, err.Error())
			return
		}
		date = d
	}
	instances, err := s.store.InstancesForDate(r.Context(), userID(r), date, loc)
	if err != nil {
		fail(w, r, "Instance", err)
		return
	}
	writeJSON(w, http.StatusOK, instances)
}

type instanceBody struct {
	Status        *string `json:"status"`
	RescheduledTo *string `json:"rescheduled_to"`
}

type instanceUpdate struct {
	Instance            models.DailyActionInstance  `json:"instance"`
	RescheduledInstance *models.DailyActionInstance `json:"rescheduled_instance"`
}

func (s *Server) updateInstance(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "instanceId", "Instance")
	if !ok {
		return
	}
	var body instanceBody
	if err := decodeBody(w, r, &body); err != nil || body.Status == nil || !oneOf(models.InstanceStatuses, *body.Status) {
		badRequest(w, "status must be one of "+strings.Join(models.InstanceStatuses, ", "))
		return
	}

	var to *models.Date
	if *body.Status == models.InstanceRescheduled {
		if body.RescheduledTo == nil {
			badRequest(w, "rescheduled_to must be a YYYY-MM-DD date after scheduled_date")
			return
		}
		d, err := models.ParseDate(*body.RescheduledTo)
		if err != nil {
			badRequest(w, "rescheduled_to must be a YYYY-MM-DD date after scheduled_date")
			return
		}
		to = &d
	}

	instance, moved, err := s.store.UpdateInstance(r.Context(), userID(r), id, *body.Status, to)
	if err != nil {
		fail(w, r, "Instance", err)
		return
	}
	writeJSON(w, http.StatusOK, instanceUpdate{Instance: instance, RescheduledInstance: moved})
}
