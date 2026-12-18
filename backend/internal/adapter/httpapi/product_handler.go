package httpapi

import (
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/reven-store/backend/internal/domain/product"
	"github.com/reven-store/backend/internal/usecase/catalog"
)

// productHandler menangani endpoint katalog produk.
type productHandler struct {
	svc *catalog.Service
	log *slog.Logger
}

// list menangani GET /api/v1/products.
func (h *productHandler) list(w http.ResponseWriter, r *http.Request) {
	f, err := parseProductFilter(r)
	if err != nil {
		writeError(w, r, h.log, err)
		return
	}
	items, page, err := h.svc.ListProducts(r.Context(), f)
	if err != nil {
		writeError(w, r, h.log, err)
		return
	}
	f.Page, f.PageSize = page.Page, page.PageSize
	setCache(w, 60)
	writeJSON(w, http.StatusOK, listEnvelope{
		Data: toProductDTOs(items),
		Meta: toListMeta(f, page),
	})
}

// detail menangani GET /api/v1/products/{slug}.
func (h *productHandler) detail(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	p, related, err := h.svc.GetProduct(r.Context(), slug)
	if err != nil {
		writeError(w, r, h.log, err)
		return
	}
	setCache(w, 30)
	writeJSON(w, http.StatusOK, dataEnvelope{Data: toProductDetailDTO(p, related)})
}

// parseProductFilter membaca query string menjadi Filter yang tervalidasi bentuknya.
// Validasi bisnis (kategori ada, kata kunci minimal) dilakukan di usecase.
func parseProductFilter(r *http.Request) (product.Filter, error) {
	q := r.URL.Query()
	f := product.Filter{
		Category: strings.TrimSpace(q.Get("category")),
		Query:    strings.TrimSpace(q.Get("q")),
		Page:     1,
		PageSize: product.DefaultPageSize,
	}

	sort, ok := product.SortFrom(strings.TrimSpace(q.Get("sort")))
	if !ok {
		return f, errBadQuery("sort harus salah satu: newest, price_asc, price_desc, name_asc")
	}
	f.Sort = sort

	if raw := strings.TrimSpace(q.Get("page")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 {
			return f, errBadQuery("page harus bilangan bulat >= 1")
		}
		f.Page = n
	}

	if raw := strings.TrimSpace(q.Get("page_size")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 || n > product.MaxPageSize {
			return f, errBadQuery("page_size harus 1.." + strconv.Itoa(product.MaxPageSize))
		}
		f.PageSize = n
	}
	return f, nil
}

// setCache memasang header cache publik untuk data katalog.
func setCache(w http.ResponseWriter, seconds int) {
	w.Header().Set("Cache-Control", "public, max-age="+strconv.Itoa(seconds)+", stale-while-revalidate=300")
}
