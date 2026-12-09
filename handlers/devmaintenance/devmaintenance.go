package devmaintenance

import (
	"go.laravel.com/web"

	"app/models"
	"app/services"
)

type MaintenanceForm struct {
	Enabled bool   `json:"enabled"`
	Message string `json:"message"`
	ETA     string `json:"eta"`
}

func Store(r *web.Request) *web.Response {
	form, err := r.Bind[MaintenanceForm]()
	if err != nil {
		return web.Fail(err)
	}

	svc := services.From(r)
	user := models.CurrentUser(r)
	actor := "Developer Sistem"
	if user != nil {
		actor = user.Name
	}

	if form.Enabled {
		if _, err := svc.Maintenance.Enable(r, form.Message, form.ETA, actor); err != nil {
			return web.Fail(err)
		}
		models.RecordActivity(r, user, nil, nil, "maintenance.on", "Mengaktifkan Mode Pemeliharaan HTTP 503 via Panel Developer")
		return web.Back().With("warning", "Mode Pemeliharaan HTTP 503 AKTIF. Warga dan kader kini melihat layar pemeliharaan.")
	}

	if _, err := svc.Maintenance.Disable(); err != nil {
		return web.Fail(err)
	}
	models.RecordActivity(r, user, nil, nil, "maintenance.off", "Menonaktifkan Mode Pemeliharaan HTTP 503 via Panel Developer")
	return web.Back().With("success", "Mode Pemeliharaan HTTP 503 DINONAKTIFKAN. Layanan kembali terbuka normal.")
}
