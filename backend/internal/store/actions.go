package store

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"backend/internal/models"
	"backend/internal/schedule"
)

// actionColumns lists an action's columns, qualified with table alias t if given.
// Enum values are stored in upper case and returned in the API's lower case.
func actionColumns(t string) string {
	if t != "" {
		t += "."
	}
	return fmt.Sprintf(`%[1]saction_id, %[1]sroutine_id, %[1]sname, lower(%[1]sstatus), lower(%[1]smode),
		lower(%[1]stime_gap), %[1]sinterval_value, %[1]ssequence_order, %[1]sprogression_type, %[1]sstart_date, %[1]screated_at`, t)
}

func scanAction(row pgx.Row) (models.Action, error) {
	var a models.Action
	var timeGap, progressionType *string
	var intervalValue, sequenceOrder *int
	var created time.Time
	var start *time.Time
	err := row.Scan(&a.ActionID, &a.RoutineID, &a.Name, &a.Status, &a.Mode,
		&timeGap, &intervalValue, &sequenceOrder, &progressionType, &start, &created)
	if err != nil {
		return a, err
	}
	a.CreatedAt = models.Timestamp(created)
	if start != nil {
		d := models.DateOf(*start)
		a.StartsOn = &d
	}
	if a.Mode == models.ModeRepetitive {
		a.RepetitiveConfig = &models.RepetitiveConfig{TimeGap: *timeGap, IntervalValue: *intervalValue}
	} else {
		a.ProgressiveConfig = &models.ProgressiveConfig{SequenceOrder: *sequenceOrder, ProgressionType: progressionFromDB[*progressionType]}
	}
	return a, nil
}

// startColumn is the start_date value to store for a.
func startColumn(a models.Action) *time.Time {
	if a.StartsOn == nil {
		return nil
	}
	t := a.StartsOn.Time()
	return &t
}

// modeColumns splits an action's config into its table columns.
func modeColumns(a models.Action) (timeGap *string, intervalValue *int, sequenceOrder *int, progressionType *string) {
	if c := a.RepetitiveConfig; c != nil {
		return &c.TimeGap, &c.IntervalValue, nil, nil
	}
	c := a.ProgressiveConfig
	stored := progressionToDB[c.ProgressionType]
	return nil, nil, &c.SequenceOrder, &stored
}

// Progression types are stored under different names than the API uses
// ("on_after_another" is ONE_AFTER_ANOTHER), so they're mapped, not just re-cased.
var (
	progressionToDB = map[string]string{
		models.OneAfterAnother:  "ONE_AFTER_ANOTHER",
		models.EachActionPerDay: "EACH_ACTION_PER_DAY",
	}
	progressionFromDB = map[string]string{
		"ONE_AFTER_ANOTHER":   models.OneAfterAnother,
		"EACH_ACTION_PER_DAY": models.EachActionPerDay,
	}
)

// ListActions returns a routine's actions. The ownership check and the list go
// to the database as one batch, so it costs a single round trip.
func (s *Store) ListActions(ctx context.Context, userID, routineID string) ([]models.Action, error) {
	batch := &pgx.Batch{}
	var found bool
	batch.Queue(`select exists (select 1 from routines where routine_id = $1 and user_id = $2)`, routineID, userID).
		QueryRow(func(row pgx.Row) error { return row.Scan(&found) })
	var actions []models.Action
	batch.Queue(`select `+actionColumns("")+` from actions where routine_id = $1 and user_id = $2 order by created_at, action_id`,
		routineID, userID).Query(func(rows pgx.Rows) (err error) {
		actions, err = collect(rows, scanAction)
		return err
	})
	if err := s.pool.SendBatch(ctx, batch).Close(); err != nil {
		return nil, err
	}
	if !found {
		return nil, ErrNotFound
	}
	return actions, nil
}

// ListAllActions returns every action the user has, across all routines, oldest first.
func (s *Store) ListAllActions(ctx context.Context, userID string) ([]models.Action, error) {
	rows, err := s.pool.Query(ctx,
		`select `+actionColumns("")+` from actions where user_id = $1 order by created_at, action_id`, userID)
	if err != nil {
		return nil, err
	}
	return collect(rows, scanAction)
}

func (s *Store) GetAction(ctx context.Context, userID, actionID string) (models.Action, error) {
	a, err := scanAction(s.pool.QueryRow(ctx,
		`select `+actionColumns("")+` from actions where action_id = $1 and user_id = $2`, actionID, userID))
	return a, notFoundIfNoRows(err)
}

// BuildAction turns a request into the action to save. current is nil when
// creating; siblings are the routine's other actions.
type BuildAction func(current *models.Action, siblings []models.Action) (models.Action, error)

// CreateAction adds an action to a routine and renumbers its progressive sequences.
func (s *Store) CreateAction(ctx context.Context, userID, routineID string, build BuildAction) (models.Action, error) {
	var saved models.Action
	err := s.tx(ctx, func(tx pgx.Tx) error {
		siblings, err := lockRoutineActions(ctx, tx, userID, routineID)
		if err != nil {
			return err
		}
		a, err := build(nil, siblings)
		if err != nil {
			return err
		}
		timeGap, intervalValue, sequenceOrder, progressionType := modeColumns(a)
		saved, err = scanAction(tx.QueryRow(ctx, `
			insert into actions (routine_id, user_id, name, status, mode,
				time_gap, interval_value, sequence_order, progression_type, start_date)
			values ($1, $2, $3, upper($4::text), upper($5::text), upper($6::text), $7, $8, $9, $10)
			returning `+actionColumns(""),
			routineID, userID, a.Name, a.Status, a.Mode, timeGap, intervalValue, sequenceOrder, progressionType,
			startColumn(a)))
		if err != nil {
			return err
		}
		saved, err = resequence(ctx, tx, append(siblings, saved), saved)
		return err
	})
	return saved, err
}

// UpdateAction rewrites an action and renumbers its routine's progressive
// sequences. If a repeating schedule changed, open checklist entries from today
// (in the user's timezone, loc) that it no longer lands on are removed.
func (s *Store) UpdateAction(ctx context.Context, userID, actionID string, loc *time.Location, build BuildAction) (models.Action, error) {
	var saved models.Action
	err := s.tx(ctx, func(tx pgx.Tx) error {
		routineID, err := actionRoutine(ctx, tx, userID, actionID)
		if err != nil {
			return err
		}
		all, err := lockRoutineActions(ctx, tx, userID, routineID)
		if err != nil {
			return err
		}
		var current models.Action
		siblings := make([]models.Action, 0, len(all))
		for _, a := range all {
			if a.ActionID == actionID {
				current = a
			} else {
				siblings = append(siblings, a)
			}
		}

		a, err := build(&current, siblings)
		if err != nil {
			return err
		}
		timeGap, intervalValue, sequenceOrder, progressionType := modeColumns(a)
		saved, err = scanAction(tx.QueryRow(ctx, `
			update actions set name = $2, status = upper($3::text), mode = upper($4::text),
				time_gap = upper($5::text), interval_value = $6, sequence_order = $7, progression_type = $8,
				start_date = $9
			where action_id = $1
			returning `+actionColumns(""),
			actionID, a.Name, a.Status, a.Mode, timeGap, intervalValue, sequenceOrder, progressionType, startColumn(a)))
		if err != nil {
			return err
		}
		if saved.RepetitiveConfig != nil {
			if err := pruneUnscheduled(ctx, tx, saved, loc); err != nil {
				return err
			}
		}
		// Keep the original list order so ties in sequence_order resolve the same way every time.
		for i := range all {
			if all[i].ActionID == actionID {
				all[i] = saved
			}
		}
		saved, err = resequence(ctx, tx, all, saved)
		return err
	})
	return saved, err
}

// DeleteAction removes an action with its checklist history and closes the gap in its sequence.
func (s *Store) DeleteAction(ctx context.Context, userID, actionID string) error {
	return s.tx(ctx, func(tx pgx.Tx) error {
		routineID, err := actionRoutine(ctx, tx, userID, actionID)
		if err != nil {
			return err
		}
		if _, err := lockRoutineActions(ctx, tx, userID, routineID); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `delete from actions where action_id = $1`, actionID); err != nil {
			return err
		}
		remaining, err := routineActions(ctx, tx, routineID)
		if err != nil {
			return err
		}
		_, err = resequence(ctx, tx, remaining, models.Action{})
		return err
	})
}

// pruneUnscheduled deletes a repeating action's pending checklist entries, from
// today on, that its (changed) schedule no longer lands on. Entries the user
// moved there by rescheduling stay.
func pruneUnscheduled(ctx context.Context, tx pgx.Tx, a models.Action, loc *time.Location) error {
	rows, err := tx.Query(ctx, `
		select i.instance_id, i.scheduled_date from daily_action_instances i
		where i.action_id = $1 and i.status = 'PENDING' and i.scheduled_date >= $2
		  and not exists (select 1 from daily_action_instances m
		                  where m.action_id = i.action_id and m.rescheduled_to = i.scheduled_date)`,
		a.ActionID, models.TodayIn(loc).Time())
	if err != nil {
		return err
	}
	var stale []string
	for rows.Next() {
		var id string
		var day time.Time
		if err := rows.Scan(&id, &day); err != nil {
			rows.Close()
			return err
		}
		if !schedule.IsRepetitiveDue(*a.RepetitiveConfig, a.StartDate(loc), models.DateOf(day)) {
			stale = append(stale, id)
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	if len(stale) == 0 {
		return nil
	}
	_, err = tx.Exec(ctx, `delete from daily_action_instances where instance_id = any($1::uuid[])`, stale)
	return err
}

type querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

func routineActions(ctx context.Context, q querier, routineID string) ([]models.Action, error) {
	rows, err := q.Query(ctx,
		`select `+actionColumns("")+` from actions where routine_id = $1 order by created_at, action_id`, routineID)
	if err != nil {
		return nil, err
	}
	return collect(rows, scanAction)
}

func actionRoutine(ctx context.Context, tx pgx.Tx, userID, actionID string) (string, error) {
	var routineID string
	err := tx.QueryRow(ctx, `select routine_id from actions where action_id = $1 and user_id = $2`,
		actionID, userID).Scan(&routineID)
	return routineID, notFoundIfNoRows(err)
}

// lockRoutineActions locks the routine for the rest of the transaction, so two
// edits can't renumber its sequences at once, and returns its actions.
func lockRoutineActions(ctx context.Context, tx pgx.Tx, userID, routineID string) ([]models.Action, error) {
	var id string
	err := tx.QueryRow(ctx, `select routine_id from routines where routine_id = $1 and user_id = $2 for update`,
		routineID, userID).Scan(&id)
	if err != nil {
		return nil, notFoundIfNoRows(err)
	}
	return routineActions(ctx, tx, routineID)
}

// resequence renumbers the progressive sequences in actions (letting moved win
// ties) and returns moved with its final sequence_order.
func resequence(ctx context.Context, tx pgx.Tx, actions []models.Action, moved models.Action) (models.Action, error) {
	for id, order := range schedule.Resequence(actions, moved.ActionID) {
		if _, err := tx.Exec(ctx, `update actions set sequence_order = $2 where action_id = $1`, id, order); err != nil {
			return moved, err
		}
		if id == moved.ActionID {
			cfg := *moved.ProgressiveConfig
			cfg.SequenceOrder = order
			moved.ProgressiveConfig = &cfg
		}
	}
	return moved, nil
}
