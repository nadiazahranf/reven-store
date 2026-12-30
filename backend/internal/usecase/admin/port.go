package admin

import (
	"context"

	"github.com/reven-store/backend/internal/domain/product"
)

// ProductRepository adalah port tulis/baca admin yang diimplementasikan storage.
type ProductRepository interface {
	ListAll(ctx context.Context, f product.AdminFilter) ([]product.Product, int, error)
	GetByID(ctx context.Context, id int64) (product.Product, error)
	Create(ctx context.Context, p product.Product) (product.Product, error)
	Update(ctx context.Context, p product.Product) (product.Product, error)
	Archive(ctx context.Context, id int64) (product.Product, error)
	Delete(ctx context.Context, id int64) error
	Categories(ctx context.Context) ([]product.Category, error)
}
