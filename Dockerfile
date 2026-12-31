# syntax=docker/dockerfile:1
# Build context: root repo (docker build -t reven-api .)

FROM golang:1.22-alpine AS build
WORKDIR /src/backend
ARG VERSION=dev
RUN apk add --no-cache ca-certificates
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
# Sertakan tag postgres agar STORAGE_DRIVER=postgres bisa dipakai di runtime.
RUN CGO_ENABLED=0 GOOS=linux go build -tags postgres -trimpath \
    -ldflags "-s -w -X main.version=${VERSION}" \
    -o /out/reven-api ./cmd/api

FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata \
    && addgroup -S -g 10001 reven \
    && adduser -S -D -H -u 10001 -G reven reven \
    && mkdir -p /app/data /data/uploads \
    && chown -R reven:reven /app /data

WORKDIR /app
COPY --from=build /out/reven-api /app/reven-api
COPY --chown=reven:reven data/catalog.json /app/data/catalog.json

# Path default container. PORT dibaca otomatis oleh config (fallback :8080).
# Untuk produksi, set APP_ENV=production, CORS_ALLOWED_ORIGINS, dan kredensial admin.
ENV CATALOG_PATH=/app/data/catalog.json \
    JSON_STORE_PATH=/data/catalog.local.json \
    UPLOAD_DIR=/data/uploads

EXPOSE 8080
USER reven

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${PORT:-8080}/api/v1/healthz" || exit 1

ENTRYPOINT ["/app/reven-api"]
