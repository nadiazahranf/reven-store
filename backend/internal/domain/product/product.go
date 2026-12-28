// Package product berisi entity dan aturan bisnis inti katalog.
// Package ini tidak boleh mengimpor apa pun dari proyek ini (lihat docs/01 §3.1).
package product

import (
	"errors"
	"time"
)

// Sentinel error domain. Pemetaan ke HTTP hanya dilakukan di adapter/httpapi.
var (
	ErrNotFound        = errors.New("produk tidak ditemukan")
	ErrInvalidInput    = errors.New("input tidak valid")
	ErrUnknownCategory = errors.New("kategori tidak dikenal")
)

// ValidSlug memeriksa format slug: huruf kecil, angka, dan tanda hubung tunggal.
func ValidSlug(slug string) bool {
	if slug == "" || len(slug) > 120 {
		return false
	}
	prevDash := true
	for _, r := range slug {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			prevDash = false
		case r == '-':
			if prevDash {
				return false
			}
			prevDash = true
		default:
			return false
		}
	}
	return !prevDash
}

// StockStatus adalah status ketersediaan yang ditampilkan ke publik.
// Nilainya diputuskan manual (admin/POS), bukan hasil scraping.
type StockStatus string

const (
	StockInStock    StockStatus = "in_stock"
	StockOutOfStock StockStatus = "out_of_stock"
	StockPreorder   StockStatus = "preorder"
)

// Valid melaporkan apakah status stok termasuk nilai yang diizinkan.
func (s StockStatus) Valid() bool {
	switch s {
	case StockInStock, StockOutOfStock, StockPreorder:
		return true
	default:
		return false
	}
}

// CategoryRef adalah referensi ringan ke kategori (untuk response & breadcrumb).
type CategoryRef struct {
	Slug string
	Name string
}

// Product adalah aggregate utama katalog.
//
// Invariant:
//   - Slug tidak kosong, valid, dan sudah dinormalisasi.
//   - Name dan kategori utama terisi.
//   - Price >= 0; CompareAtPrice == 0 atau > Price.
//   - StockStatus dan Status selalu salah satu nilai yang valid.
type Product struct {
	ID             int64
	Slug           string
	SKU            string
	Name           string
	Description    string
	Specifications string
	Category       CategoryRef
	Categories     []CategoryRef
	Price          int64
	CompareAtPrice int64
	Currency       string
	StockStatus    StockStatus
	Status         Status
	IsFeatured     bool
	ImageURL       string
	SourceURL      string
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

// DiscountPercent menghitung persentase diskon dari harga coret.
// Mengembalikan 0 bila tidak ada diskon valid.
func (p Product) DiscountPercent() int {
	return DiscountPercent(p.Price, p.CompareAtPrice)
}

// OnSale melaporkan apakah produk sedang diskon.
func (p Product) OnSale() bool {
	return p.CompareAtPrice > p.Price && p.Price > 0
}

// Validate memeriksa invariant produk. Dipakai saat seeding/migrasi data.
func (p Product) Validate() error {
	if !ValidSlug(p.Slug) {
		return errors.Join(ErrInvalidInput, errors.New("slug tidak valid"))
	}
	if p.Name == "" {
		return errors.Join(ErrInvalidInput, errors.New("nama wajib diisi"))
	}
	if p.Category.Slug == "" {
		return errors.Join(ErrInvalidInput, errors.New("kategori wajib diisi"))
	}
	if p.Price < 0 {
		return errors.Join(ErrInvalidInput, errors.New("harga tidak boleh negatif"))
	}
	if p.CompareAtPrice != 0 && p.CompareAtPrice <= p.Price {
		return errors.Join(ErrInvalidInput, errors.New("harga coret harus lebih besar dari harga jual"))
	}
	if !p.StockStatus.Valid() {
		return errors.Join(ErrInvalidInput, errors.New("status stok tidak dikenal"))
	}
	if !p.Status.Valid() {
		return errors.Join(ErrInvalidInput, errors.New("status produk tidak dikenal"))
	}
	return nil
}
