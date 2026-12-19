// Package db opens the Postgres pool and applies schema migrations.
package db

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"log/slog"
	"sort"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"backend/internal/config"
)

//go:embed migrations/*.sql
var migrations embed.FS

// Connect opens a pool and checks that the database answers.
func Connect(ctx context.Context, cfg config.Config) (*pgxpool.Pool, error) {
	poolCfg, err := pgxpool.ParseConfig(cfg.DatabaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse DATABASE_URL: %w", err)
	}
	if cfg.DatabaseUsername != "" {
		poolCfg.ConnConfig.User = cfg.DatabaseUsername
	}
	if cfg.DatabasePassword != "" {
		poolCfg.ConnConfig.Password = cfg.DatabasePassword
	}
	// Opening a connection to a remote database takes seconds, so keep a few open.
	poolCfg.MinConns = 4 // a page load sends several requests at once
	poolCfg.MaxConnIdleTime = 30 * time.Minute

	// Supabase's transaction pooler (port 6543) can't hold prepared statements across transactions.
	if poolCfg.ConnConfig.Port == 6543 {
		poolCfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeExec
	}

	pool, err := pgxpool.NewWithConfig(ctx, poolCfg)
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("connect to database: %w", err)
	}
	return pool, nil
}

// Migrate applies every embedded migration that hasn't run yet, in file-name order.
// An advisory lock keeps two starting servers from migrating at once.
func Migrate(ctx context.Context, pool *pgxpool.Pool) error {
	names, err := fs.Glob(migrations, "migrations/*.sql")
	if err != nil {
		return err
	}
	sort.Strings(names)

	return pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtext('days.schema_migrations'))`); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `create table if not exists schema_migrations (
			version    text primary key,
			applied_at timestamptz not null default now()
		)`); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `alter table schema_migrations enable row level security`); err != nil {
			return err
		}

		for _, name := range names {
			var done bool
			if err := tx.QueryRow(ctx, `select exists (select 1 from schema_migrations where version = $1)`, name).Scan(&done); err != nil {
				return err
			}
			if done {
				continue
			}
			sql, err := migrations.ReadFile(name)
			if err != nil {
				return err
			}
			if _, err := tx.Exec(ctx, string(sql)); err != nil {
				return fmt.Errorf("migration %s: %w", name, err)
			}
			if _, err := tx.Exec(ctx, `insert into schema_migrations (version) values ($1)`, name); err != nil {
				return err
			}
			slog.Info("applied migration", "version", name)
		}
		return nil
	})
}
