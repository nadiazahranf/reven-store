package httpapi

import (
	"errors"
	"io"
	"net/http"

	"github.com/reven-store/backend/internal/domain/product"
	adminuc "github.com/reven-store/backend/internal/usecase/admin"
)

// uploadLimitBody memberi ruang untuk boundary/header multipart di atas batas file.
const uploadLimitBody = adminuc.MaxImageUploadBytes + (1 << 20)

// uploadImage menangani POST /api/admin/uploads/image (multipart field "image").
func (a *adminAPI) uploadImage(w http.ResponseWriter, r *http.Request) {
	if a.media == nil {
		writeAdminError(w, r, http.StatusServiceUnavailable, "admin_disabled",
			"fitur admin belum dikonfigurasi")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, uploadLimitBody)
	reader, err := r.MultipartReader()
	if err != nil {
		writeError(w, r, a.log, &product.ValidationError{Fields: map[string]string{
			"image": "gunakan multipart/form-data dengan field image",
		}})
		return
	}

	var uploaded adminuc.UploadedImage
	found := false
	for {
		part, err := reader.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			if tooLargeBody(err) {
				writeAdminError(w, r, http.StatusRequestEntityTooLarge, "payload_too_large",
					"ukuran gambar maksimal 5 MB")
				return
			}
			writeError(w, r, a.log, errors.Join(product.ErrInvalidInput, errors.New("body multipart tidak valid")))
			return
		}
		if part.FormName() != "image" {
			_ = part.Close()
			continue
		}
		if found {
			_ = part.Close()
			writeError(w, r, a.log, &product.ValidationError{Fields: map[string]string{
				"image": "hanya satu gambar yang dapat diunggah",
			}})
			return
		}
		found = true
		result, uploadErr := a.media.UploadImage(r.Context(), part)
		_ = part.Close()
		if uploadErr != nil {
			if tooLargeBody(uploadErr) {
				writeAdminError(w, r, http.StatusRequestEntityTooLarge, "payload_too_large",
					"ukuran gambar maksimal 5 MB")
				return
			}
			writeError(w, r, a.log, uploadErr)
			return
		}
		uploaded = result
	}

	if !found {
		writeError(w, r, a.log, &product.ValidationError{Fields: map[string]string{
			"image": "pilih file gambar yang akan diunggah",
		}})
		return
	}
	writeJSON(w, http.StatusCreated, dataEnvelope{Data: uploaded})
}

func tooLargeBody(err error) bool {
	var maxErr *http.MaxBytesError
	return errors.As(err, &maxErr)
}
