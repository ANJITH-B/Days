// Package schedule decides which actions belong on a given day.
// It mirrors frontend/app/lib/schedule.ts, which the UI uses for previews.
package schedule

import (
	"slices"
	"time"

	"backend/internal/models"
)

// IsRepetitiveDue reports whether a repetitive schedule that started on start falls on date.
func IsRepetitiveDue(cfg models.RepetitiveConfig, start, date models.Date) bool {
	diff := start.DaysUntil(date)
	if diff < 0 {
		return false
	}
	every := max(1, cfg.IntervalValue)

	switch cfg.TimeGap {
	case models.GapDaily:
		return diff%every == 0
	case models.GapWeekly:
		return diff%(7*every) == 0
	case models.GapMonthly:
		// Same day of month as the start, clamped to the month's last day.
		s, d := start.Time(), date.Time()
		monthDiff := (d.Year()-s.Year())*12 + int(d.Month()-s.Month())
		lastDay := time.Date(d.Year(), d.Month()+1, 0, 0, 0, 0, 0, time.UTC).Day()
		return monthDiff%every == 0 && d.Day() == min(s.Day(), lastDay)
	}
	return false
}

// DueActions returns the actions due on date, given every action of the user's
// unpaused routines (in creation order). today gates on_after_another steps, which
// only appear from today on: past days can't know what was "next" at the time.
// loc is the user's timezone, which decides the day each action started.
func DueActions(actions []models.Action, date, today models.Date, loc *time.Location) []models.Action {
	var due []models.Action
	progressiveByRoutine := map[string][]models.Action{}
	var routineOrder []string

	for _, a := range actions {
		switch a.Mode {
		case models.ModeRepetitive:
			if a.Status == models.StatusActive && IsRepetitiveDue(*a.RepetitiveConfig, a.StartDate(loc), date) {
				due = append(due, a)
			}
		case models.ModeProgressive:
			if _, seen := progressiveByRoutine[a.RoutineID]; !seen {
				routineOrder = append(routineOrder, a.RoutineID)
			}
			progressiveByRoutine[a.RoutineID] = append(progressiveByRoutine[a.RoutineID], a)
		}
	}

	for _, routineID := range routineOrder {
		due = append(due, dueProgressive(progressiveByRoutine[routineID], date, today, loc)...)
	}
	return due
}

// dueProgressive handles one routine's progressive sequences.
func dueProgressive(actions []models.Action, date, today models.Date, loc *time.Location) []models.Action {
	var due []models.Action

	// One step per day, in order, starting the day the sequence was created.
	if perDay := SortedSteps(actions, models.EachActionPerDay); len(perDay) > 0 {
		start := perDay[0].StartDate(loc)
		for _, a := range perDay {
			if a.StartDate(loc).Before(start) {
				start = a.StartDate(loc)
			}
		}
		if i := start.DaysUntil(date); i >= 0 && i < len(perDay) && perDay[i].Status == models.StatusActive {
			due = append(due, perDay[i])
		}
	}

	// Only the first unfinished step.
	if sequential := SortedSteps(actions, models.OneAfterAnother); len(sequential) > 0 && !date.Before(today) {
		for _, a := range sequential {
			if a.Status != models.StatusCompleted {
				if a.Status == models.StatusActive {
					due = append(due, a)
				}
				break
			}
		}
	}
	return due
}

// SortedSteps returns the progressive actions of one progression type, by sequence_order.
// The sort is stable, so ties keep their input order.
func SortedSteps(actions []models.Action, progressionType string) []models.Action {
	var steps []models.Action
	for _, a := range actions {
		if a.Mode == models.ModeProgressive && a.ProgressiveConfig.ProgressionType == progressionType {
			steps = append(steps, a)
		}
	}
	slices.SortStableFunc(steps, func(a, b models.Action) int {
		return a.ProgressiveConfig.SequenceOrder - b.ProgressiveConfig.SequenceOrder
	})
	return steps
}

// Resequence renumbers each progressive sequence in actions to 1…n and returns the
// new sequence_order of every progressive action whose number changed. When two
// steps share a position, movedID wins it, so inserting at position 2 pushes the
// old step 2 down.
func Resequence(actions []models.Action, movedID string) map[string]int {
	changed := map[string]int{}
	for _, progressionType := range models.ProgressionTypes {
		steps := SortedSteps(actions, progressionType)
		slices.SortStableFunc(steps, func(a, b models.Action) int {
			if d := a.ProgressiveConfig.SequenceOrder - b.ProgressiveConfig.SequenceOrder; d != 0 {
				return d
			}
			switch movedID {
			case a.ActionID:
				return -1
			case b.ActionID:
				return 1
			}
			return 0
		})
		for i, a := range steps {
			if a.ProgressiveConfig.SequenceOrder != i+1 {
				changed[a.ActionID] = i + 1
			}
		}
	}
	return changed
}
