package sessions

import (
	"fmt"

	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/mbg"
	"app/models"
)

type LoginForm struct {
	Email    string `json:"email" transform:"lowercase"`
	Password string `json:"password"`
	Remember bool   `json:"remember"`
}

func (f *LoginForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Email, rule.Required, rule.Email),
		rule.Field(&f.Password, rule.Required),
	)
}

func Create(r *web.Request) *web.Response {
	return inertia.Render("Auth/Login")
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[LoginForm]()
	if err != nil {
		return web.Fail(err)
	}

	user, err := auth.Validate[models.User](r, form.Email, form.Password)
	if err != nil {
		return web.Fail(err)
	}
	if user == nil {
		return web.Invalid("email", "Email atau kata sandi tidak sesuai.")
	}

	if err := auth.Login(r, user, form.Remember); err != nil {
		return web.Fail(err)
	}

	mbg.SetDevFullAccess(r, false)

	models.RecordActivity(r, user, user.DusunID, nil, "auth.login", fmt.Sprintf("Login berhasil (%s)", user.Role))

	p := mbg.PathsFrom(r)
	if user.IsDeveloper() {
		return web.Redirect(p.DevMonitor)
	}

	return web.Redirect(p.Dashboard)
}

func Destroy(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	if user != nil {
		models.RecordActivity(r, user, user.DusunID, nil, "auth.logout", "Keluar dari aplikasi")
	}

	mbg.SetDevFullAccess(r, false)

	if err := auth.Logout(r); err != nil {
		return web.Fail(err)
	}

	inertia.ClearHistory(r)

	return web.Redirect(mbg.PathsFrom(r).Login)
}

func KeepAlive(r *web.Request) *web.Response {
	return web.JSON(map[string]any{"ok": true})
}
