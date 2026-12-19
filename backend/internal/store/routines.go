package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"backend/internal/models"
)

// The table stores is_active and routine_name; the API speaks is_paused and name.
const routineColumns = `routine_id, routine_name, description, category, not is_active, created_at, updated_at`

func scanRoutine(row pgx.Row) (models.Routine, error) {
	var r models.Routine
	var created, updated time.Time
	err := row.Scan(&r.RoutineID, &r.Name, &r.Description, &r.Category, &r.IsPaused, &created, &updated)
	r.CreatedAt, r.UpdatedAt = models.Timestamp(created), models.Timestamp(updated)
	return r, err
}

// ListRoutines returns the user's routines, oldest first, optionally only one category.
func (s *Store) ListRoutines(ctx context.Context, userID, category string) ([]models.Routine, error) {
	rows, err := s.pool.Query(ctx, `
		select `+routineColumns+` from routines
		where user_id = $1 and ($2::text = '' or category = $2)
		order by created_at, routine_id`, userID, category)
	if err != nil {
		return nil, err
	}
	return collect(rows, scanRoutine)
}

func (s *Store) GetRoutine(ctx context.Context, userID, routineID string) (models.Routine, error) {
	r, err := scanRoutine(s.pool.QueryRow(ctx,
		`select `+routineColumns+` from routines where routine_id = $1 and user_id = $2`, routineID, userID))
	return r, notFoundIfNoRows(err)
}

type NewRoutine struct {
	Name, Description, Category string
	IsPaused                    bool
}

func (s *Store) CreateRoutine(ctx context.Context, userID string, in NewRoutine) (models.Routine, error) {
	return scanRoutine(s.pool.QueryRow(ctx, `
		insert into routines (user_id, routine_name, description, category, is_active)
		values ($1, $2, $3, $4, not $5::boolean)
		returning `+routineColumns, userID, in.Name, in.Description, in.Category, in.IsPaused))
}

// RoutinePatch changes only the fields that are set.
type RoutinePatch struct {
	Name, Description, Category *string
	IsPaused                    *bool
}

func (s *Store) UpdateRoutine(ctx context.Context, userID, routineID string, p RoutinePatch) (models.Routine, error) {
	r, err := scanRoutine(s.pool.QueryRow(ctx, `
		update routines set
			routine_name = coalesce($3, routine_name),
			description  = coalesce($4, description),
			category     = coalesce($5, category),
			is_active    = coalesce(not $6::boolean, is_active),
			updated_at  = now()
		where routine_id = $1 and user_id = $2
		returning `+routineColumns, routineID, userID, p.Name, p.Description, p.Category, p.IsPaused))
	return r, notFoundIfNoRows(err)
}

// DeleteRoutine removes the routine with its actions and their checklist history.
func (s *Store) DeleteRoutine(ctx context.Context, userID, routineID string) error {
	tag, err := s.pool.Exec(ctx, `delete from routines where routine_id = $1 and user_id = $2`, routineID, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func collect[T any](rows pgx.Rows, scan func(pgx.Row) (T, error)) ([]T, error) {
	defer rows.Close()
	out := []T{}
	for rows.Next() {
		item, err := scan(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}
