// Package api serves the JSON endpoints under /api. Request and response shapes
// match frontend/app/lib/api.server.ts.
package api

import (
	"log/slog"
	"net/http"
	"time"

	"backend/internal/auth"
	"backend/internal/store"
)

type Server struct {
	store    *store.Store
	profiles profileCache
}

// NewHandler wires every route. All /api routes require a signed-in user, and
// run with their profile loaded (see withProfile).
func NewHandler(st *store.Store, verifier *auth.Verifier, allowedOrigins []string) http.Handler {
	s := &Server{store: st}

	api := http.NewServeMux()
	api.HandleFunc("GET /routines", s.listRoutines)
	api.HandleFunc("POST /routines", s.createRoutine)
	api.HandleFunc("GET /routines/{routineId}", s.getRoutine)
	api.HandleFunc("PATCH /routines/{routineId}", s.updateRoutine)
	api.HandleFunc("DELETE /routines/{routineId}", s.deleteRoutine)

	api.HandleFunc("GET /routines/{routineId}/actions", s.listActions)
	api.HandleFunc("POST /routines/{routineId}/actions", s.createAction)
	api.HandleFunc("GET /actions", s.listAllActions)
	api.HandleFunc("GET /actions/{actionId}", s.getAction)
	api.HandleFunc("PATCH /actions/{actionId}", s.updateAction)
	api.HandleFunc("DELETE /actions/{actionId}", s.deleteAction)

	api.HandleFunc("GET /templates", s.listTemplates)
	api.HandleFunc("POST /templates/{templateId}/apply", s.applyTemplate)

	api.HandleFunc("GET /profile", s.getProfile)
	api.HandleFunc("PATCH /profile", s.updateProfile)

	api.HandleFunc("GET /daily-instances", s.listInstances)
	api.HandleFunc("PATCH /daily-instances/{instanceId}", s.updateInstance)

	api.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusNotFound, "Not found")
	})

	unauthorized := func(w http.ResponseWriter, msg string) { writeError(w, http.StatusUnauthorized, msg) }

	root := http.NewServeMux()
	root.Handle("/api/", http.StripPrefix("/api", verifier.Middleware(unauthorized)(s.withProfile(api))))
	root.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		if err := st.Ping(r.Context()); err != nil {
			writeError(w, http.StatusServiceUnavailable, "database unavailable")
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	return logRequests(recoverPanics(cors(allowedOrigins, root)))
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(status int) {
	r.status = status
	r.ResponseWriter.WriteHeader(status)
}

func logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		slog.Info("request", "method", r.Method, "path", r.URL.Path, "status", rec.status, "duration", time.Since(start))
	})
}

func recoverPanics(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if err := recover(); err != nil {
				slog.Error("panic", "method", r.Method, "path", r.URL.Path, "err", err)
				writeError(w, http.StatusInternalServerError, "Something went wrong")
			}
		}()
		next.ServeHTTP(w, r)
	})
}
