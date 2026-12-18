package httpapi

import (
	"context"
	"errors"
	"net/http"

	"github.com/reven-store/backend/internal/domain/product"
)

// classifyError memetakan error domain ke (code, status, message, details).
// Satu-satunya tempat pemetaan error → HTTP di seluruh aplikasi.
func classifyError(err error) (code string, status int, msg string, details map[string]any) {
	switch {
	case errors.Is(err, product.ErrNotFound):
		return "not_found", http.StatusNotFound, "produk tidak ditemukan", nil
	case errors.Is(err, product.ErrUnknownCategory):
		return "unknown_category", http.StatusBadRequest, "kategori tidak dikenal", detailOf(err)
	case errors.Is(err, product.ErrInvalidInput):
		return "invalid_request", http.StatusBadRequest, "parameter permintaan tidak valid", detailOf(err)
	case errors.Is(err, context.DeadlineExceeded):
		return "unavailable", http.StatusServiceUnavailable, "permintaan melebihi batas waktu", nil
	case errors.Is(err, context.Canceled):
		return "client_closed", 499, "permintaan dibatalkan klien", nil
	default:
		return "internal_error", http.StatusInternalServerError, "terjadi kesalahan pada server", nil
	}
}

// detailOf mengambil pesan error terdalam sebagai detail untuk klien.
// Hanya dipakai untuk error 4xx (aman, tidak membocorkan internal).
func detailOf(err error) map[string]any {
	type unwrapper interface{ Unwrap() []error }
	var joined unwrapper
	if errors.As(err, &joined) {
		children := joined.Unwrap()
		if len(children) > 0 {
			return map[string]any{"reason": children[len(children)-1].Error()}
		}
	}
	var single interface{ Unwrap() error }
	if errors.As(err, &single) {
		if child := single.Unwrap(); child != nil {
			return map[string]any{"reason": child.Error()}
		}
	}
	return nil
}

// errBadQuery membantu handler menandai parameter tidak valid.
func errBadQuery(format string) error {
	return errors.Join(product.ErrInvalidInput, errors.New(format))
}
