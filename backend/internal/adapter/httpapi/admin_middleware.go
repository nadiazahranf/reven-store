package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/reven-store/backend/internal/domain/identity"
	"github.com/reven-store/backend/internal/domain/product"
	adminuc "github.com/reven-store/backend/internal/usecase/admin"
	"github.com/reven-store/backend/internal/usecase/auth"
)

const (
	adminCookieName  = "reven_admin_session"
	adminCookiePath  = "/api/admin"
	adminMaxBody     = 1 << 20
	loginMaxFailures = 5
	loginFailWindow  = 15 * time.Minute
)

// AdminOptions adalah dependency admin yang diberikan composition root.
// Auth atau Products nil berarti admin dinonaktifkan (503 admin_disabled).
type AdminOptions struct {
	Auth          *auth.Service
	Products      *adminuc.ProductService
	Media         *adminuc.MediaService
	Origins       []string
	SessionTTL    time.Duration
	SecureCookies bool
}

type adminAPI struct {
	enabled       bool
	auth          *auth.Service
	products      *adminuc.ProductService
	media         *adminuc.MediaService
	log           *slog.Logger
	sessionTTL    time.Duration
	secureCookies bool
	origins       map[string]struct{}
	loginLimiter  *loginGuard
}

type adminPrincipalKey struct{}

func newAdminAPI(opts *AdminOptions, log *slog.Logger) *adminAPI {
	a := &adminAPI{
		log:          log,
		sessionTTL:   12 * time.Hour,
		origins:      make(map[string]struct{}),
		loginLimiter: newLoginGuard(),
	}
	if opts != nil {
		a.origins = make(map[string]struct{}, len(opts.Origins))
		for _, o := range opts.Origins {
			if o = strings.TrimSpace(o); o != "" {
				a.origins[o] = struct{}{}
			}
		}
		a.secureCookies = opts.SecureCookies
		if opts.SessionTTL > 0 {
			a.sessionTTL = opts.SessionTTL
		}
		if opts.Auth != nil && opts.Products != nil && opts.Media != nil {
			a.enabled = true
			a.auth = opts.Auth
			a.products = opts.Products
			a.media = opts.Media
		}
	}
	return a
}

// withAdminNoStore mencegah browser/proxy menyimpan response admin.
func (a *adminAPI) withNoStore(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		next.ServeHTTP(w, r)
	})
}

// protect membungkus handler yang wajib login admin.
func (a *adminAPI) protect(next http.HandlerFunc) http.Handler {
	return a.withNoStore(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !a.enabled {
			writeAdminError(w, r, http.StatusServiceUnavailable, "admin_disabled",
				"fitur admin belum dikonfigurasi")
			return
		}
		cookie, err := r.Cookie(adminCookieName)
		if err != nil || strings.TrimSpace(cookie.Value) == "" {
			writeError(w, r, a.log, auth.ErrUnauthorized)
			return
		}
		session, err := a.auth.Authenticate(r.Context(), cookie.Value)
		if err != nil {
			writeError(w, r, a.log, err)
			return
		}
		ctx := context.WithValue(r.Context(), adminPrincipalKey{}, identity.Principal{Email: session.Email})
		next.ServeHTTP(w, r.WithContext(ctx))
	}))
}

// protectWrite membungkus handler tulis yang wajib login dan Origin tepercaya.
func (a *adminAPI) protectWrite(next http.HandlerFunc) http.Handler {
	return a.protect(func(w http.ResponseWriter, r *http.Request) {
		if !a.checkOrigin(w, r) {
			return
		}
		next(w, r)
	})
}

func (a *adminAPI) disabled(w http.ResponseWriter, r *http.Request) bool {
	if a.enabled {
		return false
	}
	writeAdminError(w, r, http.StatusServiceUnavailable, "admin_disabled", "fitur admin belum dikonfigurasi")
	return true
}

func (a *adminAPI) checkOrigin(w http.ResponseWriter, r *http.Request) bool {
	switch r.Method {
	case http.MethodGet, http.MethodHead, http.MethodOptions:
		return true
	}
	origin := strings.TrimSpace(r.Header.Get("Origin"))
	if origin == "" {
		return true
	}
	if _, ok := a.origins[origin]; ok {
		return true
	}
	// Same-origin request di balik reverse proxy: host origin sama dengan Host.
	if u, err := url.Parse(origin); err == nil && u.Host != "" && strings.EqualFold(u.Host, r.Host) {
		return true
	}
	writeAdminError(w, r, http.StatusForbidden, "forbidden_origin", "origin permintaan tidak diizinkan")
	return false
}

func (a *adminAPI) setSessionCookie(w http.ResponseWriter, token string, expires time.Time) {
	http.SetCookie(w, &http.Cookie{
		Name:     adminCookieName,
		Value:    token,
		Path:     adminCookiePath,
		Expires:  expires,
		MaxAge:   int(time.Until(expires).Seconds()),
		HttpOnly: true,
		Secure:   a.secureCookies,
		SameSite: http.SameSiteLaxMode,
	})
}

func (a *adminAPI) clearSessionCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     adminCookieName,
		Value:    "",
		Path:     adminCookiePath,
		Expires:  time.Unix(1, 0).UTC(),
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   a.secureCookies,
		SameSite: http.SameSiteLaxMode,
	})
}

func decodeAdminBody(w http.ResponseWriter, r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, adminMaxBody)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			return errPayloadTooLarge
		}
		return errors.Join(product.ErrInvalidInput, errors.New("body JSON tidak valid"))
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return errors.Join(product.ErrInvalidInput, errors.New("body harus berisi satu objek JSON"))
	}
	return nil
}

func principalFromContext(ctx context.Context) (identity.Principal, bool) {
	p, ok := ctx.Value(adminPrincipalKey{}).(identity.Principal)
	return p, ok
}

func writeAdminError(w http.ResponseWriter, r *http.Request, status int, code, message string) {
	writeJSON(w, status, errorEnvelope{
		Error:     ErrorPayload{Code: code, Message: message},
		RequestID: requestIDFrom(r.Context()),
	})
}

// loginGuard membatasi percobaan login gagal per kunci (IP + email).
type loginGuard struct {
	mu        sync.Mutex
	entries   map[string]*loginAttempt
	lastSweep time.Time
	now       func() time.Time
}

type loginAttempt struct {
	failures     int
	resetAt      time.Time
	blockedUntil time.Time
}

func newLoginGuard() *loginGuard {
	return &loginGuard{
		entries:   make(map[string]*loginAttempt),
		lastSweep: time.Now(),
		now:       func() time.Time { return time.Now() },
	}
}

func (g *loginGuard) allow(key string) (bool, time.Duration) {
	g.mu.Lock()
	defer g.mu.Unlock()
	now := g.now()
	g.sweepLocked(now)
	entry, ok := g.entries[key]
	if !ok {
		return true, 0
	}
	if !now.Before(entry.resetAt) {
		delete(g.entries, key)
		return true, 0
	}
	if entry.blockedUntil.After(now) {
		return false, entry.blockedUntil.Sub(now)
	}
	return true, 0
}

func (g *loginGuard) fail(key string) {
	g.mu.Lock()
	defer g.mu.Unlock()
	now := g.now()
	entry, ok := g.entries[key]
	if !ok || !now.Before(entry.resetAt) {
		entry = &loginAttempt{resetAt: now.Add(loginFailWindow)}
		g.entries[key] = entry
	}
	entry.failures++
	if entry.failures >= loginMaxFailures {
		entry.blockedUntil = now.Add(loginFailWindow)
		entry.resetAt = entry.blockedUntil
	}
}

func (g *loginGuard) reset(key string) {
	g.mu.Lock()
	defer g.mu.Unlock()
	delete(g.entries, key)
}

func (g *loginGuard) sweepLocked(now time.Time) {
	if now.Sub(g.lastSweep) < 10*time.Minute {
		return
	}
	for key, entry := range g.entries {
		if !now.Before(entry.resetAt) {
			delete(g.entries, key)
		}
	}
	g.lastSweep = now
}

func loginKey(r *http.Request, email string) string {
	return clientIP(r) + "|" + strings.ToLower(strings.TrimSpace(email))
}

func retryAfterSeconds(d time.Duration) string {
	seconds := int((d + time.Second - 1) / time.Second)
	if seconds < 1 {
		seconds = 1
	}
	return strconv.Itoa(seconds)
}
