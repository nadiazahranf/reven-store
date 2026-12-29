// Package auth mengatur login admin berbasis kredensial environment dan sesi opaque.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/reven-store/backend/internal/domain/identity"
)

var (
	// ErrInvalidCredentials dipakai untuk email atau password yang salah.
	ErrInvalidCredentials = errors.New("kredensial tidak valid")
	// ErrUnauthorized menandai sesi tidak ada, tidak dikenal, atau kedaluwarsa.
	ErrUnauthorized = errors.New("sesi tidak valid")
)

// Service memverifikasi kredensial admin dan mengelola sesi.
type Service struct {
	email        string
	passwordHash []byte
	sessions     SessionRepository
	ttl          time.Duration
	now          func() time.Time
	random       io.Reader
}

// NewService memvalidasi konfigurasi admin dan membuat Service.
func NewService(email, passwordHash string, sessions SessionRepository, ttl time.Duration) (*Service, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" {
		return nil, fmt.Errorf("email admin kosong")
	}
	if strings.TrimSpace(passwordHash) == "" {
		return nil, fmt.Errorf("hash password admin kosong")
	}
	if _, err := bcrypt.Cost([]byte(passwordHash)); err != nil {
		return nil, fmt.Errorf("ADMIN_PASSWORD_HASH bukan hash bcrypt yang valid: %w", err)
	}
	if sessions == nil {
		return nil, fmt.Errorf("session repository kosong")
	}
	if ttl <= 0 {
		return nil, fmt.Errorf("TTL sesi harus positif")
	}
	return &Service{
		email:        email,
		passwordHash: []byte(passwordHash),
		sessions:     sessions,
		ttl:          ttl,
		now:          func() time.Time { return time.Now().UTC() },
		random:       rand.Reader,
	}, nil
}

// Login memeriksa kredensial dan mengembalikan token mentah untuk cookie.
// Token hanya disimpan di repository dalam bentuk hash SHA-256.
func (s *Service) Login(ctx context.Context, email, password string) (string, identity.Session, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	emailOK := subtle.ConstantTimeCompare([]byte(email), []byte(s.email)) == 1
	passwordErr := bcrypt.CompareHashAndPassword(s.passwordHash, []byte(password))
	if !emailOK || passwordErr != nil {
		return "", identity.Session{}, ErrInvalidCredentials
	}

	raw := make([]byte, 32)
	if _, err := io.ReadFull(s.random, raw); err != nil {
		return "", identity.Session{}, fmt.Errorf("buat token sesi: %w", err)
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	session := identity.Session{
		Email:     s.email,
		ExpiresAt: s.now().Add(s.ttl),
	}
	if err := s.sessions.Save(ctx, hashToken(token), session); err != nil {
		return "", identity.Session{}, fmt.Errorf("simpan sesi: %w", err)
	}
	return token, session, nil
}

// Authenticate memeriksa token cookie dan mengembalikan sesi aktif.
func (s *Service) Authenticate(ctx context.Context, token string) (identity.Session, error) {
	if strings.TrimSpace(token) == "" {
		return identity.Session{}, ErrUnauthorized
	}
	hash := hashToken(token)
	session, ok, err := s.sessions.Get(ctx, hash)
	if err != nil {
		return identity.Session{}, fmt.Errorf("baca sesi: %w", err)
	}
	if !ok {
		return identity.Session{}, ErrUnauthorized
	}
	if !session.ExpiresAt.After(s.now()) {
		_ = s.sessions.Delete(ctx, hash)
		return identity.Session{}, ErrUnauthorized
	}
	return session, nil
}

// Logout menghapus sesi bila tokennya ada.
func (s *Service) Logout(ctx context.Context, token string) error {
	if strings.TrimSpace(token) == "" {
		return nil
	}
	if err := s.sessions.Delete(ctx, hashToken(token)); err != nil {
		return fmt.Errorf("hapus sesi: %w", err)
	}
	return nil
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
