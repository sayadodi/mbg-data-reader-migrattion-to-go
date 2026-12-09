package penerimaimport

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"strings"

	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/mbg"
	"app/models"
	"app/services"
)

const maxImportBytes = 5 << 20 // 5 MB (PRD F-10)

type ImportForm struct {
	File            *web.Upload `json:"file"`
	DusunID         int64       `json:"dusun_id"`
	AutoCreateKolom bool        `json:"auto_create_kolom"`
}

func Template(r *web.Request) *web.Response {
	kode, ok := mbg.PathsFrom(r).ResolveKategori(r.PathValue("kategori"))
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	kat, err := models.FindKategoriByKode(r, kode)
	if err != nil {
		return web.Fail(err)
	}
	koloms, err := actions.ActiveKolomForKategori(r, kat.ID)
	if err != nil {
		return web.Fail(err)
	}

	data, err := services.ExportImportTemplateXLSX(kat, koloms)
	if err != nil {
		return web.Fail(err)
	}

	name := fmt.Sprintf("Template Import %s - Posyandu Desa Alastengah.xlsx", kat.Nama)
	return web.Attachment(name, bytes.NewReader(data)).
		WithHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
}

func Store(r *web.Request) *web.Response {
	kode, ok := mbg.PathsFrom(r).ResolveKategori(r.PathValue("kategori"))
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Bind[ImportForm]()
	if err != nil {
		return web.Fail(err)
	}
	if form.File == nil {
		return web.Invalid("file", "File Excel (.xlsx) wajib dipilih.")
	}
	if form.File.Size > maxImportBytes {
		return web.Invalid("file", "Ukuran file maksimal 5 MB.")
	}
	if !strings.HasSuffix(strings.ToLower(form.File.Name), ".xlsx") {
		return web.Invalid("file", "Format file harus .xlsx.")
	}

	user := models.CurrentUser(r)
	targetDusunID := form.DusunID
	if scope := user.EffectiveDusunID(); scope != nil {
		targetDusunID = *scope
	}
	if targetDusunID <= 0 {
		return web.Invalid("dusun_id", "Target wilayah dusun wajib dipilih.")
	}
	dusunExists, err := model.Query[models.Dusun]().WhereEq("id", targetDusunID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	if !dusunExists {
		return web.Invalid("dusun_id", "Wilayah dusun tujuan tidak ditemukan.")
	}

	rc, err := form.File.Open()
	if err != nil {
		return web.Fail(err)
	}
	defer rc.Close()

	raw, err := io.ReadAll(io.LimitReader(rc, maxImportBytes+1))
	if err != nil {
		return web.Fail(err)
	}
	if len(raw) > maxImportBytes {
		return web.Invalid("file", "Ukuran file melebihi batas 5 MB.")
	}

	canCreateKolom := mbg.CanManageVillage(r)
	summary, err := services.ImportExcelBytes(r, raw, kode, targetDusunID, user.IsPetugasDusun(), form.AutoCreateKolom, canCreateKolom)
	if err != nil {
		return web.Back().With("error", err.Error())
	}

	if summary.NeedsConfirm {
		return web.Back().With("warning", fmt.Sprintf("File memuat kolom dinamis baru (%s). Konfirmasi ulang dengan opsi pembuatan kolom jika ingin menyertakannya.", strings.Join(summary.UnknownColumns, ", ")))
	}

	actions.InvalidatePortalCache(r)
	models.RecordActivity(r, user, &targetDusunID, nil, "penerima.import",
		fmt.Sprintf("Impor %s (%s): +%d baru, %d diperbarui, %d dilewati", kode, summary.Format, summary.Created, summary.Updated, summary.Skipped+summary.SkippedOtherDusun))

	msg := fmt.Sprintf("Impor (%s) selesai: %d data baru, %d diperbarui.", summary.Format, summary.Created, summary.Updated)
	res := web.Back().With("success", msg)
	if summary.SkippedOtherDusun > 0 {
		res = res.With("warning", fmt.Sprintf("%d NIK dilewati karena sudah terdaftar di dusun lain.", summary.SkippedOtherDusun))
	} else if summary.Skipped > 0 {
		res = res.With("warning", fmt.Sprintf("%d baris dilewati karena NIK/tanggal lahir tidak lengkap.", summary.Skipped))
	}
	return res
}
