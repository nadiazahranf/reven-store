// Package localmedia menyimpan gambar produk di disk lokal dan menyajikannya
// lewat endpoint /uploads/{name}. Untuk produksi, implementasi admin.ImageStore
// dapat diganti adapter Cloudflare R2/S3 tanpa mengubah handler atau frontend.
package localmedia

import (
	"context"
	"encoding/hex"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

const defaultPublicBase = "/uploads"

// Store adalah adapter ImageStore berbasis filesystem lokal.
type Store struct {
	dir        string
	publicBase string
}

// New menyiapkan direktori upload dan mengembalikan store lokal.
// publicBase kosong berarti URL relatif "/uploads"; isi dengan URL publik
// seperti "https://cdn.example.com/uploads" bila file dilayani CDN.
func New(dir, publicBase string) (*Store, error) {
	dir = strings.TrimSpace(dir)
	if dir == "" {
		return nil, fmt.Errorf("direktori upload kosong")
	}
	abs, err := filepath.Abs(dir)
	if err != nil {
		return nil, fmt.Errorf("resolve direktori upload: %w", err)
	}
	if err := os.MkdirAll(abs, 0o755); err != nil {
		return nil, fmt.Errorf("siapkan direktori upload: %w", err)
	}
	base := strings.TrimSpace(publicBase)
	if base == "" {
		base = defaultPublicBase
	}
	base = strings.TrimRight(base, "/")
	return &Store{dir: abs, publicBase: base}, nil
}

// Dir mengembalikan path absolut direktori upload.
func (s *Store) Dir() string { return s.dir }

// Put menulis file secara atomik dengan key yang aman lalu mengembalikan URL publik.
func (s *Store) Put(ctx context.Context, key string, data []byte, _ string) (string, error) {
	if err := ctx.Err(); err != nil {
		return "", err
	}
	if !validObjectName(key) {
		return "", fmt.Errorf("nama objek upload tidak valid")
	}
	tmp, err := os.CreateTemp(s.dir, ".upload-*")
	if err != nil {
		return "", fmt.Errorf("buat file sementara: %w", err)
	}
	tmpName := tmp.Name()
	cleanup := func() {
		_ = tmp.Close()
		_ = os.Remove(tmpName)
	}
	if err := tmp.Chmod(0o644); err != nil {
		cleanup()
		return "", fmt.Errorf("atur izin file upload: %w", err)
	}
	if _, err := tmp.Write(data); err != nil {
		cleanup()
		return "", fmt.Errorf("tulis file upload: %w", err)
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpName)
		return "", fmt.Errorf("tutup file upload: %w", err)
	}
	target := filepath.Join(s.dir, key)
	if err := os.Rename(tmpName, target); err != nil {
		_ = os.Remove(tmpName)
		return "", fmt.Errorf("simpan file upload: %w", err)
	}
	return s.publicBase + "/" + key, nil
}

// FileHandler melayani GET/HEAD /uploads/{name} dari direktori upload.
// Hanya nama objek hasil generate server yang diterima.
func (s *Store) FileHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := r.PathValue("name")
		if !validObjectName(name) {
			http.NotFound(w, r)
			return
		}
		f, err := os.Open(filepath.Join(s.dir, name))
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer f.Close()
		info, err := f.Stat()
		if err != nil || info.IsDir() {
			http.NotFound(w, r)
			return
		}
		switch filepath.Ext(name) {
		case ".jpg":
			w.Header().Set("Content-Type", "image/jpeg")
		case ".png":
			w.Header().Set("Content-Type", "image/png")
		case ".webp":
			w.Header().Set("Content-Type", "image/webp")
		}
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		http.ServeContent(w, r, name, info.ModTime(), f)
	})
}

// validObjectName menerima 32 karakter hex + ekstensi gambar yang didukung.
func validObjectName(name string) bool {
	if name == "" || strings.ContainsAny(name, `/\`) || name != filepath.Base(name) {
		return false
	}
	var ext string
	switch {
	case strings.HasSuffix(name, ".jpg"):
		ext = ".jpg"
	case strings.HasSuffix(name, ".png"):
		ext = ".png"
	case strings.HasSuffix(name, ".webp"):
		ext = ".webp"
	default:
		return false
	}
	stem := strings.TrimSuffix(name, ext)
	if len(stem) != 32 {
		return false
	}
	_, err := hex.DecodeString(stem)
	return err == nil
}
