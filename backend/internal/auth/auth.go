// Package auth verifies Supabase access tokens and puts the user's id on the request context.
package auth

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/MicahParks/keyfunc/v3"
	"github.com/golang-jwt/jwt/v5"
)

type Verifier struct {
	parser  *jwt.Parser
	keyfunc jwt.Keyfunc
}

// NewVerifier checks tokens against the project's published signing keys
// (Supabase's JWKS endpoint, refreshed in the background). When jwtSecret is
// set, tokens signed with the legacy shared HS256 secret are accepted too.
func NewVerifier(ctx context.Context, supabaseURL, jwtSecret string) (*Verifier, error) {
	issuer := supabaseURL + "/auth/v1"
	jwks, err := keyfunc.NewDefaultCtx(ctx, []string{issuer + "/.well-known/jwks.json"})
	if err != nil {
		return nil, fmt.Errorf("load Supabase signing keys: %w", err)
	}

	methods := []string{"ES256", "RS256", "EdDSA"}
	if jwtSecret != "" {
		methods = append(methods, "HS256")
	}

	return &Verifier{
		parser: jwt.NewParser(
			jwt.WithValidMethods(methods),
			jwt.WithIssuer(issuer),
			jwt.WithAudience("authenticated"),
			jwt.WithExpirationRequired(),
			jwt.WithLeeway(30*time.Second), // clock skew
		),
		keyfunc: func(t *jwt.Token) (any, error) {
			if t.Method.Alg() == "HS256" {
				return []byte(jwtSecret), nil
			}
			return jwks.Keyfunc(t)
		},
	}, nil
}

// Identity is who a valid token belongs to.
type Identity struct {
	// Supabase user id (the token's subject).
	UserID string
	// Display name from the Google profile, or the email when there's none.
	Name string
}

type claims struct {
	jwt.RegisteredClaims
	Email        string `json:"email"`
	UserMetadata struct {
		FullName string `json:"full_name"`
		Name     string `json:"name"`
	} `json:"user_metadata"`
}

// Verify checks the token's signature, issuer, audience and expiry.
func (v *Verifier) Verify(token string) (Identity, error) {
	var c claims
	if _, err := v.parser.ParseWithClaims(token, &c, v.keyfunc); err != nil {
		return Identity{}, err
	}
	if c.Subject == "" {
		return Identity{}, errors.New("token has no subject")
	}
	name := c.UserMetadata.FullName
	if name == "" {
		name = c.UserMetadata.Name
	}
	if name == "" {
		name = c.Email
	}
	return Identity{UserID: c.Subject, Name: name}, nil
}

type contextKey struct{}

// Middleware rejects requests without a valid "Authorization: Bearer <token>" header.
func (v *Verifier) Middleware(unauthorized func(http.ResponseWriter, string)) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
			if !ok || token == "" {
				unauthorized(w, "Missing bearer token")
				return
			}
			id, err := v.Verify(token)
			if err != nil {
				unauthorized(w, "Invalid or expired token")
				return
			}
			next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), contextKey{}, id)))
		})
	}
}

// IdentityFrom returns the identity the middleware stored. Only call it behind Middleware.
func IdentityFrom(ctx context.Context) Identity {
	id, _ := ctx.Value(contextKey{}).(Identity)
	return id
}
