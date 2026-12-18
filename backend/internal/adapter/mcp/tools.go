package mcp

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/reven-store/backend/internal/domain/product"
)

// toolDef adalah definisi tool MCP (name, description, JSON Schema input).
type toolDef struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

func toolDefinitions() []toolDef {
	return []toolDef{
		{
			Name:        "catalog_search",
			Description: "Cari produk katalog Reven berdasarkan kata kunci, kategori, dan batas harga. Mengembalikan maksimal `limit` produk beserta harga rupiah.",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"query":     map[string]any{"type": "string", "description": "Kata kunci nama/deskripsi (minimal 2 karakter)."},
					"category":  map[string]any{"type": "string", "description": "Slug kategori, mis. dompet, handbag, tas-slingbag."},
					"max_price": map[string]any{"type": "integer", "description": "Batas harga maksimum dalam rupiah utuh."},
					"sort":      map[string]any{"type": "string", "enum": []string{"newest", "price_asc", "price_desc", "name_asc"}, "description": "Urutan hasil (default newest)."},
					"limit":     map[string]any{"type": "integer", "minimum": 1, "maximum": 60, "description": "Jumlah maksimum produk (default 12)."},
				},
				"additionalProperties": false,
			},
		},
		{
			Name:        "product_get",
			Description: "Ambil detail satu produk berdasarkan slug, termasuk 4 produk terkait.",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"slug": map[string]any{"type": "string", "description": "Slug produk, mis. marque-slingbag."},
				},
				"required":             []string{"slug"},
				"additionalProperties": false,
			},
		},
		{
			Name:        "category_list",
			Description: "Daftar kategori beserta jumlah produk dan rentang harga.",
			InputSchema: map[string]any{"type": "object", "properties": map[string]any{}},
		},
		{
			Name:        "catalog_stats",
			Description: "Statistik katalog: total produk, jumlah diskon, stok habis, produk tanpa gambar, harga min/max/rata-rata, dan sebaran kategori.",
			InputSchema: map[string]any{"type": "object", "properties": map[string]any{}},
		},
	}
}

// runTool menjalankan tool berdasarkan nama. Mengembalikan teks dan flag isError.
func (s *Server) runTool(ctx context.Context, name string, raw json.RawMessage) (string, bool) {
	switch name {
	case "catalog_search":
		return s.toolSearch(ctx, raw)
	case "product_get":
		return s.toolGetProduct(ctx, raw)
	case "category_list":
		return s.toolCategories(ctx)
	case "catalog_stats":
		return s.toolStats(ctx)
	default:
		return encode(map[string]any{"error": "tool tidak dikenal: " + name})
	}
}

func (s *Server) toolSearch(ctx context.Context, raw json.RawMessage) (string, bool) {
	var args struct {
		Query    string `json:"query"`
		Category string `json:"category"`
		MaxPrice *int64 `json:"max_price"`
		Sort     string `json:"sort"`
		Limit    int    `json:"limit"`
	}
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &args); err != nil {
			return encode(map[string]any{"error": "arguments tidak valid: " + err.Error()})
		}
	}
	limit := args.Limit
	if limit <= 0 {
		limit = product.DefaultPageSize
	}
	if limit > product.MaxPageSize {
		limit = product.MaxPageSize
	}
	sort, ok := product.SortFrom(args.Sort)
	if !ok {
		return encode(map[string]any{"error": "sort tidak dikenal: " + args.Sort})
	}

	items, _, err := s.svc.ListProducts(ctx, product.Filter{
		Query:    args.Query,
		Category: args.Category,
		Sort:     sort,
		Page:     1,
		PageSize: product.MaxPageSize,
	})
	if err != nil {
		return encode(map[string]any{"error": friendlyError(err)})
	}

	if args.MaxPrice != nil {
		filtered := make([]product.Product, 0, len(items))
		for _, p := range items {
			if p.Price <= *args.MaxPrice {
				filtered = append(filtered, p)
			}
		}
		items = filtered
	}
	totalMatched := len(items)
	if len(items) > limit {
		items = items[:limit]
	}

	return encode(map[string]any{
		"count":         len(items),
		"total_matched": totalMatched,
		"products":      toViews(items),
	})
}

func (s *Server) toolGetProduct(ctx context.Context, raw json.RawMessage) (string, bool) {
	var args struct {
		Slug string `json:"slug"`
	}
	if err := json.Unmarshal(raw, &args); err != nil || args.Slug == "" {
		return encode(map[string]any{"error": "slug wajib diisi"})
	}
	p, related, err := s.svc.GetProduct(ctx, args.Slug)
	if err != nil {
		return encode(map[string]any{"error": friendlyError(err)})
	}
	return encode(map[string]any{"product": toView(p), "related": toViews(related)})
}

func (s *Server) toolCategories(ctx context.Context) (string, bool) {
	cats, err := s.svc.Categories(ctx)
	if err != nil {
		return encode(map[string]any{"error": friendlyError(err)})
	}
	st, err := s.svc.Stats(ctx)
	if err != nil {
		return encode(map[string]any{"error": friendlyError(err)})
	}
	views := make([]categoryView, 0, len(cats))
	for _, c := range cats {
		v := categoryView{Slug: c.Slug, Name: c.Name, ProductCount: c.ProductCount}
		if r, ok := st.RangeByCategory[c.Slug]; ok {
			v.PriceMin, v.PriceMax = r.Min, r.Max
			v.PriceMinText = product.FormatRupiah(r.Min)
			v.PriceMaxText = product.FormatRupiah(r.Max)
		}
		views = append(views, v)
	}
	return encode(map[string]any{"count": len(views), "categories": views})
}

func (s *Server) toolStats(ctx context.Context) (string, bool) {
	st, err := s.svc.Stats(ctx)
	if err != nil {
		return encode(map[string]any{"error": friendlyError(err)})
	}
	ranges := make(map[string]map[string]any, len(st.RangeByCategory))
	for slug, r := range st.RangeByCategory {
		ranges[slug] = map[string]any{
			"min":         r.Min,
			"max":         r.Max,
			"min_display": product.FormatRupiah(r.Min),
			"max_display": product.FormatRupiah(r.Max),
		}
	}
	return encode(map[string]any{
		"total_products":          st.Total,
		"discounted_products":     st.Discounted,
		"out_of_stock":            st.OutOfStock,
		"missing_image":           st.MissingImage,
		"price_min":               st.PriceMin,
		"price_max":               st.PriceMax,
		"price_avg":               st.PriceAvg,
		"price_min_display":       product.FormatRupiah(st.PriceMin),
		"price_max_display":       product.FormatRupiah(st.PriceMax),
		"price_avg_display":       product.FormatRupiah(st.PriceAvg),
		"products_by_category":    st.ByCategory,
		"price_range_by_category": ranges,
	})
}

// encode mengubah nilai menjadi JSON rapi. Nilai error dianggap isError.
func encode(v any) (string, bool) {
	if m, ok := v.(map[string]any); ok {
		if _, hasErr := m["error"]; hasErr {
			b, err := json.MarshalIndent(m, "", "  ")
			if err != nil {
				return `{"error":"gagal encode hasil"}`, true
			}
			return string(b), true
		}
	}
	b, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return `{"error":"gagal encode hasil"}`, true
	}
	return string(b), false
}

// friendlyError menerjemahkan error domain menjadi pesan yang berguna bagi agent.
func friendlyError(err error) string {
	switch {
	case errors.Is(err, product.ErrNotFound):
		return "produk tidak ditemukan"
	case errors.Is(err, product.ErrUnknownCategory):
		return "kategori tidak dikenal; gunakan category_list untuk daftar slug"
	case errors.Is(err, product.ErrInvalidInput):
		if msg := detailMessage(err); msg != "" {
			return msg
		}
		return "input tidak valid"
	default:
		return fmt.Sprintf("gagal mengambil data: %v", err)
	}
}

func detailMessage(err error) string {
	type multi interface{ Unwrap() []error }
	cur := err
	for {
		if m, ok := cur.(multi); ok {
			children := m.Unwrap()
			if len(children) == 0 {
				return cur.Error()
			}
			cur = children[len(children)-1]
			continue
		}
		if single, ok := cur.(interface{ Unwrap() error }); ok {
			if child := single.Unwrap(); child != nil {
				cur = child
				continue
			}
		}
		return cur.Error()
	}
}
