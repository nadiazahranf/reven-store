package catalog_test

import (
	"context"
	"errors"
	"testing"

	"github.com/reven-store/backend/internal/domain/product"
	"github.com/reven-store/backend/internal/usecase/catalog"
)

type fakeRepo struct {
	products []product.Product
	cats     []product.Category
}

func (f *fakeRepo) List(_ context.Context, flt product.Filter) ([]product.Product, int, error) {
	out := make([]product.Product, 0, len(f.products))
	for _, p := range f.products {
		if flt.Category != "" && p.Category.Slug != flt.Category {
			continue
		}
		out = append(out, p)
	}
	return out, len(out), nil
}

func (f *fakeRepo) GetBySlug(_ context.Context, slug string) (product.Product, error) {
	for _, p := range f.products {
		if p.Slug == slug {
			return p, nil
		}
	}
	return product.Product{}, product.ErrNotFound
}

func (f *fakeRepo) Related(_ context.Context, p product.Product, limit int) ([]product.Product, error) {
	out := []product.Product{}
	for _, other := range f.products {
		if other.Slug != p.Slug && other.Category.Slug == p.Category.Slug && len(out) < limit {
			out = append(out, other)
		}
	}
	return out, nil
}

func (f *fakeRepo) Categories(context.Context) ([]product.Category, error) { return f.cats, nil }
func (f *fakeRepo) All(context.Context) ([]product.Product, error)         { return f.products, nil }

func newService() (*catalog.Service, *fakeRepo) {
	repo := &fakeRepo{
		cats: []product.Category{{Slug: "dompet", Name: "Dompet"}},
		products: []product.Product{
			{Slug: "a", Name: "A", Price: 100000, CompareAtPrice: 200000, StockStatus: product.StockInStock,
				Category: product.CategoryRef{Slug: "dompet", Name: "Dompet"}, ImageURL: "x"},
			{Slug: "b", Name: "B", Price: 300000, StockStatus: product.StockInStock,
				Category: product.CategoryRef{Slug: "dompet", Name: "Dompet"}, ImageURL: "y"},
		},
	}
	return catalog.NewService(repo), repo
}

func TestListProducts_Defaults(t *testing.T) {
	svc, _ := newService()
	items, page, err := svc.ListProducts(context.Background(), product.Filter{})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(items) != 2 {
		t.Fatalf("items = %d, want 2", len(items))
	}
	if page.Page != 1 || page.PageSize != product.DefaultPageSize {
		t.Fatalf("page = %+v", page)
	}
	if page.TotalPages != 1 {
		t.Fatalf("total pages = %d, want 1", page.TotalPages)
	}
}

func TestListProducts_UnknownCategory(t *testing.T) {
	svc, _ := newService()
	_, _, err := svc.ListProducts(context.Background(), product.Filter{Category: "sepatu"})
	if !errors.Is(err, product.ErrUnknownCategory) {
		t.Fatalf("err = %v, want ErrUnknownCategory", err)
	}
}

func TestListProducts_InvalidSort(t *testing.T) {
	svc, _ := newService()
	_, _, err := svc.ListProducts(context.Background(), product.Filter{Sort: "termurah"})
	if !errors.Is(err, product.ErrInvalidInput) {
		t.Fatalf("err = %v, want ErrInvalidInput", err)
	}
}

func TestListProducts_ShortQuery(t *testing.T) {
	svc, _ := newService()
	_, _, err := svc.ListProducts(context.Background(), product.Filter{Query: "a"})
	if !errors.Is(err, product.ErrInvalidInput) {
		t.Fatalf("err = %v, want ErrInvalidInput", err)
	}
}

func TestListProducts_ClampsPageSize(t *testing.T) {
	svc, _ := newService()
	_, page, err := svc.ListProducts(context.Background(), product.Filter{PageSize: 500})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if page.PageSize != product.MaxPageSize {
		t.Fatalf("page size = %d, want %d", page.PageSize, product.MaxPageSize)
	}
}

func TestGetProduct_NotFound(t *testing.T) {
	svc, _ := newService()
	_, _, err := svc.GetProduct(context.Background(), "tidak-ada")
	if !errors.Is(err, product.ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound", err)
	}
}

func TestGetProduct_EmptySlug(t *testing.T) {
	svc, _ := newService()
	if _, _, err := svc.GetProduct(context.Background(), "  "); !errors.Is(err, product.ErrInvalidInput) {
		t.Fatalf("err = %v, want ErrInvalidInput", err)
	}
}

func TestGetProduct_Related(t *testing.T) {
	svc, _ := newService()
	p, related, err := svc.GetProduct(context.Background(), "a")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if p.Slug != "a" {
		t.Fatalf("slug = %s", p.Slug)
	}
	if len(related) != 1 || related[0].Slug != "b" {
		t.Fatalf("related = %+v", related)
	}
}

func TestStats(t *testing.T) {
	svc, _ := newService()
	st, err := svc.Stats(context.Background())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if st.Total != 2 || st.Discounted != 1 {
		t.Fatalf("stats = %+v", st)
	}
	if st.PriceMin != 100000 || st.PriceMax != 300000 || st.PriceAvg != 200000 {
		t.Fatalf("price stats = %+v", st)
	}
	if st.ByCategory["dompet"] != 2 {
		t.Fatalf("by category = %+v", st.ByCategory)
	}
}
