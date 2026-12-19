package schedule

import (
	"testing"
	"time"

	"backend/internal/models"
)

func date(t *testing.T, s string) models.Date {
	t.Helper()
	d, err := models.ParseDate(s)
	if err != nil {
		t.Fatal(err)
	}
	return d
}

func TestIsRepetitiveDue(t *testing.T) {
	cases := []struct {
		gap      string
		every    int
		start    string
		date     string
		expected bool
	}{
		{models.GapDaily, 1, "2026-03-01", "2026-03-01", true},
		{models.GapDaily, 1, "2026-03-01", "2026-02-28", false},
		{models.GapDaily, 3, "2026-03-01", "2026-03-04", true},
		{models.GapDaily, 3, "2026-03-01", "2026-03-05", false},
		{models.GapWeekly, 1, "2026-03-01", "2026-03-08", true},
		{models.GapWeekly, 2, "2026-03-01", "2026-03-08", false},
		{models.GapWeekly, 2, "2026-03-01", "2026-03-15", true},
		{models.GapMonthly, 1, "2026-01-15", "2026-02-15", true},
		{models.GapMonthly, 1, "2026-01-15", "2026-02-16", false},
		{models.GapMonthly, 2, "2026-01-15", "2026-02-15", false},
		{models.GapMonthly, 2, "2026-01-15", "2026-03-15", true},
		// Clamped to the last day of a shorter month.
		{models.GapMonthly, 1, "2026-01-31", "2026-02-28", true},
		{models.GapMonthly, 1, "2026-01-31", "2026-04-30", true},
		{models.GapMonthly, 1, "2026-01-31", "2026-03-31", true},
		{models.GapMonthly, 1, "2026-01-31", "2026-03-30", false},
	}
	for _, c := range cases {
		cfg := models.RepetitiveConfig{TimeGap: c.gap, IntervalValue: c.every}
		if got := IsRepetitiveDue(cfg, date(t, c.start), date(t, c.date)); got != c.expected {
			t.Errorf("%s every %d from %s on %s: got %v, want %v", c.gap, c.every, c.start, c.date, got, c.expected)
		}
	}
}

func progressive(id string, order int, typ, status string, created models.Date) models.Action {
	return models.Action{
		ActionID: id, RoutineID: "r1", Name: id, Status: status, Mode: models.ModeProgressive,
		ProgressiveConfig: &models.ProgressiveConfig{SequenceOrder: order, ProgressionType: typ},
		CreatedAt:         models.Timestamp(created.Time().Add(9 * time.Hour)),
	}
}

func ids(actions []models.Action) []string {
	var out []string
	for _, a := range actions {
		out = append(out, a.ActionID)
	}
	return out
}

func TestDueActionsProgressive(t *testing.T) {
	start := date(t, "2026-03-01")
	today := date(t, "2026-03-03")
	actions := []models.Action{
		// One per day, step 1 done.
		progressive("p1", 1, models.EachActionPerDay, models.StatusCompleted, start),
		progressive("p2", 2, models.EachActionPerDay, models.StatusActive, start),
		progressive("p3", 3, models.EachActionPerDay, models.StatusActive, start),
		// One after another, step 1 done.
		progressive("s2", 2, models.OneAfterAnother, models.StatusActive, start),
		progressive("s1", 1, models.OneAfterAnother, models.StatusCompleted, start),
	}

	cases := map[string][]string{
		"2026-02-28": nil,          // before the sequence started
		"2026-03-01": nil,          // p1 already completed; s2 not shown in the past
		"2026-03-02": {"p2"},       // past: only the per-day step
		"2026-03-03": {"p3", "s2"}, // today
		"2026-03-04": {"s2"},       // per-day sequence ran out
	}
	for d, want := range cases {
		got := ids(DueActions(actions, date(t, d), today, time.UTC))
		if len(got) != len(want) || (len(want) > 0 && !equal(got, want)) {
			t.Errorf("%s: got %v, want %v", d, got, want)
		}
	}
}

func TestDueActionsSkipsPausedNextStep(t *testing.T) {
	d := date(t, "2026-03-01")
	actions := []models.Action{
		progressive("s1", 1, models.OneAfterAnother, models.StatusPaused, d),
		progressive("s2", 2, models.OneAfterAnother, models.StatusActive, d),
	}
	if got := DueActions(actions, d, d, time.UTC); len(got) != 0 {
		t.Errorf("paused next step should block the sequence, got %v", ids(got))
	}
}

func TestResequence(t *testing.T) {
	d := date(t, "2026-03-01")
	actions := []models.Action{
		progressive("a", 1, models.OneAfterAnother, models.StatusActive, d),
		progressive("b", 2, models.OneAfterAnother, models.StatusActive, d),
		progressive("c", 3, models.OneAfterAnother, models.StatusActive, d),
		// Inserted at position 2.
		progressive("new", 2, models.OneAfterAnother, models.StatusActive, d),
		// Other type, with a gap.
		progressive("x", 5, models.EachActionPerDay, models.StatusActive, d),
	}
	got := Resequence(actions, "new")
	want := map[string]int{"b": 3, "c": 4, "x": 1}
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for id, order := range want {
		if got[id] != order {
			t.Errorf("%s: got %d, want %d", id, got[id], order)
		}
	}
}

func equal(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func TestStartDateUsesTimezone(t *testing.T) {
	// Created at 20:00 UTC on Mar 1, which is already Mar 2 in Kolkata (UTC+5:30).
	created := time.Date(2026, 3, 1, 20, 0, 0, 0, time.UTC)
	a := models.Action{
		ActionID: "r", Status: models.StatusActive, Mode: models.ModeRepetitive,
		RepetitiveConfig: &models.RepetitiveConfig{TimeGap: models.GapDaily, IntervalValue: 2},
		CreatedAt:        models.Timestamp(created),
	}
	kolkata, err := time.LoadLocation("Asia/Kolkata")
	if err != nil {
		t.Fatal(err)
	}
	mar2 := date(t, "2026-03-02")
	if got := DueActions([]models.Action{a}, mar2, mar2, time.UTC); len(got) != 0 {
		t.Error("UTC: started Mar 1, every 2 days, so not due Mar 2")
	}
	if got := DueActions([]models.Action{a}, mar2, mar2, kolkata); len(got) != 1 {
		t.Error("Kolkata: started Mar 2, so due Mar 2")
	}
}

func TestStartDateOverridesCreation(t *testing.T) {
	start := date(t, "2026-03-05")
	a := models.Action{
		ActionID: "r", Status: models.StatusActive, Mode: models.ModeRepetitive,
		RepetitiveConfig: &models.RepetitiveConfig{TimeGap: models.GapWeekly, IntervalValue: 1},
		StartsOn:         &start,
		CreatedAt:        models.Timestamp(time.Date(2026, 3, 1, 9, 0, 0, 0, time.UTC)),
	}
	for day, want := range map[string]bool{"2026-03-01": false, "2026-03-05": true, "2026-03-08": false, "2026-03-12": true} {
		d := date(t, day)
		if got := len(DueActions([]models.Action{a}, d, d, time.UTC)) == 1; got != want {
			t.Errorf("%s: due = %v, want %v", day, got, want)
		}
	}
}
