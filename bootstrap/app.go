package bootstrap

import (
	"context"
	"fmt"
	"os"
	"strings"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/mysql"
	"go.laravel.com/db/postgres"
	"go.laravel.com/db/sqlite"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/commands"
	"app/database/migrations"
	"app/database/schema"
	"app/database/seeders"
	"app/jobs"
	"app/listeners"
	"app/mbg"
	"app/models"
	"app/resources"
	"app/routes"
	"app/services"
)

func Options() laravel.Options {
	return laravel.Options{
		Routes: laravel.Routes{
			Web:      routes.Web,
			API:      routes.API,
			Channels: routes.Channels,
			Health:   "/up",
		},
		Middleware: func(m *laravel.Middleware, cfg *config.Config) {
			m.Proxies = parseTrustedProxies(os.Getenv("TRUSTED_PROXIES"))

			m.Web.Append(auth.Session[models.User]{})
			m.Web.Append(mbg.SecurityHeaders{})
			m.Web.Append(inertia.Middleware{
				Share:     share,
				ErrorPage: "Error",
			})
			// CheckMaintenance MUST run after inertia.Middleware so 503 can call inertia.Render...
			m.Web.Append(mbg.CheckMaintenance{})

			m.API.Append(mbg.SecurityHeaders{})
		},
		Views: resources.Views,

		Drivers:    []db.Driver{mysql.Driver, sqlite.Driver, postgres.Driver},
		Migrations: migrations.All,
		Schema:     schema.Dumps,
		Seeders:    seeders.All,

		Commands:  commands.All,
		Schedule:  commands.Schedule,
		Listeners: listeners.All,
		Jobs:      jobs.All,

		Services: laravel.BuildServices(services.New),
		Errors: web.Errors{
			Report: reportServerError,
		},
	}
}

func parseTrustedProxies(raw string) []string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return []string{"*"}
	}
	parts := strings.Split(trimmed, ",")
	proxies := make([]string, 0, len(parts))
	for _, p := range parts {
		if v := strings.TrimSpace(p); v != "" {
			proxies = append(proxies, v)
		}
	}
	if len(proxies) == 0 {
		return []string{"*"}
	}
	return proxies
}

func reportServerError(ctx context.Context, err error) {
	if err == nil {
		return
	}
	svc := services.From(ctx)
	if svc == nil || svc.Telegram == nil || !svc.Telegram.CanReportErrors() {
		return
	}
	method, path, actorName, actorRole := "CLI", "-", "Sistem", "system"
	if r, ok := ctx.(*web.Request); ok && r != nil {
		method = r.Method
		if r.URL != nil {
			path = r.URL.Path
		}
		if r.HasSession() {
			if u := models.CurrentUser(r); u != nil {
				actorName = u.Name
				actorRole = u.Role
			}
		}
	}
	errType := fmt.Sprintf("%T", err)
	errMsg := err.Error()
	bgCtx := context.WithoutCancel(ctx)
	go func() {
		alertCtx, cancel := context.WithTimeout(bgCtx, 5*time.Second)
		defer cancel()
		svc.Telegram.ReportServerError(alertCtx, method, path, actorName, actorRole, errType, errMsg)
	}()
}

type authUserSummary struct {
	ID               int64   `json:"id"`
	Name             string  `json:"name"`
	Email            string  `json:"email"`
	Role             string  `json:"role"`
	DusunID          *int64  `json:"dusun_id"`
	DusunNama        *string `json:"dusun_nama"`
	DevFullAccess    bool    `json:"dev_full_access"`
	CanManageVillage bool    `json:"can_manage_village"`
}

func share(r *web.Request) (inertia.Props, error) {
	cfg := config.From(r)
	svc := services.From(r)

	maintEnabled := false
	if svc != nil && svc.Maintenance != nil {
		maintEnabled = svc.Maintenance.IsEnabled()
	}

	var userSummary *authUserSummary
	var user *models.User
	if r.HasSession() {
		user = models.CurrentUser(r)
	}
	if user != nil {
		var dusunNama *string
		if user.DusunID != nil {
			if d, err := model.Find[models.Dusun](r, *user.DusunID); err == nil {
				nama := d.Nama
				dusunNama = &nama
			}
		}
		devFull := mbg.IsDevFullAccess(r)
		userSummary = &authUserSummary{
			ID:               user.ID,
			Name:             user.Name,
			Email:            user.Email,
			Role:             user.Role,
			DusunID:          user.DusunID,
			DusunNama:        dusunNama,
			DevFullAccess:    devFull,
			CanManageVillage: mbg.CanManageVillage(r),
		}
	}

	flash := map[string]any{
		"success": nil,
		"warning": nil,
		"error":   nil,
		"status":  nil,
	}
	if r.HasSession() {
		flash["success"] = r.Session().Get("success")
		flash["warning"] = r.Session().Get("warning")
		flash["error"] = r.Session().Get("error")
		flash["status"] = r.Session().Get("status")
	}

	csrfToken := ""
	if r.HasSession() {
		csrfToken = r.Session().Token()
	}

	props := inertia.Props{
		"name":       cfg.App.Name,
		"csrf_token": csrfToken,
		"routes":     mbg.PathsFrom(r).ClientRoutes(user),
		"auth": map[string]any{
			"user": userSummary,
		},
		"flash":  flash,
		"status": flash["status"],
		"maintenance": map[string]any{
			"enabled": maintEnabled,
		},
		"sidebarCounts": inertia.Lazy(func(ctx context.Context) (*actions.SidebarCounts, error) {
			if user == nil || (user.IsDeveloper() && !mbg.IsDevFullAccess(r)) {
				return nil, nil
			}
			counts, err := actions.GetSidebarCounts(ctx, user)
			if err != nil {
				return nil, err
			}
			return &counts, nil
		}),
	}

	return props, nil
}
