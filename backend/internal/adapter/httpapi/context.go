package httpapi

import (
	"context"
	"log/slog"
)

type ctxKey string

const requestIDKey ctxKey = "request_id"

// requestIDFrom mengambil request id dari context (string kosong bila tidak ada).
func requestIDFrom(ctx context.Context) string {
	if v, ok := ctx.Value(requestIDKey).(string); ok {
		return v
	}
	return ""
}

// loggerFor mengembalikan logger dengan field request_id.
func loggerFor(base *slog.Logger, ctx context.Context) *slog.Logger {
	if base == nil {
		base = slog.Default()
	}
	if id := requestIDFrom(ctx); id != "" {
		return base.With("request_id", id)
	}
	return base
}
