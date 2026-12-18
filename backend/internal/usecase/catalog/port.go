package catalog

import (
	"context"

	"github.com/reven-store/backend/internal/domain/product"
)

// ProductRepository adalah port yang dibutuhkan usecase.
// Implementasinya ada di adapter/storage (json maupun postgres).
type ProductRepository interface {
	// List mengembalikan produk sesuai filter beserta total baris (tanpa pagination).
	List(ctx context.Context, f product.Filter) ([]product.Product, int, error)
	// GetBySlug mengembalikan satu produk; product.ErrNotFound bila tidak ada.
	GetBySlug(ctx context.Context, slug string) (product.Product, error)
	// Related mengembalikan produk lain pada kategori yang sama.
	Related(ctx context.Context, p product.Product, limit int) ([]product.Product, error)
	// Categories mengembalikan kategori beserta jumlah produknya.
	Categories(ctx context.Context) ([]product.Category, error)
	// All mengembalikan seluruh produk aktif (dipakai statistik & MCP).
	All(ctx context.Context) ([]product.Product, error)
}
