package product

import "strconv"

// DiscountPercent menghitung diskon bulat dari harga jual dan harga coret.
// Mengembalikan 0 bila harga coret tidak lebih besar dari harga jual.
func DiscountPercent(price, compareAt int64) int {
	if compareAt <= 0 || price <= 0 || compareAt <= price {
		return 0
	}
	return int((compareAt - price) * 100 / compareAt)
}

// FormatRupiah memformat nominal rupiah utuh menjadi "Rp 1.030.000".
// Semua uang di sistem ini adalah integer rupiah (tanpa sen).
func FormatRupiah(amount int64) string {
	neg := amount < 0
	if neg {
		amount = -amount
	}
	digits := strconv.FormatInt(amount, 10)
	sep := len(digits) % 3
	var out []byte
	for i := 0; i < len(digits); i++ {
		if i > 0 && (i-sep)%3 == 0 {
			out = append(out, '.')
		}
		out = append(out, digits[i])
	}
	if neg {
		return "Rp -" + string(out)
	}
	return "Rp " + string(out)
}
