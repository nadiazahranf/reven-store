package product

// Category adalah kategori katalog beserta jumlah produk aktif.
type Category struct {
	Slug         string
	Name         string
	Description  string
	ProductCount int
}

// Sort menentukan urutan daftar produk.
type Sort string

const (
	SortNewest    Sort = "newest"
	SortPriceAsc  Sort = "price_asc"
	SortPriceDesc Sort = "price_desc"
	SortNameAsc   Sort = "name_asc"
)

// SortFrom menerjemahkan string menjadi Sort yang valid.
// Nilai kosong dianggap SortNewest; nilai asing mengembalikan false.
func SortFrom(s string) (Sort, bool) {
	switch Sort(s) {
	case "", SortNewest:
		return SortNewest, true
	case SortPriceAsc:
		return SortPriceAsc, true
	case SortPriceDesc:
		return SortPriceDesc, true
	case SortNameAsc:
		return SortNameAsc, true
	default:
		return SortNewest, false
	}
}

// Batas pagination. Angka ini juga dipakai handler untuk validasi.
const (
	DefaultPageSize      = 12
	AdminDefaultPageSize = 20
	MaxPageSize          = 60
)

// Filter adalah kriteria pencarian katalog yang sudah tervalidasi bentuknya.
type Filter struct {
	Category string
	Query    string
	Sort     Sort
	Page     int
	PageSize int
}

// Offset menghitung offset baris untuk query database.
func (f Filter) Offset() int {
	if f.Page < 1 {
		return 0
	}
	return (f.Page - 1) * f.PageSize
}

// AdminFilter adalah kriteria daftar produk admin (semua status).
type AdminFilter struct {
	Status   Status
	Category string
	Query    string
	Page     int
	PageSize int
}

// Offset menghitung offset baris untuk query database.
func (f AdminFilter) Offset() int {
	if f.Page < 1 {
		return 0
	}
	return (f.Page - 1) * f.PageSize
}

// Page adalah metadata pagination yang dikembalikan ke klien.
type Page struct {
	Page       int
	PageSize   int
	Total      int
	TotalPages int
}

// NewPage menghitung metadata pagination dari total baris.
func NewPage(page, pageSize, total int) Page {
	if pageSize <= 0 {
		pageSize = DefaultPageSize
	}
	if page < 1 {
		page = 1
	}
	totalPages := 0
	if total > 0 {
		totalPages = (total + pageSize - 1) / pageSize
	}
	return Page{Page: page, PageSize: pageSize, Total: total, TotalPages: totalPages}
}
