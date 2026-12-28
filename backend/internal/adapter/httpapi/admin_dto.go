package httpapi

import (
	"time"

	"github.com/reven-store/backend/internal/domain/product"
)

// adminMeDTO adalah identitas admin yang sedang login.
type adminMeDTO struct {
	Email string `json:"email"`
}

// adminProductDTO adalah representasi produk untuk endpoint admin (semua status).
type adminProductDTO struct {
	ID                    int64          `json:"id"`
	Slug                  string         `json:"slug"`
	SKU                   string         `json:"sku"`
	Name                  string         `json:"name"`
	Description           string         `json:"description"`
	Specifications        string         `json:"specifications"`
	Category              categoryRefDTO `json:"category"`
	CategorySlug          string         `json:"category_slug"`
	Price                 int64          `json:"price"`
	PriceDisplay          string         `json:"price_display"`
	CompareAtPrice        int64          `json:"compare_at_price"`
	CompareAtPriceDisplay string         `json:"compare_at_price_display"`
	DiscountPercent       int            `json:"discount_percent"`
	Currency              string         `json:"currency"`
	StockStatus           string         `json:"stock_status"`
	Status                string         `json:"status"`
	IsFeatured            bool           `json:"is_featured"`
	ImageURL              string         `json:"image_url"`
	SourceURL             string         `json:"source_url"`
	CreatedAt             string         `json:"created_at"`
	UpdatedAt             string         `json:"updated_at"`
}

// adminListMeta adalah metadata pagination khusus daftar produk admin.
type adminListMeta struct {
	Page       int    `json:"page"`
	PageSize   int    `json:"page_size"`
	Total      int    `json:"total"`
	TotalPages int    `json:"total_pages"`
	Status     string `json:"status,omitempty"`
	Category   string `json:"category,omitempty"`
	Query      string `json:"q,omitempty"`
}

type adminProductListEnvelope struct {
	Data []adminProductDTO `json:"data"`
	Meta adminListMeta     `json:"meta"`
}

// adminLoginRequest adalah body POST /api/admin/login.
type adminLoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// adminProductRequest adalah body POST/PUT produk admin.
type adminProductRequest struct {
	Slug           string `json:"slug"`
	SKU            string `json:"sku"`
	Name           string `json:"name"`
	Description    string `json:"description"`
	Specifications string `json:"specifications"`
	CategorySlug   string `json:"category_slug"`
	Price          int64  `json:"price"`
	CompareAtPrice int64  `json:"compare_at_price"`
	Currency       string `json:"currency"`
	StockStatus    string `json:"stock_status"`
	Status         string `json:"status"`
	IsFeatured     bool   `json:"is_featured"`
	ImageURL       string `json:"image_url"`
	SourceURL      string `json:"source_url"`
}

func (req adminProductRequest) toInput() adminProductInput {
	return adminProductInput{
		Slug:           req.Slug,
		SKU:            req.SKU,
		Name:           req.Name,
		Description:    req.Description,
		Specifications: req.Specifications,
		CategorySlug:   req.CategorySlug,
		Price:          req.Price,
		CompareAtPrice: req.CompareAtPrice,
		Currency:       req.Currency,
		StockStatus:    req.StockStatus,
		Status:         req.Status,
		IsFeatured:     req.IsFeatured,
		ImageURL:       req.ImageURL,
		SourceURL:      req.SourceURL,
	}
}

func toAdminProductDTO(p product.Product) adminProductDTO {
	dto := adminProductDTO{
		ID:                    p.ID,
		Slug:                  p.Slug,
		SKU:                   p.SKU,
		Name:                  p.Name,
		Description:           p.Description,
		Specifications:        p.Specifications,
		Category:              toCategoryRef(p.Category),
		CategorySlug:          p.Category.Slug,
		Price:                 p.Price,
		PriceDisplay:          product.FormatRupiah(p.Price),
		CompareAtPrice:        p.CompareAtPrice,
		CompareAtPriceDisplay: product.FormatRupiah(p.CompareAtPrice),
		DiscountPercent:       p.DiscountPercent(),
		Currency:              p.Currency,
		StockStatus:           string(p.StockStatus),
		Status:                string(p.Status),
		IsFeatured:            p.IsFeatured,
		ImageURL:              p.ImageURL,
		SourceURL:             p.SourceURL,
	}
	if !p.CreatedAt.IsZero() {
		dto.CreatedAt = p.CreatedAt.UTC().Format(time.RFC3339)
	}
	if !p.UpdatedAt.IsZero() {
		dto.UpdatedAt = p.UpdatedAt.UTC().Format(time.RFC3339)
	}
	return dto
}

func toAdminProductDTOs(items []product.Product) []adminProductDTO {
	out := make([]adminProductDTO, 0, len(items))
	for _, p := range items {
		out = append(out, toAdminProductDTO(p))
	}
	return out
}
