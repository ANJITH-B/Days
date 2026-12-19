package api_test

// End-to-end tests against a real Postgres. They run only when TEST_DATABASE_URL
// points at a disposable database (its public schema is wiped first), e.g.
//
//	TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/days_test go test ./...
//
// The database needs no Supabase pieces: a stand-in auth.users table is created.

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"backend/internal/api"
	"backend/internal/auth"
	"backend/internal/config"
	"backend/internal/db"
	"backend/internal/models"
	"backend/internal/store"
)

const (
	alice = "11111111-1111-4111-8111-111111111111"
	bob   = "22222222-2222-4222-8222-222222222222"
)

type harness struct {
	t       *testing.T
	handler http.Handler
	key     *ecdsa.PrivateKey
	issuer  string
	pool    *pgxpool.Pool
}

func setup(t *testing.T) *harness {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set TEST_DATABASE_URL to run database tests")
	}
	ctx := context.Background()

	pool, err := db.Connect(ctx, config.Config{DatabaseURL: url})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	_, err = pool.Exec(ctx, fmt.Sprintf(`
		drop schema if exists public cascade; create schema public;
		drop schema if exists auth cascade; create schema auth;
		create table auth.users (id uuid primary key);
		insert into auth.users values ('%s'), ('%s');`, alice, bob))
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	// Stand-in for Supabase's JWKS endpoint.
	key, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	b64 := func(b []byte) string { return base64.RawURLEncoding.EncodeToString(b) }
	jwks := fmt.Sprintf(`{"keys":[{"kty":"EC","crv":"P-256","kid":"test","alg":"ES256","use":"sig","x":%q,"y":%q}]}`,
		b64(key.X.FillBytes(make([]byte, 32))), b64(key.Y.FillBytes(make([]byte, 32))))
	supabase := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, jwks)
	}))
	t.Cleanup(supabase.Close)

	verifier, err := auth.NewVerifier(ctx, supabase.URL, "")
	if err != nil {
		t.Fatal(err)
	}
	return &harness{t: t, handler: api.NewHandler(store.New(pool), verifier, []string{"http://app.test"}), key: key, issuer: supabase.URL + "/auth/v1", pool: pool}
}

func (h *harness) token(userID string) string {
	tok := jwt.NewWithClaims(jwt.SigningMethodES256, jwt.MapClaims{
		"sub": userID, "aud": "authenticated", "iss": h.issuer, "exp": time.Now().Add(time.Hour).Unix(),
		"email": "user@example.com", "user_metadata": map[string]any{"full_name": "Test User"},
	})
	tok.Header["kid"] = "test"
	s, err := tok.SignedString(h.key)
	if err != nil {
		h.t.Fatal(err)
	}
	return s
}

// do sends a request as userID and decodes the JSON response into out (if non-nil).
func (h *harness) do(userID, method, path string, body any, wantStatus int, out any) {
	h.t.Helper()
	var reader *bytes.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		reader = bytes.NewReader(b)
	} else {
		reader = bytes.NewReader(nil)
	}
	req := httptest.NewRequest(method, "/api"+path, reader)
	if userID != "" {
		req.Header.Set("Authorization", "Bearer "+h.token(userID))
	}
	rec := httptest.NewRecorder()
	h.handler.ServeHTTP(rec, req)
	if rec.Code != wantStatus {
		h.t.Fatalf("%s %s: status %d, want %d: %s", method, path, rec.Code, wantStatus, rec.Body.String())
	}
	if out != nil {
		if err := json.Unmarshal(rec.Body.Bytes(), out); err != nil {
			h.t.Fatalf("%s %s: decode %q: %v", method, path, rec.Body.String(), err)
		}
	}
}

type action struct {
	ActionID          string                    `json:"action_id"`
	RoutineID         string                    `json:"routine_id"`
	Name              string                    `json:"name"`
	Status            string                    `json:"status"`
	Mode              string                    `json:"mode"`
	RepetitiveConfig  *models.RepetitiveConfig  `json:"repetitive_config"`
	ProgressiveConfig *models.ProgressiveConfig `json:"progressive_config"`
	StartDate         string                    `json:"start_date"`
	CreatedAt         string                    `json:"created_at"`
}

type instance struct {
	InstanceID    string  `json:"instance_id"`
	ActionID      string  `json:"action_id"`
	ScheduledDate string  `json:"scheduled_date"`
	Status        string  `json:"status"`
	RescheduledTo *string `json:"rescheduled_to"`
	CompletedAt   *string `json:"completed_at"`
}

func TestAuthRequired(t *testing.T) {
	h := setup(t)
	h.do("", "GET", "/routines", nil, http.StatusUnauthorized, nil)

	req := httptest.NewRequest("GET", "/api/routines", nil)
	req.Header.Set("Authorization", "Bearer not-a-token")
	rec := httptest.NewRecorder()
	h.handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("bad token: status %d", rec.Code)
	}
}

func TestCORS(t *testing.T) {
	h := setup(t)

	// Preflight from the app's origin succeeds without a token.
	req := httptest.NewRequest("OPTIONS", "/api/routines", nil)
	req.Header.Set("Origin", "http://app.test")
	req.Header.Set("Access-Control-Request-Method", "POST")
	req.Header.Set("Access-Control-Request-Headers", "authorization, content-type")
	rec := httptest.NewRecorder()
	h.handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent || rec.Header().Get("Access-Control-Allow-Origin") != "http://app.test" ||
		!strings.Contains(rec.Header().Get("Access-Control-Allow-Headers"), "Authorization") {
		t.Fatalf("preflight: %d %v", rec.Code, rec.Header())
	}

	// Other origins get no CORS headers (the browser blocks them).
	req = httptest.NewRequest("GET", "/api/routines", nil)
	req.Header.Set("Origin", "http://evil.test")
	req.Header.Set("Authorization", "Bearer "+h.token(alice))
	rec = httptest.NewRecorder()
	h.handler.ServeHTTP(rec, req)
	if rec.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Fatalf("unexpected CORS header for other origin")
	}

	// Real requests from the app's origin carry the header.
	req = httptest.NewRequest("GET", "/api/routines", nil)
	req.Header.Set("Origin", "http://app.test")
	req.Header.Set("Authorization", "Bearer "+h.token(alice))
	rec = httptest.NewRecorder()
	h.handler.ServeHTTP(rec, req)
	if rec.Code != 200 || rec.Header().Get("Access-Control-Allow-Origin") != "http://app.test" {
		t.Fatalf("GET: %d %v", rec.Code, rec.Header())
	}
}

func TestRoutinesAndActions(t *testing.T) {
	h := setup(t)

	var routines []map[string]any
	h.do(alice, "GET", "/routines", nil, 200, &routines)
	if len(routines) != 0 {
		t.Fatalf("new user should have no routines, got %v", routines)
	}

	h.do(alice, "POST", "/routines", map[string]any{"name": "  "}, 400, nil)

	var routine map[string]any
	h.do(alice, "POST", "/routines", map[string]any{"name": " Fitness ", "description": "Get strong"}, 201, &routine)
	id := routine["routine_id"].(string)
	if routine["name"] != "Fitness" || routine["category"] != "General" || routine["is_paused"] != false {
		t.Fatalf("unexpected routine %v", routine)
	}

	// Other users can't see or touch it.
	h.do(bob, "GET", "/routines/"+id, nil, 404, nil)
	h.do(bob, "PATCH", "/routines/"+id, map[string]any{"name": "Mine"}, 404, nil)
	h.do(bob, "POST", "/routines/"+id+"/actions", map[string]any{"name": "x", "mode": "repetitive"}, 404, nil)
	h.do(alice, "GET", "/routines/not-a-uuid", nil, 404, nil)

	h.do(alice, "PATCH", "/routines/"+id, map[string]any{"name": ""}, 400, nil)
	h.do(alice, "PATCH", "/routines/"+id, map[string]any{"category": "Health", "is_paused": true}, 200, &routine)
	if routine["category"] != "Health" || routine["is_paused"] != true || routine["name"] != "Fitness" {
		t.Fatalf("patch not applied: %v", routine)
	}
	h.do(alice, "GET", "/routines?category=Health", nil, 200, &routines)
	if len(routines) != 1 {
		t.Fatalf("category filter: %v", routines)
	}

	// Actions: defaults and validation.
	var rep action
	h.do(alice, "POST", "/routines/"+id+"/actions", map[string]any{"name": "Stretch", "mode": "repetitive"}, 201, &rep)
	if rep.Status != "active" || rep.RepetitiveConfig == nil || *rep.RepetitiveConfig != (models.RepetitiveConfig{TimeGap: "daily", IntervalValue: 1}) || rep.ProgressiveConfig != nil {
		t.Fatalf("unexpected action %+v", rep)
	}
	h.do(alice, "POST", "/routines/"+id+"/actions", map[string]any{"name": "x", "mode": "other"}, 400, nil)
	h.do(alice, "POST", "/routines/"+id+"/actions", map[string]any{"name": "x", "mode": "repetitive", "repetitive_config": map[string]any{"interval_value": 1.5}}, 400, nil)

	// Progressive steps append, and inserting at a position pushes later steps down.
	step := func(name string, order any) action {
		var a action
		cfg := map[string]any{"progression_type": "on_after_another"}
		if order != nil {
			cfg["sequence_order"] = order
		}
		h.do(alice, "POST", "/routines/"+id+"/actions", map[string]any{"name": name, "mode": "progressive", "progressive_config": cfg}, 201, &a)
		return a
	}
	a1, a2, a3 := step("Run 1k", nil), step("Run 3k", nil), step("Run 2k", 2)
	if a1.ProgressiveConfig.SequenceOrder != 1 || a2.ProgressiveConfig.SequenceOrder != 2 || a3.ProgressiveConfig.SequenceOrder != 2 {
		t.Fatalf("orders: %d %d %d", a1.ProgressiveConfig.SequenceOrder, a2.ProgressiveConfig.SequenceOrder, a3.ProgressiveConfig.SequenceOrder)
	}
	var got action
	h.do(alice, "GET", "/actions/"+a2.ActionID, nil, 200, &got)
	if got.ProgressiveConfig.SequenceOrder != 3 {
		t.Fatalf("Run 3k should move to 3, got %d", got.ProgressiveConfig.SequenceOrder)
	}

	// Switching mode replaces the config.
	h.do(alice, "PATCH", "/actions/"+a3.ActionID, map[string]any{"mode": "repetitive", "repetitive_config": map[string]any{"time_gap": "weekly", "interval_value": 2}}, 200, &got)
	if got.ProgressiveConfig != nil || got.RepetitiveConfig.TimeGap != "weekly" || got.RepetitiveConfig.IntervalValue != 2 {
		t.Fatalf("mode switch: %+v", got)
	}
	h.do(alice, "GET", "/actions/"+a2.ActionID, nil, 200, &got)
	if got.ProgressiveConfig.SequenceOrder != 2 {
		t.Fatalf("gap should close, got %d", got.ProgressiveConfig.SequenceOrder)
	}

	h.do(alice, "DELETE", "/actions/"+a1.ActionID, nil, 204, nil)
	h.do(alice, "GET", "/actions/"+a2.ActionID, nil, 200, &got)
	if got.ProgressiveConfig.SequenceOrder != 1 {
		t.Fatalf("delete should resequence, got %d", got.ProgressiveConfig.SequenceOrder)
	}

	var actions []action
	h.do(alice, "GET", "/routines/"+id+"/actions", nil, 200, &actions)
	if len(actions) != 3 {
		t.Fatalf("want 3 actions, got %d", len(actions))
	}
	h.do(alice, "GET", "/actions", nil, 200, &actions)
	if len(actions) != 3 {
		t.Fatalf("GET /actions: want 3, got %d", len(actions))
	}
	h.do(bob, "GET", "/actions", nil, 200, &actions)
	if len(actions) != 0 {
		t.Fatalf("bob sees alice's actions: %d", len(actions))
	}
	h.do(bob, "GET", "/routines/"+id+"/actions", nil, 404, nil)

	h.do(alice, "DELETE", "/routines/"+id, nil, 204, nil)
	h.do(alice, "GET", "/actions/"+a2.ActionID, nil, 404, nil)
	h.do(alice, "DELETE", "/routines/"+id, nil, 404, nil)
}

func TestDailyChecklist(t *testing.T) {
	h := setup(t)
	today := models.TodayIn(time.UTC)
	tomorrow := today.AddDays(1).String()

	var routine map[string]any
	h.do(alice, "POST", "/routines", map[string]any{"name": "Fitness"}, 201, &routine)
	id := routine["routine_id"].(string)

	var stretch, every2, run1, run2 action
	h.do(alice, "POST", "/routines/"+id+"/actions", map[string]any{"name": "Stretch", "mode": "repetitive"}, 201, &stretch)
	h.do(alice, "POST", "/routines/"+id+"/actions", map[string]any{"name": "Every 2 days", "mode": "repetitive", "repetitive_config": map[string]any{"interval_value": 2}}, 201, &every2)
	h.do(alice, "POST", "/routines/"+id+"/actions", map[string]any{"name": "Run 1k", "mode": "progressive"}, 201, &run1)
	h.do(alice, "POST", "/routines/"+id+"/actions", map[string]any{"name": "Run 2k", "mode": "progressive"}, 201, &run2)

	var list []instance
	h.do(alice, "GET", "/daily-instances?date="+today.String(), nil, 200, &list)
	if names := actionIDs(list); !equal(names, []string{stretch.ActionID, every2.ActionID, run1.ActionID}) {
		t.Fatalf("today: got %v", names)
	}
	// Reading again doesn't duplicate.
	h.do(alice, "GET", "/daily-instances", nil, 200, &list)
	if len(list) != 3 {
		t.Fatalf("second read: %d entries", len(list))
	}
	h.do(alice, "GET", "/daily-instances?date="+tomorrow, nil, 200, &list)
	if names := actionIDs(list); !equal(names, []string{stretch.ActionID, run1.ActionID}) {
		t.Fatalf("tomorrow: got %v", names)
	}
	h.do(alice, "GET", "/daily-instances?date=2026-02-30", nil, 400, nil)
	h.do(bob, "GET", "/daily-instances", nil, 200, &list)
	if len(list) != 0 {
		t.Fatalf("bob sees alice's checklist: %v", list)
	}

	h.do(alice, "GET", "/daily-instances", nil, 200, &list)
	byAction := map[string]instance{}
	for _, i := range list {
		byAction[i.ActionID] = i
	}

	// Completing a progressive step completes the action and unlocks the next step.
	var res struct {
		Instance            instance  `json:"instance"`
		RescheduledInstance *instance `json:"rescheduled_instance"`
	}
	h.do(bob, "PATCH", "/daily-instances/"+byAction[run1.ActionID].InstanceID, map[string]any{"status": "completed"}, 404, nil)
	h.do(alice, "PATCH", "/daily-instances/"+byAction[run1.ActionID].InstanceID, map[string]any{"status": "completed"}, 200, &res)
	if res.Instance.Status != "completed" || res.Instance.CompletedAt == nil || res.RescheduledInstance != nil {
		t.Fatalf("complete: %+v", res)
	}
	var got action
	h.do(alice, "GET", "/actions/"+run1.ActionID, nil, 200, &got)
	if got.Status != "completed" {
		t.Fatalf("progressive action should be completed, got %s", got.Status)
	}
	h.do(alice, "GET", "/daily-instances?date="+tomorrow, nil, 200, &list)
	if names := actionIDs(list); !equal(names, []string{stretch.ActionID, run1.ActionID, run2.ActionID}) {
		t.Fatalf("tomorrow after completing step 1: got %v", names)
	}

	// Un-checking reopens the step.
	h.do(alice, "PATCH", "/daily-instances/"+byAction[run1.ActionID].InstanceID, map[string]any{"status": "pending"}, 200, &res)
	h.do(alice, "GET", "/actions/"+run1.ActionID, nil, 200, &got)
	if got.Status != "active" || res.Instance.CompletedAt != nil {
		t.Fatalf("uncheck: action %s, instance %+v", got.Status, res.Instance)
	}

	// Rescheduling copies the entry to a later day.
	inst := byAction[every2.ActionID].InstanceID
	h.do(alice, "PATCH", "/daily-instances/"+inst, map[string]any{"status": "rescheduled", "rescheduled_to": today.String()}, 400, nil)
	h.do(alice, "PATCH", "/daily-instances/"+inst, map[string]any{"status": "rescheduled"}, 400, nil)
	h.do(alice, "PATCH", "/daily-instances/"+inst, map[string]any{"status": "rescheduled", "rescheduled_to": tomorrow}, 200, &res)
	if res.Instance.RescheduledTo == nil || *res.Instance.RescheduledTo != tomorrow || res.RescheduledInstance == nil ||
		res.RescheduledInstance.ScheduledDate != tomorrow || res.RescheduledInstance.Status != "pending" {
		t.Fatalf("reschedule: %+v / %+v", res.Instance, res.RescheduledInstance)
	}
	h.do(alice, "GET", "/daily-instances?date="+tomorrow, nil, 200, &list)
	if !contains(actionIDs(list), every2.ActionID) {
		t.Fatalf("rescheduled entry missing tomorrow: %v", actionIDs(list))
	}
	// Rescheduling again to the same day reuses that entry.
	first := res.RescheduledInstance.InstanceID
	h.do(alice, "PATCH", "/daily-instances/"+inst, map[string]any{"status": "rescheduled", "rescheduled_to": tomorrow}, 200, &res)
	if res.RescheduledInstance.InstanceID != first {
		t.Fatal("reschedule created a duplicate")
	}

	// Pausing hides open items but keeps completed ones.
	h.do(alice, "PATCH", "/daily-instances/"+byAction[stretch.ActionID].InstanceID, map[string]any{"status": "completed"}, 200, nil)
	h.do(alice, "PATCH", "/actions/"+stretch.ActionID, map[string]any{"status": "paused"}, 200, nil)
	h.do(alice, "PATCH", "/actions/"+run1.ActionID, map[string]any{"status": "paused"}, 200, nil)
	h.do(alice, "GET", "/daily-instances", nil, 200, &list)
	if ids := actionIDs(list); !contains(ids, stretch.ActionID) || contains(ids, run1.ActionID) {
		t.Fatalf("after pausing: %v", ids)
	}
	h.do(alice, "PATCH", "/routines/"+id, map[string]any{"is_paused": true}, 200, nil)
	h.do(alice, "GET", "/daily-instances", nil, 200, &list)
	if len(list) != 0 {
		t.Fatalf("paused routine should hide everything: %v", actionIDs(list))
	}
}

func TestStartDate(t *testing.T) {
	h := setup(t)
	today := models.TodayIn(time.UTC)
	tomorrow := today.AddDays(1).String()

	var routine map[string]any
	h.do(alice, "POST", "/routines", map[string]any{"name": "Home"}, 201, &routine)
	id := routine["routine_id"].(string)

	// New actions start today unless told otherwise.
	var water, plants action
	h.do(alice, "POST", "/routines/"+id+"/actions", map[string]any{"name": "Water", "mode": "repetitive"}, 201, &water)
	if water.StartDate != today.String() {
		t.Fatalf("default start_date = %q, want %s", water.StartDate, today)
	}
	h.do(alice, "POST", "/routines/"+id+"/actions", map[string]any{"name": "Plants", "mode": "repetitive",
		"start_date": tomorrow, "repetitive_config": map[string]any{"interval_value": 3}}, 201, &plants)
	if plants.StartDate != tomorrow {
		t.Fatalf("start_date = %q, want %s", plants.StartDate, tomorrow)
	}
	h.do(alice, "POST", "/routines/"+id+"/actions", map[string]any{"name": "Bad", "mode": "repetitive", "start_date": "tomorrow"}, 400, nil)

	var list []instance
	h.do(alice, "GET", "/daily-instances", nil, 200, &list)
	if names := actionIDs(list); !equal(names, []string{water.ActionID}) {
		t.Fatalf("today: got %v", names)
	}
	h.do(alice, "GET", "/daily-instances?date="+tomorrow, nil, 200, &list)
	if names := actionIDs(list); !equal(names, []string{water.ActionID, plants.ActionID}) {
		t.Fatalf("tomorrow: got %v", names)
	}

	// Moving the next day to tomorrow drops today's open entry; moving it back restores it.
	var got action
	h.do(alice, "PATCH", "/actions/"+water.ActionID, map[string]any{"start_date": tomorrow,
		"repetitive_config": map[string]any{"interval_value": 2}}, 200, &got)
	if got.StartDate != tomorrow {
		t.Fatalf("updated start_date = %q", got.StartDate)
	}
	h.do(alice, "GET", "/daily-instances", nil, 200, &list)
	if len(list) != 0 {
		t.Fatalf("today after moving start: %v", actionIDs(list))
	}
	h.do(alice, "PATCH", "/actions/"+water.ActionID, map[string]any{"start_date": today.String()}, 200, nil)
	h.do(alice, "GET", "/daily-instances", nil, 200, &list)
	if names := actionIDs(list); !equal(names, []string{water.ActionID}) {
		t.Fatalf("today after moving back: %v", names)
	}

	// A day the user rescheduled an entry to is kept even if the schedule skips it.
	h.do(alice, "PATCH", "/daily-instances/"+list[0].InstanceID, map[string]any{"status": "rescheduled", "rescheduled_to": tomorrow}, 200, nil)
	h.do(alice, "PATCH", "/actions/"+water.ActionID, map[string]any{"name": "Water plants"}, 200, nil)
	h.do(alice, "GET", "/daily-instances?date="+tomorrow, nil, 200, &list)
	if !contains(actionIDs(list), water.ActionID) {
		t.Fatalf("rescheduled entry was pruned: %v", actionIDs(list))
	}
}

func TestProfile(t *testing.T) {
	h := setup(t)

	var p map[string]any
	h.do(alice, "GET", "/profile", nil, 200, &p)
	if p["user_id"] != alice || p["user_name"] != "Test User" || p["timezone"] != "UTC" ||
		p["week_starts_on"] != float64(1) || p["today"] != models.TodayIn(time.UTC).String() {
		t.Fatalf("new profile: %v", p)
	}

	h.do(alice, "PATCH", "/profile", map[string]any{"timezone": "Mars/Olympus"}, 400, nil)
	h.do(alice, "PATCH", "/profile", map[string]any{"timezone": "Local"}, 400, nil)
	h.do(alice, "PATCH", "/profile", map[string]any{"week_starts_on": 7}, 400, nil)

	// UTC+14: its date is ahead of UTC for most of the day.
	const tz = "Pacific/Kiritimati"
	loc, _ := time.LoadLocation(tz)
	h.do(alice, "PATCH", "/profile", map[string]any{"timezone": tz, "week_starts_on": 0}, 200, &p)
	if p["timezone"] != tz || p["week_starts_on"] != float64(0) || p["today"] != models.TodayIn(loc).String() {
		t.Fatalf("updated profile: %v", p)
	}

	// The checklist defaults to the user's today, and new actions start on it.
	var routine map[string]any
	h.do(alice, "POST", "/routines", map[string]any{"name": "R"}, 201, &routine)
	var every2 action
	h.do(alice, "POST", "/routines/"+routine["routine_id"].(string)+"/actions",
		map[string]any{"name": "Every 2 days", "mode": "repetitive", "repetitive_config": map[string]any{"interval_value": 2}}, 201, &every2)
	var list []instance
	h.do(alice, "GET", "/daily-instances", nil, 200, &list)
	if len(list) != 1 || list[0].ScheduledDate != models.TodayIn(loc).String() {
		t.Fatalf("today in %s: %+v", tz, list)
	}
	h.do(alice, "GET", "/daily-instances?date="+models.TodayIn(loc).AddDays(1).String(), nil, 200, &list)
	if len(list) != 0 {
		t.Fatalf("every 2 days shouldn't be due tomorrow: %+v", list)
	}

	// Text columns hold 255 characters.
	long := string(bytes.Repeat([]byte("x"), 256))
	h.do(alice, "POST", "/routines", map[string]any{"name": long}, 400, nil)
	h.do(alice, "PATCH", "/actions/"+every2.ActionID, map[string]any{"name": long}, 400, nil)
}

func TestTemplates(t *testing.T) {
	h := setup(t)

	var list []struct {
		TemplateID string   `json:"template_id"`
		Name       string   `json:"name"`
		Actions    []action `json:"actions"`
	}
	h.do(alice, "GET", "/templates", nil, 200, &list)
	if len(list) != 4 || list[0].TemplateID != "learning" || len(list[0].Actions) != 10 {
		t.Fatalf("templates: %+v", list)
	}

	h.do(alice, "POST", "/templates/nope/apply", nil, 404, nil)

	for _, tpl := range list {
		var routine map[string]any
		h.do(alice, "POST", "/templates/"+tpl.TemplateID+"/apply", nil, 201, &routine)
		if routine["name"] != tpl.Name || routine["is_paused"] != false {
			t.Fatalf("%s: routine %v", tpl.TemplateID, routine)
		}
		var actions []action
		h.do(alice, "GET", "/routines/"+routine["routine_id"].(string)+"/actions", nil, 200, &actions)
		if len(actions) != len(tpl.Actions) {
			t.Fatalf("%s: %d actions, want %d", tpl.TemplateID, len(actions), len(tpl.Actions))
		}
		for i, a := range actions {
			if a.Name != tpl.Actions[i].Name || a.Status != "active" {
				t.Fatalf("%s: action %d is %q (%s), want %q", tpl.TemplateID, i, a.Name, a.Status, tpl.Actions[i].Name)
			}
		}
	}

	// The copy is the user's own: editable, and invisible to others.
	var routines []map[string]any
	h.do(alice, "GET", "/routines", nil, 200, &routines)
	h.do(alice, "PATCH", "/routines/"+routines[0]["routine_id"].(string), map[string]any{"name": "My learning"}, 200, nil)
	h.do(bob, "GET", "/routines", nil, 200, &routines)
	if len(routines) != 0 {
		t.Fatalf("bob sees alice's routines: %v", routines)
	}

	// Everything started today, so every repetitive action is due, plus the first
	// step of each sequence: Learning 3 + lesson 1, Fitness 2 + Run 1 km, Home 4, Spanish 1.
	var today []instance
	h.do(alice, "GET", "/daily-instances", nil, 200, &today)
	if len(today) != 12 {
		t.Fatalf("today's checklist has %d entries, want 12", len(today))
	}
}

func actionIDs(list []instance) []string {
	out := []string{}
	for _, i := range list {
		out = append(out, i.ActionID)
	}
	return out
}

func contains(list []string, v string) bool {
	for _, x := range list {
		if x == v {
			return true
		}
	}
	return false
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
