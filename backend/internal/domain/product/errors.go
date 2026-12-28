package product

import (
	"errors"
	"sort"
	"strings"
)

// ErrConflict menandai pelanggaran keunikan data (mis. slug atau SKU).
var ErrConflict = errors.New("konflik data")

// ValidationError mengumpulkan pesan validasi per field.
// Error ini membungkus ErrInvalidInput agar pemetaan HTTP tetap seragam.
type ValidationError struct {
	Fields map[string]string
}

// Error merangkai pesan field secara deterministik.
func (e *ValidationError) Error() string {
	if len(e.Fields) == 0 {
		return ErrInvalidInput.Error()
	}
	keys := make([]string, 0, len(e.Fields))
	for key := range e.Fields {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	parts := make([]string, 0, len(keys))
	for _, key := range keys {
		parts = append(parts, key+": "+e.Fields[key])
	}
	return strings.Join(parts, "; ")
}

// Unwrap menghubungkan error ini dengan sentinel ErrInvalidInput.
func (e *ValidationError) Unwrap() error { return ErrInvalidInput }

// ConflictError menjelaskan field unik yang sudah dipakai.
type ConflictError struct {
	Field string
	Value string
}

// Error mengembalikan pesan konflik yang aman ditampilkan ke klien.
func (e *ConflictError) Error() string { return e.Field + " sudah dipakai" }

// Unwrap menghubungkan error ini dengan sentinel ErrConflict.
func (e *ConflictError) Unwrap() error { return ErrConflict }
