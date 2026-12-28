// Package memory menyediakan adapter in-memory untuk kebutuhan lokal/satu instance.
package memory

import (
	"context"
	"sync"

	"github.com/reven-store/backend/internal/domain/identity"
)

// SessionRepository menyimpan sesi admin di memori proses.
type SessionRepository struct {
	mu       sync.Mutex
	sessions map[string]identity.Session
}

// NewSessionRepository membuat penyimpanan sesi kosong.
func NewSessionRepository() *SessionRepository {
	return &SessionRepository{sessions: make(map[string]identity.Session)}
}

// Save menyimpan atau mengganti sesi untuk hash token tertentu.
func (r *SessionRepository) Save(_ context.Context, tokenHash string, session identity.Session) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.sessions[tokenHash] = session
	return nil
}

// Get mengambil sesi berdasarkan hash token.
func (r *SessionRepository) Get(_ context.Context, tokenHash string) (identity.Session, bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	session, ok := r.sessions[tokenHash]
	return session, ok, nil
}

// Delete menghapus sesi; token yang tidak ada tidak dianggap error.
func (r *SessionRepository) Delete(_ context.Context, tokenHash string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	delete(r.sessions, tokenHash)
	return nil
}
