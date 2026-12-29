package admin

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"

	"github.com/reven-store/backend/internal/domain/product"
)

// MaxImageUploadBytes adalah ukuran maksimal satu file gambar produk (5 MB).
const MaxImageUploadBytes = 5 << 20

const maxImageReadBytes = MaxImageUploadBytes + 1

// ImageStore adalah port penyimpanan gambar. Implementasi lokal menulis ke
// disk; implementasi R2/S3 cukup mengunggah data ke object key dan
// mengembalikan URL publik (mis. CDN). Kredensial tidak pernah dikirim ke klien.
type ImageStore interface {
	Put(ctx context.Context, key string, data []byte, contentType string) (publicURL string, err error)
}

// UploadedImage adalah metadata gambar yang berhasil disimpan.
type UploadedImage struct {
	URL         string `json:"url"`
	ContentType string `json:"content_type"`
	Size        int    `json:"size"`
}

// MediaService memvalidasi dan menyimpan gambar produk dari admin.
type MediaService struct {
	store ImageStore
}

// NewMediaService membuat layanan media dengan adapter penyimpanan tertentu.
func NewMediaService(store ImageStore) *MediaService {
	return &MediaService{store: store}
}

// UploadImage membaca, memvalidasi tipe/ukuran, lalu menyimpan gambar.
// Tipe ditentukan dari isi file (bukan nama/Content-Type klien).
func (s *MediaService) UploadImage(ctx context.Context, r io.Reader) (UploadedImage, error) {
	if s == nil || s.store == nil {
		return UploadedImage{}, errors.New("penyimpanan media belum dikonfigurasi")
	}
	data, err := io.ReadAll(io.LimitReader(r, maxImageReadBytes))
	if err != nil {
		return UploadedImage{}, err
	}
	if len(data) == 0 {
		return UploadedImage{}, imageFieldError("file gambar kosong")
	}
	if len(data) > MaxImageUploadBytes {
		return UploadedImage{}, imageFieldError("ukuran gambar maksimal 5 MB")
	}
	contentType, ext, ok := detectImageType(data)
	if !ok {
		return UploadedImage{}, imageFieldError("format gambar harus JPG, PNG, atau WebP")
	}

	key, err := randomImageKey(ext)
	if err != nil {
		return UploadedImage{}, err
	}
	url, err := s.store.Put(ctx, key, data, contentType)
	if err != nil {
		return UploadedImage{}, err
	}
	return UploadedImage{URL: url, ContentType: contentType, Size: len(data)}, nil
}

func imageFieldError(message string) error {
	return &product.ValidationError{Fields: map[string]string{"image": message}}
}

// detectImageType memeriksa magic bytes JPG, PNG, dan WebP.
func detectImageType(data []byte) (contentType, ext string, ok bool) {
	switch {
	case len(data) >= 3 && data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF:
		return "image/jpeg", ".jpg", true
	case len(data) >= 8 && bytes.Equal(data[:8], []byte{0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A}):
		return "image/png", ".png", true
	case len(data) >= 12 && string(data[:4]) == "RIFF" && string(data[8:12]) == "WEBP":
		return "image/webp", ".webp", true
	default:
		return "", "", false
	}
}

func randomImageKey(ext string) (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b) + ext, nil
}
