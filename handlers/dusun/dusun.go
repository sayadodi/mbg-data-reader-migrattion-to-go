package dusun

import (
	"fmt"
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type DusunForm struct {
	Nama       string `json:"nama"`
	Keterangan string `json:"keterangan"`
}

func Index(r *web.Request) *web.Response {
	dusuns, err := model.Query[models.Dusun]().OrderBy("nama").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	type countRow struct {
		DusunID int64 `db:"dusun_id"`
		Cnt     int   `db:"cnt"`
	}
	pCounts, err := db.Select[countRow](r, "select dusun_id, count(*) as cnt from penerima group by dusun_id")
	if err != nil {
		return web.Fail(err)
	}
	pMap := map[int64]int{}
	for _, c := range pCounts {
		pMap[c.DusunID] = c.Cnt
	}

	mCounts, err := db.Select[countRow](r, "select dusun_id, count(*) as cnt from master_ibu group by dusun_id")
	if err != nil {
		return web.Fail(err)
	}
	mMap := map[int64]int{}
	for _, c := range mCounts {
		mMap[c.DusunID] = c.Cnt
	}

	rows := make([]map[string]any, 0, len(dusuns))
	for _, d := range dusuns {
		rows = append(rows, map[string]any{
			"id":               d.ID,
			"nama":             d.Nama,
			"keterangan":       d.Keterangan,
			"penerima_count":   pMap[d.ID],
			"master_ibu_count": mMap[d.ID],
		})
	}

	return inertia.Render("Dusun/Index", inertia.Props{
		"dusuns": rows,
	})
}

func Store(r *web.Request) *web.Response {
	form, err := r.Bind[DusunForm]()
	if err != nil {
		return web.Fail(err)
	}
	nama := strings.TrimSpace(form.Nama)
	if nama == "" || len([]rune(nama)) > 100 {
		return web.Invalid("nama", "Nama dusun wajib diisi (maks. 100 karakter).")
	}

	var ketPtr *string
	if k := strings.TrimSpace(form.Keterangan); k != "" {
		if len([]rune(k)) > 1000 {
			return web.Invalid("keterangan", "Keterangan dusun maksimal 1000 karakter.")
		}
		ketPtr = &k
	}

	d := models.Dusun{Nama: nama, Keterangan: ketPtr}
	if err := model.Create(r, &d); err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("nama", "Nama dusun sudah digunakan.")
		}
		return web.Fail(err)
	}

	actions.InvalidatePortalCache(r)
	models.RecordActivity(r, models.CurrentUser(r), &d.ID, &d.Nama, "dusun.create", fmt.Sprintf("Menambah wilayah dusun %s", d.Nama))

	return web.Back().With("success", "Wilayah dusun berhasil ditambahkan.")
}

func Update(r *web.Request) *web.Response {
	existing, err := model.FromRoute[models.Dusun](r, "dusun")
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Bind[DusunForm]()
	if err != nil {
		return web.Fail(err)
	}
	nama := strings.TrimSpace(form.Nama)
	if nama == "" || len([]rune(nama)) > 100 {
		return web.Invalid("nama", "Nama dusun wajib diisi (maks. 100 karakter).")
	}

	var ketPtr *string
	if k := strings.TrimSpace(form.Keterangan); k != "" {
		if len([]rune(k)) > 1000 {
			return web.Invalid("keterangan", "Keterangan dusun maksimal 1000 karakter.")
		}
		ketPtr = &k
	}

	existing.Nama = nama
	existing.Keterangan = ketPtr
	if err := model.Save(r, &existing); err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("nama", "Nama dusun sudah digunakan.")
		}
		return web.Fail(err)
	}

	actions.InvalidatePortalCache(r)
	models.RecordActivity(r, models.CurrentUser(r), &existing.ID, &existing.Nama, "dusun.update", fmt.Sprintf("Memperbarui wilayah dusun %s", existing.Nama))

	return web.Back().With("success", "Data dusun berhasil diperbarui.")
}

func Destroy(r *web.Request) *web.Response {
	existing, err := model.FromRoute[models.Dusun](r, "dusun")
	if err != nil {
		return web.Fail(err)
	}

	inUse, err := model.Query[models.Penerima]().WhereEq("dusun_id", existing.ID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	if inUse {
		return web.Back().With("error", "Dusun tidak dapat dihapus karena masih memiliki data penerima terdaftar.")
	}

	hasMasterIbu, err := model.Query[models.MasterIbu]().WhereEq("dusun_id", existing.ID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	if hasMasterIbu {
		return web.Back().With("error", "Dusun tidak dapat dihapus karena masih memiliki arsip Master Data Ibu.")
	}

	hasPetugas, err := model.Query[models.User]().WhereEq("dusun_id", existing.ID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	if hasPetugas {
		return web.Back().With("error", "Dusun tidak dapat dihapus karena masih terhubung dengan akun petugas dusun.")
	}

	nama := existing.Nama
	if err := model.Delete(r, &existing); err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "foreign key") {
			return web.Back().With("error", "Dusun masih digunakan oleh data lain dan tidak dapat dihapus.")
		}
		return web.Fail(err)
	}

	actions.InvalidatePortalCache(r)
	models.RecordActivity(r, models.CurrentUser(r), nil, nil, "dusun.delete", fmt.Sprintf("Menghapus wilayah dusun %s", nama))

	return web.Back().With("success", "Wilayah dusun berhasil dihapus.")
}
