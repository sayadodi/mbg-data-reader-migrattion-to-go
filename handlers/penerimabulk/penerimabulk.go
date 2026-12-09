package penerimabulk

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/mbg"
	"app/models"
)

type BulkDeleteForm struct {
	Mode        string  `json:"mode"`
	IDs         []int64 `json:"ids"`
	DusunID     int64   `json:"dusun_id"`
	ConfirmText string  `json:"confirm_text"`
}

func Destroy(r *web.Request) *web.Response {
	kode, ok := mbg.PathsFrom(r).ResolveKategori(r.PathValue("kategori"))
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	kategori, err := models.FindKategoriByKode(r, kode)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Bind[BulkDeleteForm]()
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	dusunScope := user.EffectiveDusunID()

	baseScope := func() *model.Builder[models.Penerima] {
		q := model.Query[models.Penerima]().WhereEq("kategori_id", kategori.ID)
		if dusunScope != nil {
			q = q.WhereEq("dusun_id", *dusunScope)
		} else if form.DusunID > 0 {
			q = q.WhereEq("dusun_id", form.DusunID)
		}
		return q
	}

	var deleted int64
	switch form.Mode {
	case "selected":
		if len(form.IDs) == 0 {
			return web.Invalid("ids", "Pilih minimal satu baris penerima untuk dihapus.")
		}
		err = db.Transaction(r, func(tx context.Context) error {
			for chunk := range slices.Chunk(form.IDs, 500) {
				n, err := baseScope().WhereIn("id", chunk).Delete(tx)
				if err != nil {
					return err
				}
				deleted += n
			}
			return nil
		})
	case "all":
		if strings.TrimSpace(form.ConfirmText) != "HAPUS" {
			return web.Invalid("confirm_text", "Ketik kata HAPUS untuk mengonfirmasi penghapusan massal.")
		}
		deleted, err = baseScope().Delete(r)
	default:
		return web.Invalid("mode", "Mode hapus massal tidak valid.")
	}
	if err != nil {
		return web.Fail(err)
	}

	actions.InvalidatePortalCache(r)
	models.RecordActivity(r, user, dusunScope, nil, "penerima.bulk_delete", fmt.Sprintf("Hapus massal (%s) %d data kategori %s", form.Mode, deleted, kode))

	return web.Back().With("success", fmt.Sprintf("%d data %s berhasil dihapus.", deleted, kategori.Nama))
}
