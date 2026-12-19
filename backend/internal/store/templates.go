package store

import (
	"context"

	"github.com/jackc/pgx/v5"

	"backend/internal/models"
)

// CreateRoutineWithActions creates a routine and all its actions at once, e.g.
// from a template. The actions keep the given order and sequence numbers.
func (s *Store) CreateRoutineWithActions(ctx context.Context, userID string, in NewRoutine, actions []models.Action) (models.Routine, error) {
	var routine models.Routine
	err := s.tx(ctx, func(tx pgx.Tx) error {
		var err error
		routine, err = scanRoutine(tx.QueryRow(ctx, `
			insert into routines (user_id, routine_name, description, category, is_active)
			values ($1, $2, $3, $4, not $5::boolean)
			returning `+routineColumns, userID, in.Name, in.Description, in.Category, in.IsPaused))
		if err != nil {
			return err
		}

		for i, a := range actions {
			timeGap, intervalValue, sequenceOrder, progressionType := modeColumns(a)
			// Actions are listed by created_at, and now() is the same for the whole
			// transaction, so step each one a microsecond on to keep their order.
			_, err := tx.Exec(ctx, `
				insert into actions (routine_id, user_id, name, status, mode,
					time_gap, interval_value, sequence_order, progression_type, start_date, created_at)
				values ($1, $2, $3, upper($4::text), upper($5::text), upper($6::text), $7, $8, $9, $10,
					now() + make_interval(secs => $11::int / 1000000.0))`,
				routine.RoutineID, userID, a.Name, a.Status, a.Mode,
				timeGap, intervalValue, sequenceOrder, progressionType, startColumn(a), i)
			if err != nil {
				return err
			}
		}
		return nil
	})
	return routine, err
}
