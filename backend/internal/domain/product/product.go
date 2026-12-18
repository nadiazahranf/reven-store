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
//   - Slug tidak kosong dan sudah dinormalisasi.
//   - Price >= 0; CompareAtPrice == 0 atau > Price.
//   - StockStatus selalu salah satu nilai yang valid.
type Product struct {
	Slug           string
	SKU            string
	Name           string
	Description    string
	Category       CategoryRef
	Categories     []CategoryRef
	Price          int64
	CompareAtPrice int64
	Currency       string
	StockStatus    StockStatus
	IsFeatured     bool
	ImageURL       string
	SourceURL      string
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
	if p.Slug == "" {
		return errors.Join(ErrInvalidInput, errors.New("slug wajib diisi"))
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
	return nil
}
