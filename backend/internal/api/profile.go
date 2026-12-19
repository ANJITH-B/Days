package api

import (
	"context"
	"net/http"
	"strings"
	"sync"
	"time"

	"backend/internal/auth"
	"backend/internal/models"
	"backend/internal/store"
)

type profileKey struct{}

// profileTTL bounds how stale a cached profile can be. Changes made through
// this server update the cache at once; this only matters when another server
// instance (or a manual edit) changed the row.
const profileTTL = 5 * time.Minute

// profileCache keeps profiles in memory so most requests skip a database round trip.
type profileCache struct {
	mu      sync.Mutex
	entries map[string]cachedProfile
}

type cachedProfile struct {
	profile models.Profile
	expires time.Time
}

func (c *profileCache) get(userID string) (models.Profile, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	e, ok := c.entries[userID]
	if !ok || time.Now().After(e.expires) {
		return models.Profile{}, false
	}
	return e.profile, true
}

func (c *profileCache) put(p models.Profile) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.entries == nil {
		c.entries = map[string]cachedProfile{}
	}
	if len(c.entries) >= 10_000 {
		now := time.Now()
		for id, e := range c.entries {
			if now.After(e.expires) {
				delete(c.entries, id)
			}
		}
	}
	c.entries[p.UserID] = cachedProfile{profile: p, expires: time.Now().Add(profileTTL)}
}

// withProfile loads the signed-in user's profile, creating it on their first
// request (every row they own references it), and puts it on the context.
func (s *Server) withProfile(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := auth.IdentityFrom(r.Context())
		p, ok := s.profiles.get(id.UserID)
		if !ok {
			var err error
			p, err = s.store.EnsureProfile(r.Context(), id.UserID, id.Name)
			if err != nil {
				fail(w, r, "Profile", err)
				return
			}
			s.profiles.put(p)
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), profileKey{}, p)))
	})
}

func profileOf(r *http.Request) models.Profile {
	p, _ := r.Context().Value(profileKey{}).(models.Profile)
	return p
}

func userID(r *http.Request) string { return profileOf(r).UserID }

func withToday(p models.Profile) models.Profile {
	p.Today = models.TodayIn(p.Location())
	return p
}

func (s *Server) getProfile(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, withToday(profileOf(r)))
}

type profileBody struct {
	UserName     *string  `json:"user_name"`
	Timezone     *string  `json:"timezone"`
	WeekStartsOn *float64 `json:"week_starts_on"`
}

func (s *Server) updateProfile(w http.ResponseWriter, r *http.Request) {
	var body profileBody
	if err := decodeBody(w, r, &body); err != nil {
		badRequest(w, err.Error())
		return
	}

	var patch store.ProfilePatch
	if body.UserName != nil {
		if !nonBlank(body.UserName) {
			badRequest(w, "user_name cannot be empty")
			return
		}
		name := strings.TrimSpace(*body.UserName)
		patch.UserName = &name
	}
	if body.Timezone != nil {
		if !validTimezone(*body.Timezone) {
			badRequest(w, "timezone must be an IANA timezone name, e.g. Asia/Kolkata")
			return
		}
		patch.Timezone = body.Timezone
	}
	if body.WeekStartsOn != nil {
		n := int(*body.WeekStartsOn)
		if float64(n) != *body.WeekStartsOn || n < 0 || n > 6 {
			badRequest(w, "week_starts_on must be an integer from 0 (Sunday) to 6 (Saturday)")
			return
		}
		patch.WeekStartsOn = &n
	}
	if msg := tooLong(map[string]*string{"user_name": patch.UserName}); msg != "" {
		badRequest(w, msg)
		return
	}

	p, err := s.store.UpdateProfile(r.Context(), userID(r), patch)
	if err != nil {
		fail(w, r, "Profile", err)
		return
	}
	s.profiles.put(p)
	writeJSON(w, http.StatusOK, withToday(p))
}

func validTimezone(name string) bool {
	if name == "" || name == "Local" || len(name) > maxText {
		return false
	}
	_, err := time.LoadLocation(name)
	return err == nil
}

// maxText is the length limit of the database's text columns (varchar(255)).
const maxText = 255

// tooLong returns an error message for the first field over maxText characters.
func tooLong(fields map[string]*string) string {
	for name, v := range fields {
		if v != nil && len([]rune(*v)) > maxText {
			return name + " must be at most 255 characters"
		}
	}
	return ""
}
