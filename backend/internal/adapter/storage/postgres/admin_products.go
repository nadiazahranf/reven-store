//go:build postgres

package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/reven-store/backend/internal/domain/product"
)

// ListAll mengembalikan produk semua status untuk admin.
func (r *Repository) ListAll(ctx context.Context, f product.AdminFilter) ([]product.Product, int, error) {
	where := " where 1=1"
	args := make([]any, 0, 5)
	if f.Status != "" {
		args = append(args, string(f.Status))
		where += fmt.Sprintf(" and p.status = $%d", len(args))
	}
	if f.Category != "" {
		args = append(args, f.Category)
		where += fmt.Sprintf(" and c.slug = $%d", len(args))
	}
	if f.Query != "" {
		args = append(args, "%"+strings.ToLower(strings.TrimSpace(f.Query))+"%")
		n := len(args)
		where += fmt.Sprintf(
			" and (lower(p.name) like $%d or lower(coalesce(p.sku, '')) like $%d or lower(p.slug) like $%d or lower(coalesce(p.description, '')) like $%d)",
			n, n, n, n,
		)
	}

	var total int
	if err := r.db.QueryRowContext(ctx, "select count(*)"+productFrom+where, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("hitung produk admin: %w", err)
	}

	args = append(args, f.PageSize, f.Offset())
	query := "select " + productColumns + productFrom + where +
		" order by p.updated_at desc, p.id desc" +
		fmt.Sprintf(" limit $%d offset $%d", len(args)-1, len(args))
	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("daftar produk admin: %w", err)
	}
	defer rows.Close()
	items, err := scanProducts(rows)
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

// GetByID mengambil produk berdasarkan ID tanpa memandang status.
func (r *Repository) GetByID(ctx context.Context, id int64) (product.Product, error) {
	return getProductByID(ctx, r.db, id)
}

// Create menyimpan produk baru beserta kategori utama dan gambar utamanya.
func (r *Repository) Create(ctx context.Context, p product.Product) (product.Product, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return product.Product{}, fmt.Errorf("mulai transaksi buat produk: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	var id int64
	err = tx.QueryRowContext(ctx, `
		insert into products
			(slug, sku, name, description, specifications, price, compare_at_price, currency,
			 stock_status, status, is_featured, image_url, source_url)
		values ($1, nullif($2, ''), $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
		returning id`,
		p.Slug, p.SKU, p.Name, p.Description, p.Specifications, p.Price, p.CompareAtPrice, p.Currency,
		string(p.StockStatus), string(p.Status), p.IsFeatured, p.ImageURL, p.SourceURL,
	).Scan(&id)
	if err != nil {
		return product.Product{}, mapProductWriteError(err, p)
	}
	if err := syncProductRelations(ctx, tx, id, p); err != nil {
		return product.Product{}, err
	}
	out, err := getProductByID(ctx, tx, id)
	if err != nil {
		return product.Product{}, err
	}
	if err := tx.Commit(); err != nil {
		return product.Product{}, fmt.Errorf("commit buat produk: %w", err)
	}
	return out, nil
}

// Update mengganti field produk yang dapat diedit beserta relasi utamanya.
func (r *Repository) Update(ctx context.Context, p product.Product) (product.Product, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return product.Product{}, fmt.Errorf("mulai transaksi ubah produk: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	res, err := tx.ExecContext(ctx, `
		update products set
			slug = $2, sku = nullif($3, ''), name = $4, description = $5, specifications = $6,
			price = $7, compare_at_price = $8, currency = $9, stock_status = $10,
			status = $11, is_featured = $12, image_url = $13, source_url = $14
		where id = $1`,
		p.ID, p.Slug, p.SKU, p.Name, p.Description, p.Specifications, p.Price, p.CompareAtPrice,
		p.Currency, string(p.StockStatus), string(p.Status), p.IsFeatured,
		p.ImageURL, p.SourceURL,
	)
	if err != nil {
		return product.Product{}, mapProductWriteError(err, p)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return product.Product{}, fmt.Errorf("cek produk diubah: %w", err)
	}
	if affected == 0 {
		return product.Product{}, product.ErrNotFound
	}
	if err := syncProductRelations(ctx, tx, p.ID, p); err != nil {
		return product.Product{}, err
	}
	out, err := getProductByID(ctx, tx, p.ID)
	if err != nil {
		return product.Product{}, err
	}
	if err := tx.Commit(); err != nil {
		return product.Product{}, fmt.Errorf("commit ubah produk: %w", err)
	}
	return out, nil
}

// Archive melakukan soft delete dengan status archived secara idempoten.
func (r *Repository) Archive(ctx context.Context, id int64) (product.Product, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return product.Product{}, fmt.Errorf("mulai transaksi arsip produk: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	var existingID int64
	if err := tx.QueryRowContext(ctx, "select id from products where id = $1 for update", id).Scan(&existingID); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return product.Product{}, product.ErrNotFound
		}
		return product.Product{}, fmt.Errorf("kunci produk: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		"update products set status = 'archived' where id = $1 and status <> 'archived'", id); err != nil {
		return product.Product{}, fmt.Errorf("arsipkan produk: %w", err)
	}
	out, err := getProductByID(ctx, tx, id)
	if err != nil {
		return product.Product{}, err
	}
	if err := tx.Commit(); err != nil {
		return product.Product{}, fmt.Errorf("commit arsip produk: %w", err)
	}
	return out, nil
}

// Delete menghapus produk secara permanen beserta relasi yang bergantung padanya.
func (r *Repository) Delete(ctx context.Context, id int64) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("mulai transaksi hapus produk: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	res, err := tx.ExecContext(ctx, "delete from products where id = $1", id)
	if err != nil {
		return fmt.Errorf("hapus produk: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("cek produk dihapus: %w", err)
	}
	if affected == 0 {
		return errors.Join(product.ErrNotFound, fmt.Errorf("id %d", id))
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit hapus produk: %w", err)
	}
	return nil
}

type queryRower interface {
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

func getProductByID(ctx context.Context, q queryRower, id int64) (product.Product, error) {
	query := "select " + productColumns + productFrom + " where p.id = $1"
	p, err := scanProduct(q.QueryRowContext(ctx, query, id))
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return product.Product{}, errors.Join(product.ErrNotFound, fmt.Errorf("id %d", id))
		}
		return product.Product{}, err
	}
	return p, nil
}

func syncProductRelations(ctx context.Context, tx *sql.Tx, productID int64, p product.Product) error {
	if _, err := tx.ExecContext(ctx, "delete from product_categories where product_id = $1", productID); err != nil {
		return fmt.Errorf("hapus kategori produk: %w", err)
	}
	res, err := tx.ExecContext(ctx, `
		insert into product_categories (product_id, category_id, is_primary)
		select $1, c.id, true from categories c where c.slug = $2`, productID, p.Category.Slug)
	if err != nil {
		return fmt.Errorf("simpan kategori produk: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("cek kategori produk: %w", err)
	}
	if affected == 0 {
		return errors.Join(product.ErrUnknownCategory, fmt.Errorf("%s", p.Category.Slug))
	}

	if _, err := tx.ExecContext(ctx, "delete from product_images where product_id = $1", productID); err != nil {
		return fmt.Errorf("hapus gambar produk: %w", err)
	}
	if p.ImageURL != "" {
		if _, err := tx.ExecContext(ctx, `
			insert into product_images (product_id, url, alt, sort_order)
			values ($1, $2, $3, 0)`, productID, p.ImageURL, p.Name); err != nil {
			return fmt.Errorf("simpan gambar produk: %w", err)
		}
	}
	return nil
}

func mapProductWriteError(err error, p product.Product) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		switch {
		case strings.Contains(pgErr.ConstraintName, "slug"):
			return &product.ConflictError{Field: "slug", Value: p.Slug}
		case strings.Contains(pgErr.ConstraintName, "sku"):
			return &product.ConflictError{Field: "sku", Value: p.SKU}
		default:
			return &product.ConflictError{Field: "data"}
		}
	}
	return fmt.Errorf("tulis produk: %w", err)
}
