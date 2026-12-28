//go:build postgres

// Package postgres adalah adapter repository katalog untuk PostgreSQL.
//
// Seluruh file di package ini memakai build tag `postgres` agar build default
// tetap tanpa dependency eksternal:
//
//	go build -tags postgres -o bin/reven-api ./cmd/api
package postgres

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"

	"github.com/reven-store/backend/internal/domain/product"
)

// Repository mengimplementasikan port catalog dan admin di atas PostgreSQL.
//
// Catatan: hanya kategori utama yang dimuat per produk (field `categories` pada
// response REST berisi satu item). Bila multi-kategori dibutuhkan, tambahkan
// query agregat `json_agg` pada product_categories.
type Repository struct {
	db *sql.DB
}

const productColumns = `
	p.id, p.slug, coalesce(p.sku, ''), p.name, coalesce(p.description, ''),
	coalesce(p.specifications, ''), p.price, p.compare_at_price, p.currency, p.stock_status,
	p.status, p.is_featured, coalesce(p.image_url, ''), coalesce(p.source_url, ''),
	p.created_at, p.updated_at, c.slug, coalesce(c.name, '')`

const productFrom = `
	from products p
	join product_categories pc on pc.product_id = p.id and pc.is_primary
	join categories c on c.id = pc.category_id`

// Open membuka pool koneksi dan memastikan database bisa dijangkau.
func Open(dsn string) (*Repository, error) {
	if strings.TrimSpace(dsn) == "" {
		return nil, fmt.Errorf("DSN kosong")
	}
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(time.Hour)
	db.SetConnMaxIdleTime(5 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("ping database: %w", err)
	}
	return &Repository{db: db}, nil
}

// Close menutup pool koneksi.
func (r *Repository) Close() error { return r.db.Close() }

// List menerapkan filter, urutan, dan pagination pada produk published.
func (r *Repository) List(ctx context.Context, f product.Filter) ([]product.Product, int, error) {
	where := " where p.status = 'published'"
	args := make([]any, 0, 4)

	if f.Category != "" {
		args = append(args, f.Category)
		where += fmt.Sprintf(" and c.slug = $%d", len(args))
	}
	if f.Query != "" {
		args = append(args, "%"+strings.ToLower(f.Query)+"%")
		where += fmt.Sprintf(" and (lower(p.name) like $%d or lower(p.description) like $%d)", len(args), len(args))
	}

	var total int
	if err := r.db.QueryRowContext(ctx, "select count(*)"+productFrom+where, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("hitung produk: %w", err)
	}

	args = append(args, f.PageSize, f.Offset())
	query := "select " + productColumns + productFrom + where +
		" order by " + orderBy(f.Sort) +
		fmt.Sprintf(" limit $%d offset $%d", len(args)-1, len(args))

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("daftar produk: %w", err)
	}
	defer rows.Close()

	items, err := scanProducts(rows)
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

// GetBySlug mengambil satu produk published berdasarkan slug.
func (r *Repository) GetBySlug(ctx context.Context, slug string) (product.Product, error) {
	query := "select " + productColumns + productFrom + " where p.status = 'published' and p.slug = $1"
	rows, err := r.db.QueryContext(ctx, query, slug)
	if err != nil {
		return product.Product{}, fmt.Errorf("ambil produk: %w", err)
	}
	defer rows.Close()

	items, err := scanProducts(rows)
	if err != nil {
		return product.Product{}, err
	}
	if len(items) == 0 {
		return product.Product{}, product.ErrNotFound
	}
	return items[0], nil
}

// Related mengambil produk published lain pada kategori utama yang sama.
func (r *Repository) Related(ctx context.Context, p product.Product, limit int) ([]product.Product, error) {
	if limit <= 0 {
		return []product.Product{}, nil
	}
	query := "select " + productColumns + productFrom +
		" where p.status = 'published' and p.slug <> $1 and c.slug = $2 order by p.updated_at desc limit $3"
	rows, err := r.db.QueryContext(ctx, query, p.Slug, p.Category.Slug, limit)
	if err != nil {
		return nil, fmt.Errorf("produk terkait: %w", err)
	}
	defer rows.Close()
	return scanProducts(rows)
}

// Categories mengembalikan kategori beserta jumlah produk published.
func (r *Repository) Categories(ctx context.Context) ([]product.Category, error) {
	const query = `
		select c.slug, c.name, coalesce(c.description, ''), count(p.id)::int
		from categories c
		left join product_categories pc on pc.category_id = c.id
		left join products p on p.id = pc.product_id and p.status = 'published'
		group by c.id, c.slug, c.name, c.description, c.sort_order
		order by c.sort_order, c.name`

	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("daftar kategori: %w", err)
	}
	defer rows.Close()

	out := []product.Category{}
	for rows.Next() {
		var c product.Category
		if err := rows.Scan(&c.Slug, &c.Name, &c.Description, &c.ProductCount); err != nil {
			return nil, fmt.Errorf("scan kategori: %w", err)
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// All mengembalikan seluruh produk published (dipakai statistik/MCP).
func (r *Repository) All(ctx context.Context) ([]product.Product, error) {
	query := "select " + productColumns + productFrom + " where p.status = 'published' order by p.updated_at desc"
	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("semua produk: %w", err)
	}
	defer rows.Close()
	return scanProducts(rows)
}

func scanProducts(rows *sql.Rows) ([]product.Product, error) {
	out := []product.Product{}
	for rows.Next() {
		p, err := scanProduct(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanProduct(row rowScanner) (product.Product, error) {
	p := product.Product{}
	var category product.CategoryRef
	if err := row.Scan(
		&p.ID, &p.Slug, &p.SKU, &p.Name, &p.Description, &p.Specifications,
		&p.Price, &p.CompareAtPrice, &p.Currency, &p.StockStatus,
		&p.Status, &p.IsFeatured, &p.ImageURL, &p.SourceURL,
		&p.CreatedAt, &p.UpdatedAt, &category.Slug, &category.Name,
	); err != nil {
		return product.Product{}, fmt.Errorf("scan produk: %w", err)
	}
	p.Category = category
	p.Categories = []product.CategoryRef{category}
	if !p.StockStatus.Valid() {
		p.StockStatus = product.StockInStock
	}
	return p, nil
}

func orderBy(s product.Sort) string {
	switch s {
	case product.SortPriceAsc:
		return "p.price asc, p.name asc"
	case product.SortPriceDesc:
		return "p.price desc, p.name asc"
	case product.SortNameAsc:
		return "p.name asc"
	default:
		return "p.updated_at desc, p.name asc"
	}
}
