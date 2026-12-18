package mcp

import (
	"time"

	"github.com/reven-store/backend/internal/domain/product"
)

// productView adalah representasi produk untuk konsumen MCP.
// Bentuknya sengaja sama dengan DTO REST agar agent bisa membandingkan keduanya.
type productView struct {
	Slug                  string `json:"slug"`
	Name                  string `json:"name"`
	SKU                   string `json:"sku,omitempty"`
	Description           string `json:"description"`
	Category              string `json:"category"`
	CategorySlug          string `json:"category_slug"`
	Price                 int64  `json:"price"`
	PriceDisplay          string `json:"price_display"`
	CompareAtPrice        int64  `json:"compare_at_price"`
	CompareAtPriceDisplay string `json:"compare_at_price_display"`
	DiscountPercent       int    `json:"discount_percent"`
	Currency              string `json:"currency"`
	StockStatus           string `json:"stock_status"`
	ImageURL              string `json:"image_url,omitempty"`
	SourceURL             string `json:"source_url,omitempty"`
	UpdatedAt             string `json:"updated_at,omitempty"`
}

func toView(p product.Product) productView {
	v := productView{
		Slug:                  p.Slug,
		Name:                  p.Name,
		SKU:                   p.SKU,
		Description:           p.Description,
		Category:              p.Category.Name,
		CategorySlug:          p.Category.Slug,
		Price:                 p.Price,
		PriceDisplay:          product.FormatRupiah(p.Price),
		CompareAtPrice:        p.CompareAtPrice,
		CompareAtPriceDisplay: product.FormatRupiah(p.CompareAtPrice),
		DiscountPercent:       p.DiscountPercent(),
		Currency:              p.Currency,
		StockStatus:           string(p.StockStatus),
		ImageURL:              p.ImageURL,
		SourceURL:             p.SourceURL,
	}
	if !p.UpdatedAt.IsZero() {
		v.UpdatedAt = p.UpdatedAt.UTC().Format(time.RFC3339)
	}
	return v
}

func toViews(items []product.Product) []productView {
	out := make([]productView, 0, len(items))
	for _, p := range items {
		out = append(out, toView(p))
	}
	return out
}

// categoryView menambahkan rentang harga pada data kategori.
type categoryView struct {
	Slug         string `json:"slug"`
	Name         string `json:"name"`
	ProductCount int    `json:"product_count"`
	PriceMin     int64  `json:"price_min"`
	PriceMax     int64  `json:"price_max"`
	PriceMinText string `json:"price_min_display"`
	PriceMaxText string `json:"price_max_display"`
}
