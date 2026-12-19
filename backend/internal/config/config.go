// Package config reads the server's settings from the environment.
package config

import (
	"errors"
	"fmt"
	"os"
	"strings"
)

type Config struct {
	// Port the HTTP server listens on.
	Port string
	// Postgres connection string, e.g. postgres://user:pass@host:5432/postgres.
	DatabaseURL string
	// Overrides the user and password in DatabaseURL when set.
	DatabaseUsername string
	DatabasePassword string
	// Supabase project URL, e.g. https://abc.supabase.co. Used to verify access tokens.
	SupabaseURL string
	// Browser origins allowed to call the API (CORS), e.g. the frontend's URL.
	AllowedOrigins string
	// Legacy HS256 JWT secret. Only needed for projects that haven't moved to asymmetric signing keys.
	SupabaseJWTSecret string
}

func Load() (Config, error) {
	cfg := Config{
		Port:              getenv("PORT", "8080"),
		DatabaseURL:       strings.TrimPrefix(os.Getenv("DATABASE_URL"), "jdbc:"),
		DatabaseUsername:  os.Getenv("DATABASE_USERNAME"),
		DatabasePassword:  os.Getenv("DATABASE_PASSWORD"),
		SupabaseURL:       strings.TrimRight(firstNonEmpty(os.Getenv("SUPABASE_URL"), os.Getenv("VITE_SUPABASE_URL")), "/"),
		SupabaseJWTSecret: os.Getenv("SUPABASE_JWT_SECRET"),
		// The Vite dev server, by default.
		AllowedOrigins: getenv("ALLOWED_ORIGINS", "http://localhost:5173"),
	}

	var errs []error
	if cfg.DatabaseURL == "" {
		errs = append(errs, errors.New("DATABASE_URL is required"))
	}
	if cfg.SupabaseURL == "" {
		errs = append(errs, errors.New("SUPABASE_URL is required"))
	}
	if len(errs) > 0 {
		return cfg, fmt.Errorf("config: %w", errors.Join(errs...))
	}
	return cfg, nil
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}
