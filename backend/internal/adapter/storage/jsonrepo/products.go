// Package jsonrepo mengimplementasikan port repository katalog di atas file JSON
// hasil crawl (data/catalog.json). Dipakai untuk development, demo, dan test.
package jsonrepo

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"sort"
	"strings"
	"time"

	"github.com/reven-store/backend/internal/domain/product"
)

// Repository adalah katalog read-only di memori.
type Repository struct {
	source     string
	scrapedAt  string
	products   []product.Product
	bySlug     map[string]product.Product
	categories []product.Category
}

type fileCategory struct {
	Slug        string `json:"slug"`
	Name        string `json:"name"`
	Description string `json:"description"`
}

type fileProduct struct {
	Slug           string   `json:"slug"`
	SKU            string   `json:"sku"`
	Name           string   `json:"name"`
	Description    string   `json:"description"`
	Category       string   `json:"category"`
	Categories     []string `json:"categories"`
	Price          int64    `json:"price"`
	CompareAtPrice int64    `json:"compare_at_price"`
	Currency       string   `json:"currency"`
	StockStatus    string   `json:"stock_status"`
	ImageURL       string   `json:"image_url"`
	SourceURL      string   `json:"source_url"`
	UpdatedAt      *string  `json:"updated_at"`
}

type fileCatalog struct {
	Source     string         `json:"source"`
	ScrapedAt  string         `json:"scraped_at"`
	Categories []fileCategory `json:"categories"`
	Products   []fileProduct  `json:"products"`
}

// New memuat katalog dari path dan menyiapkan index di memori.
func New(path string) (*Repository, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("baca katalog %s: %w", path, err)
	}
	var fc fileCatalog
	if err := json.Unmarshal(raw, &fc); err != nil {
		return nil, fmt.Errorf("parse katalog %s: %w", path, err)
	}
	if len(fc.Products) == 0 {
		return nil, fmt.Errorf("katalog %s tidak berisi produk", path)
	}

	names := make(map[string]string, len(fc.Categories))
	for _, c := range fc.Categories {
		names[c.Slug] = c.Name
	}

	repo := &Repository{
		source:    fc.Source,
		scrapedAt: fc.ScrapedAt,
		bySlug:    make(map[string]product.Product, len(fc.Products)),
		products:  make([]product.Product, 0, len(fc.Products)),
	}

	for _, fp := range fc.Products {
		p := convert(fp, names)
		if err := p.Validate(); err != nil {
			return nil, fmt.Errorf("produk %q tidak valid: %w", fp.Slug, err)
		}
		if _, dup := repo.bySlug[p.Slug]; dup {
			return nil, fmt.Errorf("slug duplikat: %s", p.Slug)
		}
		repo.bySlug[p.Slug] = p
		repo.products = append(repo.products, p)
	}
	sortByNewest(repo.products)

	for _, c := range fc.Categories {
		count := 0
		for _, p := range repo.products {
			if p.Category.Slug == c.Slug {
				count++
			}
			for _, ref := range p.Categories {
				if ref.Slug == c.Slug && p.Category.Slug != c.Slug {
					count++
					break
				}
			}
		}
		repo.categories = append(repo.categories, product.Category{
			Slug:         c.Slug,
			Name:         c.Name,
			Description:  c.Description,
			ProductCount: count,
		})
	}
	return repo, nil
}

func convert(fp fileProduct, names map[string]string) product.Product {
	primary := fp.Category
	if primary == "" && len(fp.Categories) > 0 {
		primary = fp.Categories[0]
	}
	refs := make([]product.CategoryRef, 0, len(fp.Categories))
	for _, slug := range fp.Categories {
		refs = append(refs, product.CategoryRef{Slug: slug, Name: names[slug]})
	}
	if len(refs) == 0 && primary != "" {
		refs = append(refs, product.CategoryRef{Slug: primary, Name: names[primary]})
	}
	status := product.StockStatus(fp.StockStatus)
	if !status.Valid() {
		status = product.StockInStock
	}
	currency := fp.Currency
	if currency == "" {
		currency = "IDR"
	}
	var updated time.Time
	if fp.UpdatedAt != nil {
		if ts, err := time.Parse(time.RFC3339, *fp.UpdatedAt); err == nil {
			updated = ts.UTC()
		}
	}
	return product.Product{
		Slug:           fp.Slug,
		SKU:            fp.SKU,
		Name:           fp.Name,
		Description:    fp.Description,
		Category:       product.CategoryRef{Slug: primary, Name: names[primary]},
		Categories:     refs,
		Price:          fp.Price,
		CompareAtPrice: fp.CompareAtPrice,
		Currency:       currency,
		StockStatus:    status,
		ImageURL:       fp.ImageURL,
		SourceURL:      fp.SourceURL,
		UpdatedAt:      updated,
	}
}

// Source mengembalikan URL situs sumber data (metadata).
func (r *Repository) Source() string { return r.source }

// ScrapedAt mengembalikan waktu crawl sumber data (metadata).
func (r *Repository) ScrapedAt() string { return r.scrapedAt }

// Len mengembalikan jumlah produk yang dimuat.
func (r *Repository) Len() int { return len(r.products) }

// List menerapkan filter, urutan, dan pagination.
func (r *Repository) List(_ context.Context, f product.Filter) ([]product.Product, int, error) {
	matched := make([]product.Product, 0, len(r.products))
	q := strings.ToLower(strings.TrimSpace(f.Query))
	for _, p := range r.products {
		if f.Category != "" && p.Category.Slug != f.Category {
			continue
		}
		if q != "" {
			hay := strings.ToLower(p.Name + " " + p.Description + " " + p.SKU)
			if !strings.Contains(hay, q) {
				continue
			}
		}
		matched = append(matched, p)
	}
	sortProducts(matched, f.Sort)

	total := len(matched)
	start := f.Offset()
	if start >= total {
		return []product.Product{}, total, nil
	}
	end := start + f.PageSize
	if f.PageSize <= 0 || end > total {
		end = total
	}
	return matched[start:end], total, nil
}

// GetBySlug mengembalikan satu produk berdasarkan slug.
func (r *Repository) GetBySlug(_ context.Context, slug string) (product.Product, error) {
	if p, ok := r.bySlug[slug]; ok {
		return p, nil
	}
	return product.Product{}, errors.Join(product.ErrNotFound, fmt.Errorf("slug %q", slug))
}

// Related mengembalikan produk lain pada kategori utama yang sama.
func (r *Repository) Related(_ context.Context, p product.Product, limit int) ([]product.Product, error) {
	if limit <= 0 {
		return []product.Product{}, nil
	}
	out := make([]product.Product, 0, limit)
	for _, other := range r.products {
		if other.Slug == p.Slug || other.Category.Slug != p.Category.Slug {
			continue
		}
		out = append(out, other)
		if len(out) == limit {
			break
		}
	}
	return out, nil
}

// Categories mengembalikan seluruh kategori (salinan).
func (r *Repository) Categories(context.Context) ([]product.Category, error) {
	out := make([]product.Category, len(r.categories))
	copy(out, r.categories)
	return out, nil
}

// All mengembalikan seluruh produk sesuai urutan default (newest).
func (r *Repository) All(context.Context) ([]product.Product, error) {
	out := make([]product.Product, len(r.products))
	copy(out, r.products)
	return out, nil
}

func sortProducts(items []product.Product, s product.Sort) {
	switch s {
	case product.SortPriceAsc:
		sort.SliceStable(items, func(i, j int) bool { return items[i].Price < items[j].Price })
	case product.SortPriceDesc:
		sort.SliceStable(items, func(i, j int) bool { return items[i].Price > items[j].Price })
	case product.SortNameAsc:
		sort.SliceStable(items, func(i, j int) bool { return items[i].Name < items[j].Name })
	default:
		sortByNewest(items)
	}
}

func sortByNewest(items []product.Product) {
	sort.SliceStable(items, func(i, j int) bool {
		a, b := items[i], items[j]
		if a.UpdatedAt.Equal(b.UpdatedAt) {
			return a.Name < b.Name
		}
		return a.UpdatedAt.After(b.UpdatedAt)
	})
}
