package httpapi

import (
	"context"
	"errors"
	"net/http"

	"github.com/reven-store/backend/internal/domain/product"
	"github.com/reven-store/backend/internal/usecase/auth"
)

var errPayloadTooLarge = errors.New("ukuran body melebihi batas")

// classifyError memetakan error domain ke (code, status, message, details).
// Satu-satunya tempat pemetaan error → HTTP di seluruh aplikasi.
func classifyError(err error) (code string, status int, msg string, details map[string]any) {
	var ve *product.ValidationError
	if errors.As(err, &ve) {
		return "invalid_request", http.StatusBadRequest, "input tidak valid", map[string]any{"fields": ve.Fields}
	}
	var ce *product.ConflictError
	if errors.As(err, &ce) {
		details := map[string]any{"field": ce.Field}
		if ce.Value != "" {
			details["value"] = ce.Value
		}
		return "conflict", http.StatusConflict, ce.Error(), details
	}
	switch {
	case errors.Is(err, errPayloadTooLarge):
		return "payload_too_large", http.StatusRequestEntityTooLarge, "ukuran body terlalu besar", nil
	case errors.Is(err, product.ErrNotFound):
		return "not_found", http.StatusNotFound, "produk tidak ditemukan", nil
	case errors.Is(err, product.ErrUnknownCategory):
		return "unknown_category", http.StatusBadRequest, "kategori tidak dikenal", detailOf(err)
	case errors.Is(err, product.ErrConflict):
		return "conflict", http.StatusConflict, "data sudah dipakai", detailOf(err)
	case errors.Is(err, product.ErrInvalidInput):
		return "invalid_request", http.StatusBadRequest, "parameter permintaan tidak valid", detailOf(err)
	case errors.Is(err, auth.ErrInvalidCredentials):
		return "invalid_credentials", http.StatusUnauthorized, "email atau password salah", nil
	case errors.Is(err, auth.ErrUnauthorized):
		return "unauthorized", http.StatusUnauthorized, "sesi tidak valid atau sudah berakhir", nil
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
