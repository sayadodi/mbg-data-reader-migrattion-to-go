package mbg

import (
	"net/http"
	"strings"

	"go.laravel.com/config"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/models"
	"app/services"
)

func IsDevFullAccess(r *web.Request) bool {
	if !r.HasSession() {
		return false
	}
	user := models.CurrentUser(r)
	if user == nil || !user.IsDeveloper() {
		return false
	}
	enabled, ok := r.Session().Value[bool](models.SessionDevFullAccessKey)
	return ok && enabled
}

func SetDevFullAccess(r *web.Request, enabled bool) {
	if !r.HasSession() {
		return
	}
	if enabled {
		r.Session().Put(models.SessionDevFullAccessKey, true)
	} else {
		r.Session().Forget(models.SessionDevFullAccessKey)
	}
}

func CanManageVillage(r *web.Request) bool {
	user := models.CurrentUser(r)
	if user == nil {
		return false
	}
	return user.IsSuperAdmin() || (user.IsDeveloper() && IsDevFullAccess(r))
}

type SecurityHeaders struct{}

func (SecurityHeaders) Handle(r *web.Request, next web.Next) *web.Response {
	res := next(r)

	res.Header.Del("X-Powered-By")
	res.Header.Set("X-Frame-Options", "DENY")
	res.Header.Set("X-Content-Type-Options", "nosniff")
	res.Header.Set("Referrer-Policy", "strict-origin-when-cross-origin")

	if res.Status < 300 || res.Status >= 400 {
		res.Header.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()")
		res.Header.Set("Cross-Origin-Opener-Policy", "same-origin")
		res.Header.Set("Content-Security-Policy", buildCSP(r))
	}

	if r.IsSecure() {
		res.Header.Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
	}

	if r.HasSession() {
		if user := models.CurrentUser(r); user != nil && res.Header.Get("Content-Disposition") == "" {
			res.Header.Set("Cache-Control", "no-store, no-cache, must-revalidate, private")
			res.Header.Set("Pragma", "no-cache")
		}
	}

	return res
}

func buildCSP(r *web.Request) string {
	cfg := config.From(r)
	if cfg != nil && cfg.App.Env == config.Local {
		return "default-src 'self'; " +
			"script-src 'self' 'unsafe-inline' 'unsafe-eval' http://localhost:* http://127.0.0.1:*; " +
			"style-src 'self' 'unsafe-inline' https://fonts.googleapis.com http://localhost:* http://127.0.0.1:*; " +
			"font-src 'self' https://fonts.gstatic.com data:; " +
			"img-src 'self' data: blob:; " +
			"connect-src 'self' http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*; " +
			"object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
	}
	return "default-src 'self'; " +
		"script-src 'self' 'unsafe-inline'; " +
		"style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
		"font-src 'self' https://fonts.gstatic.com data:; " +
		"img-src 'self' data: blob:; " +
		"connect-src 'self'; " +
		"object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
}

type CheckMaintenance struct{}

func (CheckMaintenance) Handle(r *web.Request, next web.Next) *web.Response {
	svc := services.From(r)
	if svc == nil || svc.Maintenance == nil {
		return next(r)
	}

	st := svc.Maintenance.State()
	if !st.Enabled {
		return next(r)
	}

	if isMaintenanceBypassPath(r, r.URL.Path) {
		return next(r)
	}

	if r.HasSession() {
		if user := models.CurrentUser(r); user != nil && user.IsDeveloper() {
			return next(r)
		}
	}

	if strings.HasPrefix(r.URL.Path, "/api/") || wantsJSON(r) {
		res := web.JSON(map[string]any{
			"ok":          false,
			"maintenance": true,
			"message":     st.Message,
			"eta":         st.ETA,
		}).WithStatus(http.StatusServiceUnavailable)
		res.Header.Set("Retry-After", "300")
		res.Header.Set("Cache-Control", "no-store, no-cache, must-revalidate")
		return res
	}

	res := inertia.Render("Error", inertia.Props{
		"status":      http.StatusServiceUnavailable,
		"maintenance": true,
		"message":     st.Message,
		"eta":         st.ETA,
		"enabled_at":  st.EnabledAt,
	}).WithStatus(http.StatusServiceUnavailable)
	res.Header.Set("Retry-After", "300")
	res.Header.Set("Cache-Control", "no-store, no-cache, must-revalidate")
	return res
}

func isMaintenanceBypassPath(r *web.Request, path string) bool {
	p := PathsFrom(r)
	if path == p.Login || path == p.Logout || path == p.KeepAlive || path == "/up" ||
		path == "/api/telegram/backup-webhook" || path == p.DevMonitor || strings.HasPrefix(path, p.DevMonitor+"/") {
		return true
	}
	return false
}

func wantsJSON(r *web.Request) bool {
	accept := r.Header.Get("Accept")
	return strings.Contains(accept, "application/json") && r.Header.Get("X-Inertia") == ""
}

type RequireDeveloper struct{}

func (RequireDeveloper) Handle(r *web.Request, next web.Next) *web.Response {
	user := models.CurrentUser(r)
	if user == nil || !user.IsDeveloper() {
		return web.Abort(http.StatusNotFound)
	}
	return next(r)
}

type RequirePosyanduAccess struct{}

func (RequirePosyanduAccess) Handle(r *web.Request, next web.Next) *web.Response {
	p := PathsFrom(r)
	user := models.CurrentUser(r)
	if user == nil {
		return web.Redirect(p.Login)
	}
	if user.IsDeveloper() && !IsDevFullAccess(r) {
		return web.Redirect(p.DevMonitor)
	}
	return next(r)
}

type RequireSuperAdmin struct{}

func (RequireSuperAdmin) Handle(r *web.Request, next web.Next) *web.Response {
	p := PathsFrom(r)
	user := models.CurrentUser(r)
	if user == nil {
		return web.Redirect(p.Login)
	}
	if !CanManageVillage(r) {
		return web.Abort(http.StatusForbidden)
	}
	return next(r)
}
