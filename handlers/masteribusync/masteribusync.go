package masteribusync

import (
	"fmt"

	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

func Store(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	synced, err := actions.BulkSyncMasterIbu(r, user.EffectiveDusunID(), user.IsPetugasDusun())
	if err != nil {
		return web.Fail(err)
	}

	models.RecordActivity(r, user, user.EffectiveDusunID(), nil, "master_ibu.sync", fmt.Sprintf("Sinkronisasi massal Master Ibu (%d rekaman)", synced))

	return web.Back().With("success", fmt.Sprintf("Sinkronisasi Master Data Ibu selesai (%d rekaman diproses).", synced))
}
