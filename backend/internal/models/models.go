// Package models holds the API's data types. JSON shapes match frontend/app/lib/models.ts.
package models

import (
	"fmt"
	"time"
)

// Timestamp marshals as an ISO 8601 UTC time with second precision, e.g. "2026-03-30T00:00:00Z".
type Timestamp time.Time

func (t Timestamp) MarshalJSON() ([]byte, error) {
	return fmt.Appendf(nil, "%q", time.Time(t).UTC().Format(time.RFC3339)), nil
}

// Profile holds per-user settings. "Today" and every schedule are worked out in Timezone.
type Profile struct {
	UserID       string `json:"user_id"`
	UserName     string `json:"user_name"`
	Timezone     string `json:"timezone"`
	WeekStartsOn int    `json:"week_starts_on"`
	// Today is the current date in Timezone, so clients needn't work it out.
	Today Date `json:"today"`
}

// Location returns the profile's timezone, falling back to UTC if it's unknown.
func (p Profile) Location() *time.Location {
	if loc, err := time.LoadLocation(p.Timezone); err == nil {
		return loc
	}
	return time.UTC
}

type Routine struct {
	RoutineID   string    `json:"routine_id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	Category    string    `json:"category"`
	IsPaused    bool      `json:"is_paused"`
	CreatedAt   Timestamp `json:"created_at"`
	UpdatedAt   Timestamp `json:"updated_at"`
}

const (
	ModeRepetitive  = "repetitive"
	ModeProgressive = "progressive"

	StatusActive    = "active"
	StatusPaused    = "paused"
	StatusCompleted = "completed"

	GapDaily   = "daily"
	GapWeekly  = "weekly"
	GapMonthly = "monthly"

	OneAfterAnother  = "on_after_another"
	EachActionPerDay = "each_action_per_day"

	InstancePending     = "pending"
	InstanceCompleted   = "completed"
	InstanceSkipped     = "skipped"
	InstanceRescheduled = "rescheduled"
)

var (
	ActionStatuses   = []string{StatusActive, StatusPaused, StatusCompleted}
	TimeGaps         = []string{GapDaily, GapWeekly, GapMonthly}
	ProgressionTypes = []string{OneAfterAnother, EachActionPerDay}
	InstanceStatuses = []string{InstancePending, InstanceCompleted, InstanceSkipped, InstanceRescheduled}
)

type RepetitiveConfig struct {
	TimeGap       string `json:"time_gap"`
	IntervalValue int    `json:"interval_value"`
}

type ProgressiveConfig struct {
	SequenceOrder   int    `json:"sequence_order"`
	ProgressionType string `json:"progression_type"`
}

// Action is either repetitive or progressive; exactly one of the configs is set.
type Action struct {
	ActionID          string             `json:"action_id"`
	RoutineID         string             `json:"routine_id"`
	Name              string             `json:"name"`
	Status            string             `json:"status"`
	Mode              string             `json:"mode"`
	RepetitiveConfig  *RepetitiveConfig  `json:"repetitive_config"`
	ProgressiveConfig *ProgressiveConfig `json:"progressive_config"`
	// StartsOn is the day the schedule counts from. Rows written by older code
	// may lack it; Resolve fills it in from created_at.
	StartsOn  *Date     `json:"start_date"`
	CreatedAt Timestamp `json:"created_at"`
}

// StartDate is the calendar day the action's schedule counts from: its chosen
// start date, or else the day it was created in the user's timezone, loc.
func (a Action) StartDate(loc *time.Location) Date {
	if a.StartsOn != nil {
		return *a.StartsOn
	}
	return DateIn(time.Time(a.CreatedAt), loc)
}

// Resolve sets StartsOn when it is missing, so API responses always carry it.
func (a *Action) Resolve(loc *time.Location) {
	d := a.StartDate(loc)
	a.StartsOn = &d
}

type DailyActionInstance struct {
	InstanceID    string     `json:"instance_id"`
	ActionID      string     `json:"action_id"`
	RoutineID     string     `json:"routine_id"`
	ScheduledDate Date       `json:"scheduled_date"`
	Status        string     `json:"status"`
	RescheduledTo *Date      `json:"rescheduled_to"`
	CompletedAt   *Timestamp `json:"completed_at"`
}
