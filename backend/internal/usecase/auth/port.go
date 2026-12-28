package auth

import (
	"context"

	"github.com/reven-store/backend/internal/domain/identity"
)

// SessionRepository menyimpan sesi berdasarkan hash token (bukan token mentah).
type SessionRepository interface {
	Save(ctx context.Context, tokenHash string, session identity.Session) error
	Get(ctx context.Context, tokenHash string) (identity.Session, bool, error)
	Delete(ctx context.Context, tokenHash string) error
}
