# Makefile backend — target yang sering dipakai.
.DEFAULT_GOAL := help
BINARY_API := bin/reven-api
BINARY_MCP := bin/reven-mcp
VERSION ?= dev
LDFLAGS := -X main.version=$(VERSION)

## help: tampilkan daftar target
.PHONY: help
help:
	@echo "Target yang tersedia:"
	@echo "  make run       jalankan REST API (driver json)"
	@echo "  make mcp       jalankan MCP server di stdio"
	@echo "  make build     build binary api + mcp ke bin/"
	@echo "  make test      unit test"
	@echo "  make vet       static check"
	@echo "  make fmt       format seluruh kode"
	@echo "  make cover     coverage report"
	@echo "  make seed      tulis seed.sql dari ../data/catalog.json"
	@echo "  make smoke     smoke test MCP (butuh build + node)"
	@echo "  make migrate   petunjuk menjalankan migrasi"
	@echo "  make clean     hapus artefak build"

## run: jalankan REST API (driver json)
.PHONY: run
run:
	go run ./cmd/api

## mcp: jalankan MCP server di stdio
.PHONY: mcp
mcp:
	go run ./cmd/mcp

## build: build kedua binary ke bin/
.PHONY: build
build:
	go build -trimpath -ldflags "$(LDFLAGS)" -o $(BINARY_API) ./cmd/api
	go build -trimpath -ldflags "$(LDFLAGS)" -o $(BINARY_MCP) ./cmd/mcp

## test: unit test
.PHONY: test
test:
	go test ./... -count=1

## vet: static check
.PHONY: vet
vet:
	go vet ./...

## fmt: format seluruh kode
.PHONY: fmt
fmt:
	gofmt -l -w .

## cover: coverage report
.PHONY: cover
cover:
	go test ./... -coverprofile=coverage.out
	go tool cover -func=coverage.out

## seed: tulis seed.sql (review dulu sebelum dijalankan)
.PHONY: seed
seed:
	go run ./cmd/seed -out seed.sql
	@echo "seed.sql dibuat. Jalankan: psql \"$$DATABASE_URL\" -v ON_ERROR_STOP=1 -f seed.sql"

## smoke: smoke test kontrak MCP
.PHONY: smoke
smoke: build
	node ../tools/mcp-smoke.mjs ./$(BINARY_MCP)

## migrate: petunjuk migrasi
.PHONY: migrate
migrate:
	@echo "Jalankan manual:"
	@echo "  psql \"$$DATABASE_URL\" -v ON_ERROR_STOP=1 -f migrations/0001_init.up.sql"
	@echo "  psql \"$$DATABASE_URL\" -v ON_ERROR_STOP=1 -f migrations/0002_content.up.sql"
	@echo "  psql \"$$DATABASE_URL\" -v ON_ERROR_STOP=1 -f migrations/0003_admin_products.up.sql"
	@echo "  psql \"$$DATABASE_URL\" -v ON_ERROR_STOP=1 -f migrations/0004_product_specifications.up.sql"

## clean: hapus artefak build
.PHONY: clean
clean:
	rm -rf bin coverage.out seed.sql
