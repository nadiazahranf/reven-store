// Package catalog berisi aturan bisnis katalog: normalisasi filter, validasi
// kategori, pagination, dan pengambilan produk terkait.
package catalog

import (
	"context"
	"errors"
	"strings"
	"unicode/utf8"

	"github.com/reven-store/backend/internal/domain/product"
)

const (
	// relatedLimit adalah jumlah maksimum produk terkait pada detail produk.
	relatedLimit = 4
	// minQueryLen adalah panjang minimum kata kunci pencarian.
	minQueryLen = 2
)

// Service mengoordinasikan repository untuk kebutuhan katalog.
// Service tidak tahu HTTP, SQL, maupun MCP.
type Service struct {
	repo ProductRepository
}

// NewService membuat Service dengan repository tertentu.
func NewService(repo ProductRepository) *Service {
	return &Service{repo: repo}
}

// ListProducts mengembalikan produk sesuai filter dan metadata pagination.
func (s *Service) ListProducts(ctx context.Context, f product.Filter) ([]product.Product, product.Page, error) {
	f, err := s.normalize(ctx, f)
	if err != nil {
		return nil, product.Page{}, err
	}
	items, total, err := s.repo.List(ctx, f)
	if err != nil {
		return nil, product.Page{}, err
	}
	if items == nil {
		items = []product.Product{}
	}
	return items, product.NewPage(f.Page, f.PageSize, total), nil
}

// GetProduct mengembalikan satu produk beserta produk terkait.
func (s *Service) GetProduct(ctx context.Context, slug string) (product.Product, []product.Product, error) {
	slug = strings.TrimSpace(slug)
	if slug == "" {
		return product.Product{}, nil, errors.Join(product.ErrInvalidInput, errors.New("slug wajib diisi"))
	}
	p, err := s.repo.GetBySlug(ctx, slug)
	if err != nil {
		return product.Product{}, nil, err
	}
	related, err := s.repo.Related(ctx, p, relatedLimit)
	if err != nil {
		return p, nil, err
	}
	if related == nil {
		related = []product.Product{}
	}
	return p, related, nil
}

// Categories mengembalikan seluruh kategori.
func (s *Service) Categories(ctx context.Context) ([]product.Category, error) {
	cats, err := s.repo.Categories(ctx)
	if err != nil {
		return nil, err
	}
	if cats == nil {
		cats = []product.Category{}
	}
	return cats, nil
}

// AllProducts mengembalikan seluruh produk (dipakai resource MCP).
func (s *Service) AllProducts(ctx context.Context) ([]product.Product, error) {
	items, err := s.repo.All(ctx)
	if err != nil {
		return nil, err
	}
	if items == nil {
		items = []product.Product{}
	}
	return items, nil
}

// PriceRange adalah rentang harga dalam satu kategori.
type PriceRange struct {
	Min int64
	Max int64
}

// Stats adalah ringkasan katalog yang dipakai MCP server.
type Stats struct {
	Total           int
	Discounted      int
	OutOfStock      int
	MissingImage    int
	PriceMin        int64
	PriceMax        int64
	PriceAvg        int64
	ByCategory      map[string]int
	RangeByCategory map[string]PriceRange
}

// Stats menghitung ringkasan katalog dari seluruh produk.
func (s *Service) Stats(ctx context.Context) (Stats, error) {
	all, err := s.repo.All(ctx)
	if err != nil {
		return Stats{}, err
	}
	st := Stats{
		Total:           len(all),
		ByCategory:      make(map[string]int, len(all)),
		RangeByCategory: make(map[string]PriceRange, len(all)),
	}
	var sum int64
	for _, p := range all {
		if p.OnSale() {
			st.Discounted++
		}
		if p.StockStatus == product.StockOutOfStock {
			st.OutOfStock++
		}
		if p.ImageURL == "" {
			st.MissingImage++
		}
		if p.Price > 0 {
			if st.PriceMin == 0 || p.Price < st.PriceMin {
				st.PriceMin = p.Price
			}
			if p.Price > st.PriceMax {
				st.PriceMax = p.Price
			}
			sum += p.Price

			slug := p.Category.Slug
			r, ok := st.RangeByCategory[slug]
			if !ok || p.Price < r.Min {
				r.Min = p.Price
			}
			if p.Price > r.Max {
				r.Max = p.Price
			}
			st.RangeByCategory[slug] = r
		}
		st.ByCategory[p.Category.Slug]++
	}
	if st.Total > 0 {
		st.PriceAvg = sum / int64(st.Total)
	}
	return st, nil
}

// normalize menerapkan default, batas, dan validasi bisnis pada filter.
func (s *Service) normalize(ctx context.Context, f product.Filter) (product.Filter, error) {
	sort, ok := product.SortFrom(string(f.Sort))
	if !ok {
		return f, errors.Join(product.ErrInvalidInput, errors.New("nilai sort tidak dikenal"))
	}
	f.Sort = sort

	f.Query = strings.TrimSpace(f.Query)
	if f.Query != "" && utf8.RuneCountInString(f.Query) < minQueryLen {
		return f, errors.Join(product.ErrInvalidInput, errors.New("kata kunci minimal 2 karakter"))
	}

	f.Category = strings.TrimSpace(strings.ToLower(f.Category))
	if f.Category != "" {
		cats, err := s.repo.Categories(ctx)
		if err != nil {
			return f, err
		}
		found := false
		for _, c := range cats {
			if c.Slug == f.Category {
				found = true
				break
			}
		}
		if !found {
			return f, errors.Join(product.ErrUnknownCategory, errors.New(f.Category))
		}
	}

	if f.Page < 1 {
		f.Page = 1
	}
	switch {
	case f.PageSize <= 0:
		f.PageSize = product.DefaultPageSize
	case f.PageSize > product.MaxPageSize:
		f.PageSize = product.MaxPageSize
	}
	return f, nil
}
