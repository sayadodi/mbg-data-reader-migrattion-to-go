package devbackup

import (
	"fmt"

	"go.laravel.com/web"

	"app/models"
	"app/services"
)

func Store(r *web.Request) *web.Response {
	svc := services.From(r)
	user := models.CurrentUser(r)

	info, err := svc.Backup.RunBackup(r)
	if err != nil {
		return web.Back().With("error", "Backup gagal: "+err.Error())
	}

	tgNote := ""
	if svc.Telegram.IsConfigured() {
		if err := svc.Telegram.SendDocument(r, info.Path, fmt.Sprintf("Backup Manual MBG Alastengah — %s", info.CreatedAt)); err != nil {
			tgNote = " (gagal kirim Telegram: " + err.Error() + ")"
		} else {
			tgNote = " dan terkirim ke Telegram Admin"
		}
	}

	models.RecordActivity(r, user, nil, nil, "backup.manual", fmt.Sprintf("Backup manual %s (%.1f KB)", info.Name, float64(info.SizeBytes)/1024))

	return web.Back().With("success", fmt.Sprintf("Backup %s (%.1f KB) berhasil dibuat%s.", info.Name, float64(info.SizeBytes)/1024, tgNote))
}
