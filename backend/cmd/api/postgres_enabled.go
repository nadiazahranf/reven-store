//go:build postgres

package main

import "github.com/reven-store/backend/internal/adapter/storage/postgres"

// newPostgresRepository memilih adapter Postgres (hanya tersedia dengan build tag).
func newPostgresRepository(dsn string) (closeableRepo, error) {
	return postgres.Open(dsn)
}
