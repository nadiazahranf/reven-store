// Package admin berisi aturan bisnis pengelolaan produk oleh admin.
package admin

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"unicode/utf8"

	"github.com/reven-store/backend/internal/domain/product"
)

const (
	maxNameLen        = 200
	maxSlugLen        = 120
	maxImageURLlen    = 2048
	maxSpecifications = 5000
)

// ProductInput adalah data form admin yang sudah berbentuk (belum dinormalisasi).
type ProductInput struct {
	Slug           string
	SKU            string
	Name           string
	Description    string
	Specifications string
	CategorySlug   string
	Price          int64
	CompareAtPrice int64
	Currency       string
	StockStatus    string
	Status         string
	IsFeatured     bool
	ImageURL       string
	SourceURL      string
}

// ProductService mengoordinasikan validasi dan operasi CRUD produk admin.
type ProductService struct {
	repo ProductRepository
}

// NewProductService membuat layanan admin dengan repository tertentu.
func NewProductService(repo ProductRepository) *ProductService {
	return &ProductService{repo: repo}
}

// List mengembalikan produk semua status dengan pagination.
func (s *ProductService) List(ctx context.Context, f product.AdminFilter) ([]product.Product, product.Page, error) {
	fields := map[string]string{}
	f.Query = strings.TrimSpace(f.Query)
	f.Status = product.Status(strings.ToLower(strings.TrimSpace(string(f.Status))))
	f.Category = strings.ToLower(strings.TrimSpace(f.Category))
	if f.Status != "" && !f.Status.Valid() {
		fields["status"] = "status harus draft, published, atau archived"
	}
	if f.Category != "" && !product.ValidSlug(f.Category) {
		fields["category"] = "kategori tidak valid"
	}
	if len(fields) > 0 {
		return nil, product.Page{}, &product.ValidationError{Fields: fields}
	}
	if f.Page < 1 {
		f.Page = 1
	}
	switch {
	case f.PageSize <= 0:
		f.PageSize = product.AdminDefaultPageSize
	case f.PageSize > product.MaxPageSize:
		f.PageSize = product.MaxPageSize
	}
	items, total, err := s.repo.ListAll(ctx, f)
	if err != nil {
		return nil, product.Page{}, err
	}
	if items == nil {
		items = []product.Product{}
	}
	return items, product.NewPage(f.Page, f.PageSize, total), nil
}

// Get mengambil satu produk admin berdasarkan ID.
func (s *ProductService) Get(ctx context.Context, id int64) (product.Product, error) {
	if id <= 0 {
		return product.Product{}, &product.ValidationError{Fields: map[string]string{"id": "id produk tidak valid"}}
	}
	return s.repo.GetByID(ctx, id)
}

// Create memvalidasi input dan menyimpan produk baru (default status draft).
func (s *ProductService) Create(ctx context.Context, in ProductInput) (product.Product, error) {
	p, err := s.build(ctx, in, nil)
	if err != nil {
		return product.Product{}, err
	}
	return s.repo.Create(ctx, p)
}

// Update memvalidasi input dan mengganti seluruh field produk yang dapat diedit.
func (s *ProductService) Update(ctx context.Context, id int64, in ProductInput) (product.Product, error) {
	if id <= 0 {
		return product.Product{}, &product.ValidationError{Fields: map[string]string{"id": "id produk tidak valid"}}
	}
	existing, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return product.Product{}, err
	}
	p, err := s.build(ctx, in, &existing)
	if err != nil {
		return product.Product{}, err
	}
	return s.repo.Update(ctx, p)
}

// Archive melakukan soft delete dengan mengubah status menjadi archived.
func (s *ProductService) Archive(ctx context.Context, id int64) (product.Product, error) {
	if id <= 0 {
		return product.Product{}, &product.ValidationError{Fields: map[string]string{"id": "id produk tidak valid"}}
	}
	return s.repo.Archive(ctx, id)
}

// DeletePermanent menghapus produk secara permanen; hanya produk archived yang boleh dihapus.
func (s *ProductService) DeletePermanent(ctx context.Context, id int64) error {
	if id <= 0 {
		return &product.ValidationError{Fields: map[string]string{"id": "id produk tidak valid"}}
	}
	existing, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return err
	}
	if existing.Status != product.StatusArchived {
		return &product.ValidationError{Fields: map[string]string{
			"status": "hanya produk berstatus archived yang dapat dihapus permanen",
		}}
	}
	return s.repo.Delete(ctx, id)
}

func (s *ProductService) build(ctx context.Context, in ProductInput, existing *product.Product) (product.Product, error) {
	fields := map[string]string{}
	slug := strings.ToLower(strings.TrimSpace(in.Slug))
	name := strings.TrimSpace(in.Name)
	sku := strings.TrimSpace(in.SKU)
	categorySlug := strings.ToLower(strings.TrimSpace(in.CategorySlug))
	stockStatus := product.StockStatus(strings.ToLower(strings.TrimSpace(in.StockStatus)))
	status := product.Status(strings.ToLower(strings.TrimSpace(in.Status)))
	currency := strings.ToUpper(strings.TrimSpace(in.Currency))
	if currency == "" {
		currency = "IDR"
	}
	imageURL := strings.TrimSpace(in.ImageURL)
	sourceURL := strings.TrimSpace(in.SourceURL)

	switch {
	case slug == "":
		fields["slug"] = "slug wajib diisi"
	case !product.ValidSlug(slug):
		fields["slug"] = "slug hanya boleh huruf kecil, angka, dan tanda hubung tunggal"
	case len(slug) > maxSlugLen:
		fields["slug"] = fmt.Sprintf("slug maksimal %d karakter", maxSlugLen)
	}
	switch {
	case name == "":
		fields["name"] = "nama wajib diisi"
	case utf8.RuneCountInString(name) > maxNameLen:
		fields["name"] = fmt.Sprintf("nama maksimal %d karakter", maxNameLen)
	}
	fields["sku"] = validateLength(sku, 100, "sku") // kosong dihapus di bawah
	if fields["sku"] == "" {
		delete(fields, "sku")
	}
	specifications := strings.TrimSpace(in.Specifications)
	if msg := validateLength(specifications, maxSpecifications, "spesifikasi"); msg != "" {
		fields["specifications"] = msg
	}
	if !product.ValidSlug(categorySlug) {
		fields["category_slug"] = "kategori wajib dipilih"
	}
	if in.Price < 0 {
		fields["price"] = "harga tidak boleh negatif"
	}
	if in.CompareAtPrice != 0 && in.CompareAtPrice <= in.Price {
		fields["compare_at_price"] = "harga coret harus 0 atau lebih besar dari harga jual"
	}
	if !stockStatus.Valid() {
		fields["stock_status"] = "status stok harus in_stock, out_of_stock, atau preorder"
	}
	if currency != "IDR" {
		fields["currency"] = "mata uang yang didukung hanya IDR"
	}
	switch {
	case status == "" && existing == nil:
		status = product.StatusDraft
	case status == "":
		fields["status"] = "status wajib diisi"
	case !status.Valid():
		fields["status"] = "status harus draft, published, atau archived"
	}
	if existing != nil && existing.Status != product.StatusDraft && slug != "" && slug != existing.Slug {
		fields["slug"] = "slug tidak dapat diubah setelah produk dipublikasikan atau diarsipkan"
	}
	if !validImageRef(imageURL) {
		fields["image_url"] = "gambar harus URL https atau path yang diawali /"
	}
	if !validSourceURL(sourceURL) {
		fields["source_url"] = "sumber harus URL http atau https yang valid"
	}
	if len(fields) > 0 {
		return product.Product{}, &product.ValidationError{Fields: fields}
	}

	cats, err := s.repo.Categories(ctx)
	if err != nil {
		return product.Product{}, err
	}
	ref := product.CategoryRef{Slug: categorySlug}
	found := false
	for _, c := range cats {
		if c.Slug == categorySlug {
			ref.Name = c.Name
			found = true
			break
		}
	}
	if !found {
		return product.Product{}, errors.Join(product.ErrUnknownCategory, errors.New(categorySlug))
	}

	p := product.Product{
		Slug:           slug,
		SKU:            sku,
		Name:           name,
		Description:    strings.TrimSpace(in.Description),
		Specifications: specifications,
		Category:       ref,
		Categories:     []product.CategoryRef{ref},
		Price:          in.Price,
		CompareAtPrice: in.CompareAtPrice,
		Currency:       currency,
		StockStatus:    stockStatus,
		Status:         status,
		IsFeatured:     in.IsFeatured,
		ImageURL:       imageURL,
		SourceURL:      sourceURL,
	}
	if existing != nil {
		p.ID = existing.ID
		p.CreatedAt = existing.CreatedAt
		p.UpdatedAt = existing.UpdatedAt
	}
	if err := p.Validate(); err != nil {
		return product.Product{}, err
	}
	return p, nil
}

func validateLength(value string, max int, field string) string {
	if utf8.RuneCountInString(value) > max {
		return fmt.Sprintf("%s maksimal %d karakter", field, max)
	}
	return ""
}

func validImageRef(raw string) bool {
	if raw == "" {
		return true
	}
	if len(raw) > maxImageURLlen || hasControlChar(raw) {
		return false
	}
	if strings.HasPrefix(raw, "/") {
		return !strings.HasPrefix(raw, "//")
	}
	u, err := url.Parse(raw)
	return err == nil && u.Scheme == "https" && u.Host != ""
}

func validSourceURL(raw string) bool {
	if raw == "" {
		return true
	}
	if len(raw) > maxImageURLlen || hasControlChar(raw) {
		return false
	}
	u, err := url.Parse(raw)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != ""
}

func hasControlChar(s string) bool {
	for _, r := range s {
		if r < 0x20 || r == 0x7f {
			return true
		}
	}
	return false
}
