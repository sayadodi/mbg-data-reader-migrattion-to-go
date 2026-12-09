package models

import (
	"context"
	"time"

	"go.laravel.com/auth"
)

const (
	RoleSuperAdmin   = "super_admin"
	RolePetugasDusun = "petugas_dusun"
	RoleDeveloper    = "developer"

	SessionDevFullAccessKey = "mbg_dev_full_access"
)

type User struct {
	ID              int64      `json:"id"`
	Name            string     `json:"name"`
	Email           string     `json:"email"`
	EmailVerifiedAt *time.Time `json:"email_verified_at"`
	Password        string     `json:"-"`
	Role            string     `json:"role" db:",default"`
	DusunID         *int64     `json:"dusun_id"`
	RememberToken   *string    `json:"-"`
	CreatedAt       *time.Time `json:"created_at"`
	UpdatedAt       *time.Time `json:"updated_at"`

	Dusun *Dusun `json:"dusun,omitzero" model:"belongs_to,foreign_key=dusun_id"`
}

func CurrentUser(ctx context.Context) *User {
	return auth.User[User](ctx)
}

func (u *User) IsSuperAdmin() bool {
	return u != nil && u.Role == RoleSuperAdmin
}

func (u *User) IsPetugasDusun() bool {
	return u != nil && u.Role == RolePetugasDusun
}

func (u *User) IsDeveloper() bool {
	return u != nil && u.Role == RoleDeveloper
}

func (u *User) EffectiveDusunID() *int64 {
	if u != nil && u.IsPetugasDusun() {
		return u.DusunID
	}
	return nil
}
