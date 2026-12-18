// Package logging menyediakan logger terstruktur (slog) dengan format sesuai environment.
package logging

import (
	"io"
	"log/slog"
)

// New membuat logger: JSON untuk production, teks untuk development.
func New(w io.Writer, level slog.Level, production bool) *slog.Logger {
	opts := &slog.HandlerOptions{Level: level}
	if production {
		return slog.New(slog.NewJSONHandler(w, opts))
	}
	return slog.New(slog.NewTextHandler(w, opts))
}
