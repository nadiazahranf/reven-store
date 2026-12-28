// Package identity berisi nilai inti untuk identitas admin dan sesi login.
package identity

import "time"

// Principal adalah admin yang sedang terautentikasi.
type Principal struct {
	Email string
}

// Session adalah sesi login yang disimpan berdasarkan hash token.
type Session struct {
	Email     string
	ExpiresAt time.Time
}
