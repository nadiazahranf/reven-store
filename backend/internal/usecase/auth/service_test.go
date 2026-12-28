package auth

import (
	"context"
	"errors"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/reven-store/backend/internal/domain/identity"
)

// fakeSessionRepo adalah SessionRepository in-memory untuk test usecase.
type fakeSessionRepo struct {
	sessions map[string]identity.Session
}

func newFakeSessionRepo() *fakeSessionRepo {
	return &fakeSessionRepo{sessions: make(map[string]identity.Session)}
}

func (r *fakeSessionRepo) Save(_ context.Context, tokenHash string, s identity.Session) error {
	r.sessions[tokenHash] = s
	return nil
}

func (r *fakeSessionRepo) Get(_ context.Context, tokenHash string) (identity.Session, bool, error) {
	s, ok := r.sessions[tokenHash]
	return s, ok, nil
}

func (r *fakeSessionRepo) Delete(_ context.Context, tokenHash string) error {
	delete(r.sessions, tokenHash)
	return nil
}

func newTestService(t *testing.T, password string) (*Service, string) {
	t.Helper()
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	svc, err := NewService("Admin@Example.com", string(hash), newFakeSessionRepo(), time.Hour)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}
	return svc, string(hash)
}

func TestLoginAuthenticateLogout(t *testing.T) {
	svc, _ := newTestService(t, "rahasia-123")
	ctx := context.Background()

	token, session, err := svc.Login(ctx, " admin@example.com ", "rahasia-123")
	if err != nil {
		t.Fatalf("Login: %v", err)
	}
	if token == "" || session.Email != "admin@example.com" {
		t.Fatalf("token/session tidak valid: %q %+v", token, session)
	}
	got, err := svc.Authenticate(ctx, token)
	if err != nil {
		t.Fatalf("Authenticate: %v", err)
	}
	if got.Email != "admin@example.com" {
		t.Errorf("email = %q", got.Email)
	}

	if err := svc.Logout(ctx, token); err != nil {
		t.Fatalf("Logout: %v", err)
	}
	if _, err := svc.Authenticate(ctx, token); !errors.Is(err, ErrUnauthorized) {
		t.Errorf("Authenticate setelah logout err = %v, ingin ErrUnauthorized", err)
	}
}

func TestLoginRejectsInvalidCredentials(t *testing.T) {
	svc, _ := newTestService(t, "rahasia-123")
	ctx := context.Background()

	for _, tc := range []struct{ email, password string }{
		{"admin@example.com", "salah"},
		{"lain@example.com", "rahasia-123"},
		{"", ""},
	} {
		if _, _, err := svc.Login(ctx, tc.email, tc.password); !errors.Is(err, ErrInvalidCredentials) {
			t.Errorf("Login(%q) err = %v, ingin ErrInvalidCredentials", tc.email, err)
		}
	}
}

func TestSessionExpires(t *testing.T) {
	svc, _ := newTestService(t, "rahasia-123")
	ctx := context.Background()
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	svc.now = func() time.Time { return now }

	token, _, err := svc.Login(ctx, "admin@example.com", "rahasia-123")
	if err != nil {
		t.Fatal(err)
	}
	now = now.Add(2 * time.Hour)
	if _, err := svc.Authenticate(ctx, token); !errors.Is(err, ErrUnauthorized) {
		t.Errorf("Authenticate kedaluwarsa err = %v, ingin ErrUnauthorized", err)
	}
}

func TestNewServiceValidatesConfig(t *testing.T) {
	hash, err := bcrypt.GenerateFromPassword([]byte("x"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	repo := newFakeSessionRepo()
	cases := []struct {
		name, email, hash string
		ttl               time.Duration
	}{
		{"email kosong", "", string(hash), time.Hour},
		{"hash kosong", "a@b.c", "", time.Hour},
		{"hash bukan bcrypt", "a@b.c", "plaintext", time.Hour},
		{"ttl nol", "a@b.c", string(hash), 0},
	}
	for _, tc := range cases {
		if _, err := NewService(tc.email, tc.hash, repo, tc.ttl); err == nil {
			t.Errorf("%s: seharusnya error", tc.name)
		}
	}
}
