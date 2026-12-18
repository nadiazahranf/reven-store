package httpapi

import (
	"time"

	"github.com/reven-store/backend/internal/domain/product"
)

// categoryRefDTO adalah referensi kategori pada response.
type categoryRefDTO struct {
	Slug string `json:"slug"`
	Name string `json:"name"`
}

// categoryDTO adalah item pada GET /categories.
type categoryDTO struct {
	Slug         string `json:"slug"`
	Name         string `json:"name"`
	Description  string `json:"description,omitempty"`
	ProductCount int    `json:"product_count"`
}

// productDTO adalah representasi produk untuk list & detail.
type productDTO struct {
	Slug                  string           `json:"slug"`
	Name                  string           `json:"name"`
	SKU                   string           `json:"sku,omitempty"`
	Description           string           `json:"description"`
	Category              categoryRefDTO   `json:"category"`
	Categories            []categoryRefDTO `json:"categories,omitempty"`
	Price                 int64            `json:"price"`
	PriceDisplay          string           `json:"price_display"`
	CompareAtPrice        int64            `json:"compare_at_price"`
	CompareAtPriceDisplay string           `json:"compare_at_price_display"`
	DiscountPercent       int              `json:"discount_percent"`
	Currency              string           `json:"currency"`
	StockStatus           string           `json:"stock_status"`
	OnSale                bool             `json:"on_sale"`
	ImageURL              string           `json:"image_url,omitempty"`
	ImageAlt              string           `json:"image_alt"`
	SourceURL             string           `json:"source_url,omitempty"`
	UpdatedAt             string           `json:"updated_at,omitempty"`
}

// productCardDTO adalah produk ringkas (dipakai pada related).
type productCardDTO struct {
	Slug            string `json:"slug"`
	Name            string `json:"name"`
	Price           int64  `json:"price"`
	PriceDisplay    string `json:"price_display"`
	CompareAtPrice  int64  `json:"compare_at_price"`
	DiscountPercent int    `json:"discount_percent"`
	ImageURL        string `json:"image_url,omitempty"`
	StockStatus     string `json:"stock_status"`
}

// productDetailDTO menambahkan produk terkait pada detail produk.
type productDetailDTO struct {
	productDTO
	Related []productCardDTO `json:"related"`
}

func toProductDTO(p product.Product) productDTO {
	dto := productDTO{
		Slug:                  p.Slug,
		Name:                  p.Name,
		SKU:                   p.SKU,
		Description:           p.Description,
		Category:              toCategoryRef(p.Category),
		Price:                 p.Price,
		PriceDisplay:          product.FormatRupiah(p.Price),
		CompareAtPrice:        p.CompareAtPrice,
		CompareAtPriceDisplay: product.FormatRupiah(p.CompareAtPrice),
		DiscountPercent:       p.DiscountPercent(),
		Currency:              p.Currency,
		StockStatus:           string(p.StockStatus),
		OnSale:                p.OnSale(),
		ImageURL:              p.ImageURL,
		ImageAlt:              p.Name,
		SourceURL:             p.SourceURL,
	}
	if len(p.Categories) > 1 {
		dto.Categories = make([]categoryRefDTO, 0, len(p.Categories))
		for _, c := range p.Categories {
			dto.Categories = append(dto.Categories, toCategoryRef(c))
		}
	}
	if !p.UpdatedAt.IsZero() {
		dto.UpdatedAt = p.UpdatedAt.UTC().Format(time.RFC3339)
	}
	return dto
}

func toProductDTOs(items []product.Product) []productDTO {
	out := make([]productDTO, 0, len(items))
	for _, p := range items {
		out = append(out, toProductDTO(p))
	}
	return out
}

func toProductCardDTOs(items []product.Product) []productCardDTO {
	out := make([]productCardDTO, 0, len(items))
	for _, p := range items {
		out = append(out, productCardDTO{
			Slug:            p.Slug,
			Name:            p.Name,
			Price:           p.Price,
			PriceDisplay:    product.FormatRupiah(p.Price),
			CompareAtPrice:  p.CompareAtPrice,
			DiscountPercent: p.DiscountPercent(),
			ImageURL:        p.ImageURL,
			StockStatus:     string(p.StockStatus),
		})
	}
	return out
}

func toProductDetailDTO(p product.Product, related []product.Product) productDetailDTO {
	return productDetailDTO{productDTO: toProductDTO(p), Related: toProductCardDTOs(related)}
}

func toCategoryRef(c product.CategoryRef) categoryRefDTO {
	return categoryRefDTO{Slug: c.Slug, Name: c.Name}
}

func toCategoryDTOs(cats []product.Category) []categoryDTO {
	out := make([]categoryDTO, 0, len(cats))
	for _, c := range cats {
		out = append(out, categoryDTO{
			Slug:         c.Slug,
			Name:         c.Name,
			Description:  c.Description,
			ProductCount: c.ProductCount,
		})
	}
	return out
}

func toListMeta(f product.Filter, page product.Page) listMeta {
	return listMeta{
		Page:       page.Page,
		PageSize:   page.PageSize,
		Total:      page.Total,
		TotalPages: page.TotalPages,
		Sort:       string(f.Sort),
		Category:   f.Category,
		Query:      f.Query,
	}
}
