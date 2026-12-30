package jsonrepo

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"

	"github.com/reven-store/backend/internal/domain/product"
)

// ListAll mengembalikan produk semua status untuk admin.
func (r *Repository) ListAll(_ context.Context, f product.AdminFilter) ([]product.Product, int, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	q := strings.ToLower(strings.TrimSpace(f.Query))
	matched := make([]product.Product, 0, len(r.products))
	for _, p := range r.products {
		if f.Status != "" && p.Status != f.Status {
			continue
		}
		if f.Category != "" && p.Category.Slug != f.Category {
			continue
		}
		if q != "" {
			hay := strings.ToLower(p.Name + " " + p.SKU + " " + p.Slug + " " + p.Description)
			if !strings.Contains(hay, q) {
				continue
			}
		}
		matched = append(matched, p)
	}
	sort.SliceStable(matched, func(i, j int) bool {
		a, b := matched[i], matched[j]
		if a.UpdatedAt.Equal(b.UpdatedAt) {
			return a.ID > b.ID
		}
		return a.UpdatedAt.After(b.UpdatedAt)
	})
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

// GetByID mengambil produk berdasarkan ID tanpa memandang status.
func (r *Repository) GetByID(_ context.Context, id int64) (product.Product, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	p, ok := r.byID[id]
	if !ok {
		return product.Product{}, errors.Join(product.ErrNotFound, fmt.Errorf("id %d", id))
	}
	return p, nil
}

// Create menambahkan produk baru dan menulis store secara atomik.
func (r *Repository) Create(_ context.Context, p product.Product) (product.Product, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if !r.writable {
		return product.Product{}, errReadOnly
	}
	if err := r.checkUniqueLocked(p, 0); err != nil {
		return product.Product{}, err
	}
	now := r.clockNow()
	p.ID = r.nextID
	p.CreatedAt = now
	p.UpdatedAt = now
	oldProducts, oldNextID := r.snapshotLocked()
	r.nextID++
	r.products = append(r.products, p)
	r.reindexLocked()
	if err := r.persistLocked(); err != nil {
		r.restoreLocked(oldProducts, oldNextID)
		return product.Product{}, fmt.Errorf("simpan produk: %w", err)
	}
	return p, nil
}

// Update mengganti produk berdasarkan ID dan menulis store secara atomik.
func (r *Repository) Update(_ context.Context, p product.Product) (product.Product, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if !r.writable {
		return product.Product{}, errReadOnly
	}
	idx := -1
	for i := range r.products {
		if r.products[i].ID == p.ID {
			idx = i
			break
		}
	}
	if idx < 0 {
		return product.Product{}, errors.Join(product.ErrNotFound, fmt.Errorf("id %d", p.ID))
	}
	if err := r.checkUniqueLocked(p, p.ID); err != nil {
		return product.Product{}, err
	}
	p.CreatedAt = r.products[idx].CreatedAt
	p.UpdatedAt = r.clockNow()
	oldProducts, oldNextID := r.snapshotLocked()
	r.products[idx] = p
	r.reindexLocked()
	if err := r.persistLocked(); err != nil {
		r.restoreLocked(oldProducts, oldNextID)
		return product.Product{}, fmt.Errorf("simpan produk: %w", err)
	}
	return p, nil
}

// Archive mengubah status produk menjadi archived (soft delete).
func (r *Repository) Archive(_ context.Context, id int64) (product.Product, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if !r.writable {
		return product.Product{}, errReadOnly
	}
	idx := -1
	for i := range r.products {
		if r.products[i].ID == id {
			idx = i
			break
		}
	}
	if idx < 0 {
		return product.Product{}, errors.Join(product.ErrNotFound, fmt.Errorf("id %d", id))
	}
	if r.products[idx].Status == product.StatusArchived {
		return r.products[idx], nil
	}
	oldProducts, oldNextID := r.snapshotLocked()
	p := r.products[idx]
	p.Status = product.StatusArchived
	p.UpdatedAt = r.clockNow()
	r.products[idx] = p
	r.reindexLocked()
	if err := r.persistLocked(); err != nil {
		r.restoreLocked(oldProducts, oldNextID)
		return product.Product{}, fmt.Errorf("arsipkan produk: %w", err)
	}
	return p, nil
}

// Delete menghapus produk secara permanen dari store.
func (r *Repository) Delete(_ context.Context, id int64) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if !r.writable {
		return errReadOnly
	}
	idx := -1
	for i := range r.products {
		if r.products[i].ID == id {
			idx = i
			break
		}
	}
	if idx < 0 {
		return errors.Join(product.ErrNotFound, fmt.Errorf("id %d", id))
	}
	oldProducts, oldNextID := r.snapshotLocked()
	r.products = append(r.products[:idx], r.products[idx+1:]...)
	r.reindexLocked()
	if err := r.persistLocked(); err != nil {
		r.restoreLocked(oldProducts, oldNextID)
		return fmt.Errorf("hapus produk: %w", err)
	}
	return nil
}

func (r *Repository) checkUniqueLocked(p product.Product, exceptID int64) error {
	for _, other := range r.products {
		if other.ID == exceptID {
			continue
		}
		if other.Slug == p.Slug {
			return &product.ConflictError{Field: "slug", Value: p.Slug}
		}
		if p.SKU != "" && other.SKU == p.SKU {
			return &product.ConflictError{Field: "sku", Value: p.SKU}
		}
	}
	return nil
}

func (r *Repository) snapshotLocked() ([]product.Product, int64) {
	items := make([]product.Product, len(r.products))
	copy(items, r.products)
	return items, r.nextID
}

func (r *Repository) restoreLocked(items []product.Product, nextID int64) {
	r.products = items
	r.nextID = nextID
	r.reindexLocked()
}
