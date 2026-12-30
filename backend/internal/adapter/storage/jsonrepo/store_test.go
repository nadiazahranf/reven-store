package jsonrepo

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/reven-store/backend/internal/domain/product"
)

const seedJSON = `{
  "source": "https://example.test",
  "scraped_at": "2026-01-01T00:00:00Z",
  "categories": [
    {"slug": "dompet", "name": "Dompet"},
    {"slug": "tas", "name": "Tas"}
  ],
  "products": [
    {
      "id": "wallet-a", "slug": "wallet-a", "sku": "SKU-A", "name": "Wallet A",
      "description": "dompet", "category": "dompet", "categories": ["dompet"],
      "price": 100000, "compare_at_price": 120000, "currency": "IDR",
      "stock_status": "in_stock", "image_url": "https://img.example/a.jpg",
      "source_url": "https://example.test/a", "updated_at": "2026-01-01T00:00:00Z"
    },
    {
      "id": "bag-b", "slug": "bag-b", "sku": "SKU-B", "name": "Bag B",
      "description": "tas", "category": "tas", "categories": ["tas"],
      "price": 200000, "compare_at_price": 0, "currency": "IDR",
      "stock_status": "in_stock", "image_url": "https://img.example/b.jpg",
      "source_url": "https://example.test/b", "updated_at": "2026-01-02T00:00:00Z"
    }
  ]
}`

func writeSeed(t *testing.T) (seedPath, storePath string) {
	t.Helper()
	dir := t.TempDir()
	seedPath = filepath.Join(dir, "catalog.json")
	storePath = filepath.Join(dir, "catalog.local.json")
	if err := os.WriteFile(seedPath, []byte(seedJSON), 0o644); err != nil {
		t.Fatal(err)
	}
	return seedPath, storePath
}

func newTestStore(t *testing.T) (*Repository, string, string) {
	t.Helper()
	seed, store := writeSeed(t)
	repo, err := Open(seed, store)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	return repo, seed, store
}

func draftInput(slug string) product.Product {
	return product.Product{
		Slug:        slug,
		SKU:         "SKU-" + slug,
		Name:        "Produk " + slug,
		Description: "deskripsi",
		Category:    product.CategoryRef{Slug: "dompet", Name: "Dompet"},
		Categories:  []product.CategoryRef{{Slug: "dompet", Name: "Dompet"}},
		Price:       50000,
		Currency:    "IDR",
		StockStatus: product.StockInStock,
		Status:      product.StatusDraft,
	}
}

func TestOpenSeedsAndAssignsStableIDs(t *testing.T) {
	repo, seed, store := newTestStore(t)
	if got := repo.Len(); got != 2 {
		t.Fatalf("Len = %d, ingin 2", got)
	}
	all, err := repo.All(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	first := all[0]
	if first.ID == 0 {
		t.Fatal("ID produk tidak diisi")
	}
	second := all[1]
	if first.ID == second.ID {
		t.Fatalf("ID duplikat: %d", first.ID)
	}

	// Buka ulang: harus membaca store, bukan seed, dan ID tetap.
	reopened, err := Open(seed, store)
	if err != nil {
		t.Fatalf("Open ulang: %v", err)
	}
	got, err := reopened.GetByID(context.Background(), first.ID)
	if err != nil {
		t.Fatal(err)
	}
	if got.Slug != first.Slug {
		t.Errorf("slug = %q, ingin %q", got.Slug, first.Slug)
	}
}

func TestPublicQueriesHideNonPublished(t *testing.T) {
	repo, _, _ := newTestStore(t)
	ctx := context.Background()

	created, err := repo.Create(ctx, draftInput("draft-secret"))
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if created.ID <= 2 {
		t.Fatalf("ID produk baru = %d, ingin > 2", created.ID)
	}

	if _, err := repo.GetBySlug(ctx, "draft-secret"); !errors.Is(err, product.ErrNotFound) {
		t.Errorf("GetBySlug draft err = %v, ingin ErrNotFound", err)
	}
	items, total, err := repo.List(ctx, product.Filter{Page: 1, PageSize: 20})
	if err != nil {
		t.Fatal(err)
	}
	if total != 2 || len(items) != 2 {
		t.Errorf("List publik total=%d len=%d, ingin 2", total, len(items))
	}
	cats, err := repo.Categories(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range cats {
		if c.Slug == "dompet" && c.ProductCount != 1 {
			t.Errorf("count dompet = %d, ingin 1 (draft tidak dihitung)", c.ProductCount)
		}
	}
	all, err := repo.All(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(all) != 2 {
		t.Errorf("All = %d produk, ingin 2", len(all))
	}

	// Admin melihat semua status.
	list, adminTotal, err := repo.ListAll(ctx, product.AdminFilter{Status: product.StatusDraft, Page: 1, PageSize: 20})
	if err != nil {
		t.Fatal(err)
	}
	if adminTotal != 1 || len(list) != 1 || list[0].Slug != "draft-secret" {
		t.Errorf("ListAll draft = %d item (total %d), ingin 1", len(list), adminTotal)
	}
}

func TestAdminMutationsPersistAndValidate(t *testing.T) {
	repo, seed, store := newTestStore(t)
	ctx := context.Background()

	if _, err := repo.Create(ctx, draftInput("wallet-a")); !errors.Is(err, product.ErrConflict) {
		t.Errorf("Create slug duplikat err = %v, ingin ErrConflict", err)
	}
	if _, err := repo.Create(ctx, draftInput("wallet-a")); !errors.Is(err, product.ErrConflict) {
		t.Errorf("Create duplikat kedua err = %v, ingin ErrConflict", err)
	}
	dupSKU := draftInput("sku-sama")
	dupSKU.SKU = "SKU-A"
	if _, err := repo.Create(ctx, dupSKU); !errors.Is(err, product.ErrConflict) {
		t.Errorf("Create SKU duplikat err = %v, ingin ErrConflict", err)
	}

	created, err := repo.Create(ctx, draftInput("baru"))
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	// Persistensi: reload dari store harus melihat produk baru.
	reloaded, err := Open(seed, store)
	if err != nil {
		t.Fatal(err)
	}
	got, err := reloaded.GetByID(ctx, created.ID)
	if err != nil {
		t.Fatalf("GetByID setelah reload: %v", err)
	}
	if got.Status != product.StatusDraft || got.SKU != "SKU-baru" {
		t.Errorf("produk reload = %+v", got)
	}

	// Update status ke published lalu ubah nama.
	got.Name = "Nama Baru"
	got.Status = product.StatusPublished
	updated, err := repo.Update(ctx, got)
	if err != nil {
		t.Fatalf("Update: %v", err)
	}
	if updated.Name != "Nama Baru" || updated.Status != product.StatusPublished {
		t.Errorf("Update hasil = %+v", updated)
	}
	if _, err := repo.GetBySlug(ctx, "baru"); err != nil {
		t.Errorf("GetBySlug published err = %v", err)
	}

	// Archive -> soft delete dan idempoten.
	archived, err := repo.Archive(ctx, created.ID)
	if err != nil {
		t.Fatalf("Archive: %v", err)
	}
	if archived.Status != product.StatusArchived {
		t.Errorf("status arsip = %q", archived.Status)
	}
	if _, err := repo.Archive(ctx, created.ID); err != nil {
		t.Errorf("Archive kedua err = %v, ingin nil", err)
	}
	if _, err := repo.GetBySlug(ctx, "baru"); !errors.Is(err, product.ErrNotFound) {
		t.Errorf("GetBySlug archived err = %v, ingin ErrNotFound", err)
	}
	if _, err := repo.Archive(ctx, 99999); !errors.Is(err, product.ErrNotFound) {
		t.Errorf("Archive id tidak ada err = %v, ingin ErrNotFound", err)
	}

	// Delete permanen menghapus produk dan relasinya dari store.
	if err := repo.Delete(ctx, created.ID); err != nil {
		t.Fatalf("Delete: %v", err)
	}
	if _, err := repo.GetByID(ctx, created.ID); !errors.Is(err, product.ErrNotFound) {
		t.Errorf("GetByID setelah Delete err = %v, ingin ErrNotFound", err)
	}
	if err := repo.Delete(ctx, created.ID); !errors.Is(err, product.ErrNotFound) {
		t.Errorf("Delete kedua err = %v, ingin ErrNotFound", err)
	}
	reloaded, err = Open(seed, store)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := reloaded.GetByID(ctx, created.ID); !errors.Is(err, product.ErrNotFound) {
		t.Errorf("GetByID setelah reload Delete err = %v, ingin ErrNotFound", err)
	}
}

func TestReadOnlyRepositoryRejectsWrites(t *testing.T) {
	seed, _ := writeSeed(t)
	repo, err := New(seed)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := repo.Create(context.Background(), draftInput("x")); err == nil {
		t.Fatal("Create pada repo read-only seharusnya error")
	}
}

func TestOpenRejectsSameSeedAndStore(t *testing.T) {
	seed, _ := writeSeed(t)
	if _, err := Open(seed, seed); err == nil {
		t.Fatal("Open dengan seed == store seharusnya error")
	}
}
