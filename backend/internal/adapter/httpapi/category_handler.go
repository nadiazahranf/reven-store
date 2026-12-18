package httpapi

import (
	"log/slog"
	"net/http"

	"github.com/reven-store/backend/internal/usecase/catalog"
)

// categoryHandler menangani GET /api/v1/categories.
type categoryHandler struct {
	svc *catalog.Service
	log *slog.Logger
}

// list mengembalikan seluruh kategori beserta jumlah produk.
func (h *categoryHandler) list(w http.ResponseWriter, r *http.Request) {
	cats, err := h.svc.Categories(r.Context())
	if err != nil {
		writeError(w, r, h.log, err)
		return
	}
	setCache(w, 120)
	writeJSON(w, http.StatusOK, struct {
		Data []categoryDTO `json:"data"`
		Meta struct {
			Total int `json:"total"`
		} `json:"meta"`
	}{
		Data: toCategoryDTOs(cats),
		Meta: struct {
			Total int `json:"total"`
		}{Total: len(cats)},
	})
}
