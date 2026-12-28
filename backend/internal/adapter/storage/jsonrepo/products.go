// Package jsonrepo mengimplementasikan port katalog di atas file JSON.
// Mode baca-saja dipakai MCP; mode writable (Open) dipakai API lokal dengan
// store terpisah agar data/catalog.json hasil crawl tidak berubah.
package jsonrepo

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/reven-store/backend/internal/domain/product"
)

var errReadOnly = errors.New("repository json bersifat baca-saja")

// Repository adalah katalog JSON di memori yang dimuat dari file.
type Repository struct {
	mu           sync.RWMutex
	source       string
	scrapedAt    string
	storePath    string
	writable     bool
	now          func() time.Time
	nextID       int64
	products     []product.Product
	byID         map[int64]product.Product
	bySlug       map[string]product.Product
	categoryDefs []product.Category
}

type fileCategory struct {
	Slug        string `json:"slug"`
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
}

type fileProduct struct {
	ID             json.RawMessage `json:"id,omitempty"`
	Slug           string          `json:"slug"`
	SKU            string          `json:"sku"`
	Name           string          `json:"name"`
	Description    string          `json:"description"`
	Specifications string          `json:"specifications,omitempty"`
	Category       string          `json:"category"`
	Categories     []string        `json:"categories"`
	Price          int64           `json:"price"`
	CompareAtPrice int64           `json:"compare_at_price"`
	Currency       string          `json:"currency"`
	StockStatus    string          `json:"stock_status"`
	Status         string          `json:"status,omitempty"`
	IsFeatured     bool            `json:"is_featured,omitempty"`
	ImageURL       string          `json:"image_url"`
	SourceURL      string          `json:"source_url"`
	CreatedAt      *string         `json:"created_at,omitempty"`
	UpdatedAt      *string         `json:"updated_at,omitempty"`
}

type fileCatalog struct {
	Source     string         `json:"source"`
	ScrapedAt  string         `json:"scraped_at"`
	Categories []fileCategory `json:"categories"`
	Products   []fileProduct  `json:"products"`
}

// New memuat katalog baca-saja dari path (dipakai MCP dan test).
func New(path string) (*Repository, error) {
	return load(path, "", false)
}

// Open memuat store JSON writable. Bila store belum ada, isi seed disalin sekali
// ke storePath; setelah itu storePath menjadi sumber data tanpa membaca seed lagi.
func Open(seedPath, storePath string) (*Repository, error) {
	storePath = strings.TrimSpace(storePath)
	if storePath == "" {
		return nil, fmt.Errorf("path store json kosong")
	}
	if absSeed, err := filepath.Abs(seedPath); err == nil {
		if absStore, err := filepath.Abs(storePath); err == nil && absSeed == absStore {
			return nil, fmt.Errorf("store json tidak boleh sama dengan CATALOG_PATH")
		}
	}
	if _, err := os.Stat(storePath); err == nil {
		repo, loadErr := load(storePath, storePath, true)
		if loadErr != nil {
			return nil, fmt.Errorf("muat store json %s: %w", storePath, loadErr)
		}
		return repo, nil
	} else if !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("cek store json %s: %w", storePath, err)
	}

	repo, err := load(seedPath, storePath, true)
	if err != nil {
		return nil, fmt.Errorf("muat seed json %s: %w", seedPath, err)
	}
	if err := os.MkdirAll(filepath.Dir(storePath), 0o755); err != nil {
		return nil, fmt.Errorf("buat folder store json: %w", err)
	}
	repo.mu.Lock()
	defer repo.mu.Unlock()
	if err := repo.persistLocked(); err != nil {
		return nil, fmt.Errorf("tulis store json awal: %w", err)
	}
	return repo, nil
}

func load(path, storePath string, writable bool) (*Repository, error) {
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
	defs := make([]product.Category, 0, len(fc.Categories))
	for _, c := range fc.Categories {
		if c.Slug == "" {
			return nil, fmt.Errorf("kategori tanpa slug di %s", path)
		}
		if _, dup := names[c.Slug]; dup {
			return nil, fmt.Errorf("kategori duplikat: %s", c.Slug)
		}
		names[c.Slug] = c.Name
		defs = append(defs, product.Category{Slug: c.Slug, Name: c.Name, Description: c.Description})
	}

	now := time.Now().UTC()
	items := make([]product.Product, 0, len(fc.Products))
	usedIDs := make(map[int64]bool, len(fc.Products))
	var maxID int64
	for _, fp := range fc.Products {
		p, convErr := convert(fp, names, now)
		if convErr != nil {
			return nil, fmt.Errorf("produk %q: %w", fp.Slug, convErr)
		}
		if p.ID > 0 {
			if usedIDs[p.ID] {
				return nil, fmt.Errorf("id produk duplikat: %d", p.ID)
			}
			usedIDs[p.ID] = true
			if p.ID > maxID {
				maxID = p.ID
			}
		}
		items = append(items, p)
	}
	for i := range items {
		if items[i].ID == 0 {
			maxID++
			items[i].ID = maxID
			usedIDs[maxID] = true
		}
	}

	repo := &Repository{
		source:       fc.Source,
		scrapedAt:    fc.ScrapedAt,
		storePath:    storePath,
		writable:     writable,
		nextID:       maxID + 1,
		products:     make([]product.Product, 0, len(items)),
		byID:         make(map[int64]product.Product, len(items)),
		bySlug:       make(map[string]product.Product, len(items)),
		categoryDefs: defs,
	}
	for _, p := range items {
		if err := p.Validate(); err != nil {
			return nil, fmt.Errorf("produk %q tidak valid: %w", p.Slug, err)
		}
		if _, dup := repo.bySlug[p.Slug]; dup {
			return nil, fmt.Errorf("slug duplikat: %s", p.Slug)
		}
		repo.products = append(repo.products, p)
		repo.byID[p.ID] = p
		repo.bySlug[p.Slug] = p
	}
	sortByNewest(repo.products)
	return repo, nil
}

func convert(fp fileProduct, names map[string]string, now time.Time) (product.Product, error) {
	primary := fp.Category
	if primary == "" && len(fp.Categories) > 0 {
		primary = fp.Categories[0]
	}
	if primary == "" {
		return product.Product{}, fmt.Errorf("kategori utama kosong")
	}
	if _, ok := names[primary]; !ok {
		return product.Product{}, fmt.Errorf("kategori utama %q tidak dikenal", primary)
	}
	categorySlugs := dedupeStrings(fp.Categories)
	if len(categorySlugs) == 0 {
		categorySlugs = []string{primary}
	}
	refs := make([]product.CategoryRef, 0, len(categorySlugs))
	for _, slug := range categorySlugs {
		name, ok := names[slug]
		if !ok {
			return product.Product{}, fmt.Errorf("kategori %q tidak dikenal", slug)
		}
		refs = append(refs, product.CategoryRef{Slug: slug, Name: name})
	}

	status := product.StockStatus(fp.StockStatus)
	if !status.Valid() {
		status = product.StockInStock
	}
	pubStatus := product.Status(strings.TrimSpace(fp.Status))
	if pubStatus == "" {
		pubStatus = product.StatusPublished
	}
	if !pubStatus.Valid() {
		return product.Product{}, fmt.Errorf("status %q tidak dikenal", fp.Status)
	}
	currency := fp.Currency
	if currency == "" {
		currency = "IDR"
	}
	createdAt := parseTime(fp.CreatedAt)
	updatedAt := parseTime(fp.UpdatedAt)
	if createdAt.IsZero() {
		createdAt = updatedAt
	}
	if createdAt.IsZero() {
		createdAt = now
	}
	return product.Product{
		ID:             parseStoredID(fp.ID),
		Slug:           fp.Slug,
		SKU:            fp.SKU,
		Name:           fp.Name,
		Description:    fp.Description,
		Specifications: fp.Specifications,
		Category:       product.CategoryRef{Slug: primary, Name: names[primary]},
		Categories:     refs,
		Price:          fp.Price,
		CompareAtPrice: fp.CompareAtPrice,
		Currency:       currency,
		StockStatus:    status,
		Status:         pubStatus,
		IsFeatured:     fp.IsFeatured,
		ImageURL:       fp.ImageURL,
		SourceURL:      fp.SourceURL,
		CreatedAt:      createdAt,
		UpdatedAt:      updatedAt,
	}, nil
}

func parseStoredID(raw json.RawMessage) int64 {
	if len(raw) == 0 {
		return 0
	}
	var id int64
	if err := json.Unmarshal(raw, &id); err != nil || id <= 0 {
		return 0 // data crawl lama memakai string slug sebagai "id"
	}
	return id
}

func parseTime(raw *string) time.Time {
	if raw == nil || strings.TrimSpace(*raw) == "" {
		return time.Time{}
	}
	t, err := time.Parse(time.RFC3339, strings.TrimSpace(*raw))
	if err != nil {
		return time.Time{}
	}
	return t.UTC()
}

func formatTimePtr(t time.Time) *string {
	if t.IsZero() {
		return nil
	}
	s := t.UTC().Format(time.RFC3339Nano)
	return &s
}

func dedupeStrings(items []string) []string {
	seen := make(map[string]bool, len(items))
	out := make([]string, 0, len(items))
	for _, item := range items {
		if item == "" || seen[item] {
			continue
		}
		seen[item] = true
		out = append(out, item)
	}
	return out
}

// Close memenuhi antarmuka store; tidak ada resource yang perlu ditutup.
func (r *Repository) Close() error { return nil }

// Source mengembalikan URL situs sumber data (metadata).
func (r *Repository) Source() string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.source
}

// ScrapedAt mengembalikan waktu crawl sumber data (metadata).
func (r *Repository) ScrapedAt() string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.scrapedAt
}

// Len mengembalikan jumlah produk yang tampil publik (published).
func (r *Repository) Len() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	n := 0
	for _, p := range r.products {
		if p.Status == product.StatusPublished {
			n++
		}
	}
	return n
}

// List menerapkan filter, urutan, dan pagination untuk produk published saja.
func (r *Repository) List(_ context.Context, f product.Filter) ([]product.Product, int, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	matched := make([]product.Product, 0, len(r.products))
	q := strings.ToLower(strings.TrimSpace(f.Query))
	for _, p := range r.products {
		if p.Status != product.StatusPublished {
			continue
		}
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

// GetBySlug mengembalikan satu produk published berdasarkan slug.
func (r *Repository) GetBySlug(_ context.Context, slug string) (product.Product, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	if p, ok := r.bySlug[slug]; ok && p.Status == product.StatusPublished {
		return p, nil
	}
	return product.Product{}, errors.Join(product.ErrNotFound, fmt.Errorf("slug %q", slug))
}

// Related mengembalikan produk published lain pada kategori utama yang sama.
func (r *Repository) Related(_ context.Context, p product.Product, limit int) ([]product.Product, error) {
	if limit <= 0 {
		return []product.Product{}, nil
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]product.Product, 0, limit)
	for _, other := range r.products {
		if other.Status != product.StatusPublished || other.Slug == p.Slug ||
			other.Category.Slug != p.Category.Slug {
			continue
		}
		out = append(out, other)
		if len(out) == limit {
			break
		}
	}
	return out, nil
}

// Categories mengembalikan seluruh kategori beserta jumlah produk published.
func (r *Repository) Categories(context.Context) ([]product.Category, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]product.Category, len(r.categoryDefs))
	for i, def := range r.categoryDefs {
		count := 0
		for _, p := range r.products {
			if p.Status == product.StatusPublished && inCategory(p, def.Slug) {
				count++
			}
		}
		def.ProductCount = count
		out[i] = def
	}
	return out, nil
}

func inCategory(p product.Product, slug string) bool {
	if p.Category.Slug == slug {
		return true
	}
	for _, ref := range p.Categories {
		if ref.Slug == slug {
			return true
		}
	}
	return false
}

// All mengembalikan seluruh produk published sesuai urutan default (newest).
func (r *Repository) All(context.Context) ([]product.Product, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]product.Product, 0, len(r.products))
	for _, p := range r.products {
		if p.Status == product.StatusPublished {
			out = append(out, p)
		}
	}
	return out, nil
}

func (r *Repository) clockNow() time.Time {
	if r.now != nil {
		return r.now().UTC()
	}
	return time.Now().UTC()
}

func (r *Repository) reindexLocked() {
	r.byID = make(map[int64]product.Product, len(r.products))
	r.bySlug = make(map[string]product.Product, len(r.products))
	for _, p := range r.products {
		r.byID[p.ID] = p
		r.bySlug[p.Slug] = p
	}
}

func (r *Repository) persistLocked() error {
	if !r.writable || r.storePath == "" {
		return errReadOnly
	}
	fc := fileCatalog{
		Source:     r.source,
		ScrapedAt:  r.scrapedAt,
		Categories: make([]fileCategory, 0, len(r.categoryDefs)),
		Products:   make([]fileProduct, 0, len(r.products)),
	}
	for _, c := range r.categoryDefs {
		fc.Categories = append(fc.Categories, fileCategory{Slug: c.Slug, Name: c.Name, Description: c.Description})
	}
	for _, p := range r.products {
		cats := make([]string, 0, len(p.Categories))
		for _, c := range p.Categories {
			cats = append(cats, c.Slug)
		}
		if len(cats) == 0 {
			cats = []string{p.Category.Slug}
		}
		fc.Products = append(fc.Products, fileProduct{
			ID:             json.RawMessage(strconv.FormatInt(p.ID, 10)),
			Slug:           p.Slug,
			SKU:            p.SKU,
			Name:           p.Name,
			Description:    p.Description,
			Specifications: p.Specifications,
			Category:       p.Category.Slug,
			Categories:     cats,
			Price:          p.Price,
			CompareAtPrice: p.CompareAtPrice,
			Currency:       p.Currency,
			StockStatus:    string(p.StockStatus),
			Status:         string(p.Status),
			IsFeatured:     p.IsFeatured,
			ImageURL:       p.ImageURL,
			SourceURL:      p.SourceURL,
			CreatedAt:      formatTimePtr(p.CreatedAt),
			UpdatedAt:      formatTimePtr(p.UpdatedAt),
		})
	}
	raw, err := json.MarshalIndent(fc, "", "  ")
	if err != nil {
		return fmt.Errorf("encode store json: %w", err)
	}
	raw = append(raw, '\n')
	return writeFileAtomic(r.storePath, raw)
}

func writeFileAtomic(path string, data []byte) error {
	dir := filepath.Dir(path)
	tmp, err := os.CreateTemp(dir, ".catalog-*.tmp")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	cleanup := func() {
		_ = tmp.Close()
		_ = os.Remove(tmpName)
	}
	if _, err := tmp.Write(data); err != nil {
		cleanup()
		return err
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpName)
		return err
	}
	if err := os.Rename(tmpName, path); err != nil {
		_ = os.Remove(tmpName)
		return err
	}
	return nil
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
