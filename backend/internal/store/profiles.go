package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"

	"backend/internal/models"
)

const profileColumns = `user_id, user_name, timezone, week_starts_on`

// New profiles count weeks from Monday (0 = Sunday … 6 = Saturday), like the UI's week strip.
const defaultWeekStartsOn = 1

func scanProfile(row pgx.Row) (models.Profile, error) {
	var p models.Profile
	err := row.Scan(&p.UserID, &p.UserName, &p.Timezone, &p.WeekStartsOn)
	return p, err
}

// EnsureProfile returns the user's profile, creating it (in UTC) on their first request.
func (s *Store) EnsureProfile(ctx context.Context, userID, name string) (models.Profile, error) {
	get := func() (models.Profile, error) {
		return scanProfile(s.pool.QueryRow(ctx, `select `+profileColumns+` from profiles where user_id = $1`, userID))
	}
	p, err := get()
	if !errors.Is(err, pgx.ErrNoRows) {
		return p, err
	}
	if name == "" {
		name = "Me"
	}
	if _, err := s.pool.Exec(ctx, `
		insert into profiles (user_id, user_name, timezone, week_starts_on)
		values ($1, $2, 'UTC', $3)
		on conflict (user_id) do nothing`, userID, truncate(name, 255), defaultWeekStartsOn); err != nil {
		return p, err
	}
	return get()
}

// ProfilePatch changes only the fields that are set.
type ProfilePatch struct {
	UserName, Timezone *string
	WeekStartsOn       *int
}

func (s *Store) UpdateProfile(ctx context.Context, userID string, p ProfilePatch) (models.Profile, error) {
	profile, err := scanProfile(s.pool.QueryRow(ctx, `
		update profiles set
			user_name      = coalesce($2, user_name),
			timezone       = coalesce($3, timezone),
			week_starts_on = coalesce($4, week_starts_on)
		where user_id = $1
		returning `+profileColumns, userID, p.UserName, p.Timezone, p.WeekStartsOn))
	return profile, notFoundIfNoRows(err)
}

func truncate(s string, maxRunes int) string {
	r := []rune(s)
	if len(r) > maxRunes {
		return string(r[:maxRunes])
	}
	return s
}
