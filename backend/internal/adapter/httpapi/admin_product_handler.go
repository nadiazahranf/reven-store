package httpapi

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/reven-store/backend/internal/domain/product"
	adminuc "github.com/reven-store/backend/internal/usecase/admin"
)

// adminProductInput adalah alias agar DTO tidak bergantung langsung pada tipe usecase.
type adminProductInput = adminuc.ProductInput

// listProducts menangani GET /api/admin/products.
func (a *adminAPI) listProducts(w http.ResponseWriter, r *http.Request) {
	f, err := parseAdminProductFilter(r)
	if err != nil {
		writeError(w, r, a.log, err)
		return
	}
	items, page, err := a.products.List(r.Context(), f)
	if err != nil {
		writeError(w, r, a.log, err)
		return
	}
	writeJSON(w, http.StatusOK, adminProductListEnvelope{
		Data: toAdminProductDTOs(items),
		Meta: adminListMeta{
			Page:       page.Page,
			PageSize:   page.PageSize,
			Total:      page.Total,
			TotalPages: page.TotalPages,
			Status:     string(f.Status),
			Category:   f.Category,
			Query:      f.Query,
		},
	})
}

// getProduct menangani GET /api/admin/products/{id}.
func (a *adminAPI) getProduct(w http.ResponseWriter, r *http.Request) {
	id, err := parseProductID(r)
	if err != nil {
		writeError(w, r, a.log, err)
		return
	}
	p, err := a.products.Get(r.Context(), id)
	if err != nil {
		writeError(w, r, a.log, err)
		return
	}
	writeJSON(w, http.StatusOK, dataEnvelope{Data: toAdminProductDTO(p)})
}

// createProduct menangani POST /api/admin/products.
func (a *adminAPI) createProduct(w http.ResponseWriter, r *http.Request) {
	var req adminProductRequest
	if err := decodeAdminBody(w, r, &req); err != nil {
		writeError(w, r, a.log, err)
		return
	}
	p, err := a.products.Create(r.Context(), req.toInput())
	if err != nil {
		writeError(w, r, a.log, err)
		return
	}
	writeJSON(w, http.StatusCreated, dataEnvelope{Data: toAdminProductDTO(p)})
}

// updateProduct menangani PUT /api/admin/products/{id}.
func (a *adminAPI) updateProduct(w http.ResponseWriter, r *http.Request) {
	id, err := parseProductID(r)
	if err != nil {
		writeError(w, r, a.log, err)
		return
	}
	var req adminProductRequest
	if err := decodeAdminBody(w, r, &req); err != nil {
		writeError(w, r, a.log, err)
		return
	}
	p, err := a.products.Update(r.Context(), id, req.toInput())
	if err != nil {
		writeError(w, r, a.log, err)
		return
	}
	writeJSON(w, http.StatusOK, dataEnvelope{Data: toAdminProductDTO(p)})
}

// archiveProduct menangani DELETE /api/admin/products/{id}.
// Default-nya soft delete (status archived); ?permanent=true menghapus permanen
// produk yang sudah berstatus archived.
func (a *adminAPI) archiveProduct(w http.ResponseWriter, r *http.Request) {
	id, err := parseProductID(r)
	if err != nil {
		writeError(w, r, a.log, err)
		return
	}
	if permanent, _ := strconv.ParseBool(strings.TrimSpace(r.URL.Query().Get("permanent"))); permanent {
		if err := a.products.DeletePermanent(r.Context(), id); err != nil {
			writeError(w, r, a.log, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if _, err := a.products.Archive(r.Context(), id); err != nil {
		writeError(w, r, a.log, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func parseAdminProductFilter(r *http.Request) (product.AdminFilter, error) {
	q := r.URL.Query()
	f := product.AdminFilter{
		Status:   product.Status(strings.ToLower(strings.TrimSpace(q.Get("status")))),
		Category: strings.ToLower(strings.TrimSpace(q.Get("category"))),
		Query:    strings.TrimSpace(q.Get("q")),
		Page:     1,
		PageSize: product.AdminDefaultPageSize,
	}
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

func parseProductID(r *http.Request) (int64, error) {
	raw := strings.TrimSpace(r.PathValue("id"))
	id, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || id <= 0 {
		return 0, errors.Join(product.ErrInvalidInput, errors.New("id produk tidak valid"))
	}
	return id, nil
}
