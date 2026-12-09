package devaccess

import (
	"go.laravel.com/web"

	"app/mbg"
	"app/models"
)

func Store(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	next := !mbg.IsDevFullAccess(r)
	mbg.SetDevFullAccess(r, next)

	p := mbg.PathsFrom(r)
	if next {
		models.RecordActivity(r, user, nil, nil, "dev.full_access_on", "Developer mengaktifkan Mode Akses Penuh Data Posyandu pada sesi ini")
		return web.Redirect(p.Dashboard).With("warning", "Mode Akses Penuh Developer AKTIF untuk sesi ini. Harap tutup kembali setelah inspeksi selesai.")
	}

	models.RecordActivity(r, user, nil, nil, "dev.full_access_off", "Developer menonaktifkan Mode Akses Penuh dan kembali ke Monitor-Only")
	return web.Redirect(p.DevMonitor).With("success", "Mode Akses Penuh ditutup. Sesi kembali ke isolasi Monitor-Only.")
}
