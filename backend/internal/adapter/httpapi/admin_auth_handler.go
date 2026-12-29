package httpapi

import (
	"errors"
	"net/http"

	"github.com/reven-store/backend/internal/usecase/auth"
)

// login menangani POST /api/admin/login.
func (a *adminAPI) login(w http.ResponseWriter, r *http.Request) {
	if !a.checkOrigin(w, r) {
		return
	}
	if a.disabled(w, r) {
		return
	}
	var req adminLoginRequest
	if err := decodeAdminBody(w, r, &req); err != nil {
		writeError(w, r, a.log, err)
		return
	}
	key := loginKey(r, req.Email)
	if ok, wait := a.loginLimiter.allow(key); !ok {
		w.Header().Set("Retry-After", retryAfterSeconds(wait))
		writeAdminError(w, r, http.StatusTooManyRequests, "rate_limited",
			"terlalu banyak percobaan login, coba lagi nanti")
		return
	}
	token, session, err := a.auth.Login(r.Context(), req.Email, req.Password)
	if err != nil {
		if errors.Is(err, auth.ErrInvalidCredentials) {
			a.loginLimiter.fail(key)
		}
		writeError(w, r, a.log, err)
		return
	}
	a.loginLimiter.reset(key)
	a.setSessionCookie(w, token, session.ExpiresAt)
	writeJSON(w, http.StatusOK, dataEnvelope{Data: adminMeDTO{Email: session.Email}})
}

// logout menangani POST /api/admin/logout. Selalu menghapus cookie.
func (a *adminAPI) logout(w http.ResponseWriter, r *http.Request) {
	if !a.checkOrigin(w, r) {
		return
	}
	if a.disabled(w, r) {
		return
	}
	if cookie, err := r.Cookie(adminCookieName); err == nil && cookie.Value != "" {
		if err := a.auth.Logout(r.Context(), cookie.Value); err != nil {
			writeError(w, r, a.log, err)
			return
		}
	}
	a.clearSessionCookie(w)
	writeJSON(w, http.StatusNoContent, nil)
}

// me menangani GET /api/admin/me (wajib login).
func (a *adminAPI) me(w http.ResponseWriter, r *http.Request) {
	principal, ok := principalFromContext(r.Context())
	if !ok {
		writeAdminError(w, r, http.StatusUnauthorized, "unauthorized", "sesi tidak valid atau sudah berakhir")
		return
	}
	writeJSON(w, http.StatusOK, dataEnvelope{Data: adminMeDTO{Email: principal.Email}})
}
