//go:build !postgres

package main

import "errors"

// newPostgresRepository tersedia sebagai stub bila binary tidak dibuild dengan
// tag `postgres`, sehingga default build tetap tanpa dependency eksternal.
func newPostgresRepository(string) (closeableRepo, error) {
	return nil, errors.New("adapter postgres tidak aktif: build dengan `go build -tags postgres` setelah `go get github.com/jackc/pgx/v5`")
}
