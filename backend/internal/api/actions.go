package api

import (
	"fmt"
	"math"
	"net/http"
	"slices"
	"strings"

	"backend/internal/models"
	"backend/internal/store"
)

type actionBody struct {
	Name   *string `json:"name"`
	Status *string `json:"status"`
	Mode   *string `json:"mode"`
	// StartDate ("YYYY-MM-DD") is the day the schedule counts from: for a
	// repeating action, the first day it shows up. New actions start today.
	StartDate        *string `json:"start_date"`
	RepetitiveConfig *struct {
		TimeGap       *string  `json:"time_gap"`
		IntervalValue *float64 `json:"interval_value"`
	} `json:"repetitive_config"`
	ProgressiveConfig *struct {
		SequenceOrder   *float64 `json:"sequence_order"`
		ProgressionType *string  `json:"progression_type"`
	} `json:"progressive_config"`

	today models.Date // in the user's timezone; set by the handler
}

func invalid(format string, args ...any) error {
	return &store.ValidationError{Message: fmt.Sprintf(format, args...)}
}

func oneOf(options []string, v string) bool { return slices.Contains(options, v) }

// positiveInt reads a JSON number that must be a whole number ≥ 1.
func positiveInt(v float64) (int, bool) {
	if v < 1 || v != math.Trunc(v) || v > math.MaxInt32 {
		return 0, false
	}
	return int(v), true
}

// build turns the request into the action to save. Fields that weren't sent
// keep their current values (or defaults, when creating). A new progressive
// step goes to the end of its routine's sequence unless a position is given.
func (b actionBody) build(current *models.Action, siblings []models.Action) (models.Action, error) {
	var a models.Action
	if current != nil {
		a = *current
	} else {
		a.Status = models.StatusActive
	}

	if b.Name != nil {
		if !nonBlank(b.Name) {
			if current == nil {
				return a, invalid("name is required")
			}
			return a, invalid("name cannot be empty")
		}
		if msg := tooLong(map[string]*string{"name": b.Name}); msg != "" {
			return a, invalid("%s", msg)
		}
		a.Name = strings.TrimSpace(*b.Name)
	} else if current == nil {
		return a, invalid("name is required")
	}

	if b.Status != nil {
		a.Status = *b.Status
	}
	if !oneOf(models.ActionStatuses, a.Status) {
		return a, invalid("status must be one of %s", strings.Join(models.ActionStatuses, ", "))
	}

	if b.Mode != nil {
		a.Mode = *b.Mode
	}

	if b.StartDate != nil {
		d, err := models.ParseDate(*b.StartDate)
		if err != nil {
			return a, invalid("start_date must be a YYYY-MM-DD date")
		}
		a.StartsOn = &d
	} else if current == nil {
		a.StartsOn = &b.today
	}

	switch a.Mode {
	case models.ModeRepetitive:
		cfg := models.RepetitiveConfig{TimeGap: models.GapDaily, IntervalValue: 1}
		if current != nil && current.RepetitiveConfig != nil {
			cfg = *current.RepetitiveConfig
		}
		if in := b.RepetitiveConfig; in != nil {
			if in.TimeGap != nil {
				cfg.TimeGap = *in.TimeGap
			}
			if in.IntervalValue != nil {
				n, ok := positiveInt(*in.IntervalValue)
				if !ok {
					return a, invalid("repetitive_config.interval_value must be a positive integer")
				}
				cfg.IntervalValue = n
			}
		}
		if !oneOf(models.TimeGaps, cfg.TimeGap) {
			return a, invalid("repetitive_config.time_gap must be one of %s", strings.Join(models.TimeGaps, ", "))
		}
		a.RepetitiveConfig, a.ProgressiveConfig = &cfg, nil

	case models.ModeProgressive:
		cfg := models.ProgressiveConfig{SequenceOrder: lastSequenceOrder(siblings) + 1, ProgressionType: models.OneAfterAnother}
		if current != nil && current.ProgressiveConfig != nil {
			cfg = *current.ProgressiveConfig
		}
		if in := b.ProgressiveConfig; in != nil {
			if in.SequenceOrder != nil {
				n, ok := positiveInt(*in.SequenceOrder)
				if !ok {
					return a, invalid("progressive_config.sequence_order must be a positive integer")
				}
				cfg.SequenceOrder = n
			}
			if in.ProgressionType != nil {
				cfg.ProgressionType = *in.ProgressionType
			}
		}
		if !oneOf(models.ProgressionTypes, cfg.ProgressionType) {
			return a, invalid("progressive_config.progression_type must be one of %s", strings.Join(models.ProgressionTypes, ", "))
		}
		a.RepetitiveConfig, a.ProgressiveConfig = nil, &cfg

	default:
		return a, invalid(`mode must be "repetitive" or "progressive"`)
	}
	return a, nil
}

func lastSequenceOrder(actions []models.Action) int {
	last := 0
	for _, a := range actions {
		if a.ProgressiveConfig != nil {
			last = max(last, a.ProgressiveConfig.SequenceOrder)
		}
	}
	return last
}

func (s *Server) listActions(w http.ResponseWriter, r *http.Request) {
	routineID, ok := pathID(w, r, "routineId", "Routine")
	if !ok {
		return
	}
	actions, err := s.store.ListActions(r.Context(), userID(r), routineID)
	if err != nil {
		fail(w, r, "Routine", err)
		return
	}
	writeJSON(w, http.StatusOK, resolved(r, actions...))
}

func (s *Server) listAllActions(w http.ResponseWriter, r *http.Request) {
	actions, err := s.store.ListAllActions(r.Context(), userID(r))
	if err != nil {
		fail(w, r, "Action", err)
		return
	}
	writeJSON(w, http.StatusOK, resolved(r, actions...))
}

func (s *Server) createAction(w http.ResponseWriter, r *http.Request) {
	routineID, ok := pathID(w, r, "routineId", "Routine")
	if !ok {
		return
	}
	var body actionBody
	if err := decodeBody(w, r, &body); err != nil {
		badRequest(w, err.Error())
		return
	}
	body.today = models.TodayIn(profileOf(r).Location())
	action, err := s.store.CreateAction(r.Context(), userID(r), routineID, body.build)
	if err != nil {
		fail(w, r, "Routine", err)
		return
	}
	writeJSON(w, http.StatusCreated, resolved(r, action)[0])
}

func (s *Server) getAction(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "actionId", "Action")
	if !ok {
		return
	}
	action, err := s.store.GetAction(r.Context(), userID(r), id)
	if err != nil {
		fail(w, r, "Action", err)
		return
	}
	writeJSON(w, http.StatusOK, resolved(r, action)[0])
}

func (s *Server) updateAction(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "actionId", "Action")
	if !ok {
		return
	}
	var body actionBody
	if err := decodeBody(w, r, &body); err != nil {
		badRequest(w, err.Error())
		return
	}
	loc := profileOf(r).Location()
	body.today = models.TodayIn(loc)
	action, err := s.store.UpdateAction(r.Context(), userID(r), id, loc, body.build)
	if err != nil {
		fail(w, r, "Action", err)
		return
	}
	writeJSON(w, http.StatusOK, resolved(r, action)[0])
}

func (s *Server) deleteAction(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "actionId", "Action")
	if !ok {
		return
	}
	if err := s.store.DeleteAction(r.Context(), userID(r), id); err != nil {
		fail(w, r, "Action", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// resolved fills in any missing start_date (older rows) in the user's timezone.
func resolved(r *http.Request, actions ...models.Action) []models.Action {
	loc := profileOf(r).Location()
	for i := range actions {
		actions[i].Resolve(loc)
	}
	if actions == nil {
		return []models.Action{}
	}
	return actions
}
