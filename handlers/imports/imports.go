package imports

import (
	"bytes"
	"fmt"
	"io"
	"strings"

	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/mbg"
	"app/models"
	"app/services"
)

const maxImportBytes = 5 << 20 // 5 MB (PRD F-10)

type ImportQuery struct {
	DusunID  int64  `json:"dusun_id"`
	Kategori string `json:"kategori"`
}

const importFilterSessionKey = "mbg_flt_import"

func Filter(r *web.Request) *web.Response {
	q, err := r.Bind[ImportQuery]()
	if err != nil {
		return web.Fail(err)
	}
	if r.HasSession() {
		r.Session().Put(importFilterSessionKey, q)
	}
	return web.Redirect(mbg.PathsFrom(r).Import)
}

type ImportForm struct {
	File            *web.Upload `json:"file"`
	DusunID         int64       `json:"dusun_id"`
	KategoriKode    string      `json:"kategori_kode"`
	AutoCreateKolom bool        `json:"auto_create_kolom"`
}

func Index(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	var q ImportQuery
	if r.HasSession() {
		if saved, ok := r.Session().Value[ImportQuery](importFilterSessionKey); ok {
			q = saved
		}
	}

	dusunScope := user.EffectiveDusunID()
	dusuns, err := actions.ScopedDusuns(r, dusunScope)
	if err != nil {
		return web.Fail(err)
	}

	selectedDusun := q.DusunID
	if dusunScope != nil {
		selectedDusun = *dusunScope
	} else if selectedDusun <= 0 && len(dusuns) > 0 {
		selectedDusun = dusuns[0].ID
	}

	selectedKategori := strings.TrimSpace(strings.ToLower(q.Kategori))
	if !models.ValidKategoriKode(selectedKategori) {
		selectedKategori = ""
	}

	kategoris, summaries, totals, err := actions.DusunValidationSummary(r, selectedDusun)
	if err != nil {
		return web.Fail(err)
	}

	// Recent import activity logs (latest 6, scoped by dusun for petugas)
	logQ := model.Query[models.ActivityLog]().
		WhereEq("action", "penerima.import").
		OrderByDesc("id").
		Limit(6)
	if dusunScope != nil {
		logQ = logQ.WhereEq("dusun_id", *dusunScope)
	}
	rawLogs, _ := logQ.Get(r)

	type recentImportItem struct {
		ID        int64  `json:"id"`
		UserName  string `json:"user_name"`
		DusunNama string `json:"dusun_nama"`
		Summary   string `json:"summary"`
		CreatedAt string `json:"created_at"`
	}
	recentImports := make([]recentImportItem, 0, len(rawLogs))
	wib := models.WIBLocation()
	for _, lg := range rawLogs {
		dusunLabel := "-"
		if lg.DusunNama != nil && strings.TrimSpace(*lg.DusunNama) != "" {
			dusunLabel = *lg.DusunNama
		}
		createdLabel := "-"
		if lg.CreatedAt != nil && !lg.CreatedAt.IsZero() {
			createdLabel = lg.CreatedAt.In(wib).Format("02 Jan 2006 15:04 WIB")
		}
		recentImports = append(recentImports, recentImportItem{
			ID:        lg.ID,
			UserName:  lg.UserName,
			DusunNama: dusunLabel,
			Summary:   lg.Summary,
			CreatedAt: createdLabel,
		})
	}

	return inertia.Render("Import/Index", inertia.Props{
		"dusuns":           dusuns,
		"kategoris":        kategoris,
		"selectedDusun":    selectedDusun,
		"selectedKategori": selectedKategori,
		"categoryRows":     summaries,
		"totals":           totals,
		"recentImports":    recentImports,
	})
}

func Store(r *web.Request) *web.Response {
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

	dusun, err := model.Find[models.Dusun](r, targetDusunID)
	if err != nil {
		return web.Invalid("dusun_id", "Wilayah dusun tidak ditemukan.")
	}

	defaultKode := strings.TrimSpace(strings.ToLower(form.KategoriKode))
	if defaultKode != "" && !models.ValidKategoriKode(defaultKode) {
		return web.Invalid("kategori_kode", "Kategori fallback tidak valid.")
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
	summary, err := services.ImportExcelBytes(r, raw, defaultKode, targetDusunID, user.IsPetugasDusun(), form.AutoCreateKolom, canCreateKolom)
	if err != nil {
		return web.Back().With("error", err.Error())
	}

	if summary.NeedsConfirm {
		return web.Back().With("warning", fmt.Sprintf("File memuat kolom dinamis baru (%s). Centang opsi buat kolom otomatis lalu unggah ulang untuk menyertakannya.", strings.Join(summary.UnknownColumns, ", ")))
	}

	if summary.Created == 0 && summary.Updated == 0 && summary.Skipped == 0 && summary.SkippedOtherDusun == 0 {
		return web.Back().With("warning", "Tidak ada baris data yang terbaca. Jika file hanya memiliki 1 sheet tanpa nama kategori, pilih Kategori Tujuan secara manual lalu unggah ulang.")
	}

	actions.InvalidatePortalCache(r)
	labelKat := defaultKode
	if labelKat == "" {
		labelKat = "otomatis"
	}
	dusunNama := dusun.Nama
	models.RecordActivity(r, user, &targetDusunID, &dusunNama, "penerima.import",
		fmt.Sprintf("Impor %s (%s): +%d baru, %d diperbarui, %d dilewati", labelKat, summary.Format, summary.Created, summary.Updated, summary.Skipped+summary.SkippedOtherDusun))

	if r.HasSession() {
		r.Session().Put(importFilterSessionKey, ImportQuery{DusunID: targetDusunID, Kategori: defaultKode})
	}
	msg := fmt.Sprintf("Impor %s (%s) selesai: %d data baru, %d diperbarui.", dusun.Nama, summary.Format, summary.Created, summary.Updated)
	res := web.Redirect(mbg.PathsFrom(r).Import).With("success", msg)
	if summary.SkippedOtherDusun > 0 {
		res = res.With("warning", fmt.Sprintf("%d NIK dilewati karena sudah terdaftar di dusun lain.", summary.SkippedOtherDusun))
	} else if summary.Skipped > 0 {
		res = res.With("warning", fmt.Sprintf("%d baris dilewati karena NIK/tanggal lahir tidak lengkap.", summary.Skipped))
	}
	return res
}

func Template04(r *web.Request) *web.Response {
	data, err := services.ExportTemplate04XLSX(nil)
	if err != nil {
		return web.Fail(err)
	}
	name := "Template Nasional template-04 - Posyandu Desa Alastengah.xlsx"
	return web.Attachment(name, bytes.NewReader(data)).
		WithHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
}
