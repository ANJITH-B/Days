// Package store reads and writes the database. Every query is scoped to the
// signed-in user, so one user can never see or change another's rows.
package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ErrNotFound means the row doesn't exist or belongs to someone else.
var ErrNotFound = errors.New("not found")

// ValidationError is bad input that only the database state can reveal, e.g. a reschedule date before the original.
type ValidationError struct{ Message string }

func (e *ValidationError) Error() string { return e.Message }

type Store struct {
	pool *pgxpool.Pool
}

func New(pool *pgxpool.Pool) *Store { return &Store{pool: pool} }

func (s *Store) Ping(ctx context.Context) error { return s.pool.Ping(ctx) }

func (s *Store) tx(ctx context.Context, fn func(pgx.Tx) error) error {
	return pgx.BeginFunc(ctx, s.pool, fn)
}

func notFoundIfNoRows(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	return err
}
