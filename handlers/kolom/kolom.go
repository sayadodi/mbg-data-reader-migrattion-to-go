package kolom

import (
	"fmt"
	"strings"

	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
)

type KolomForm struct {
	KategoriID *int64 `json:"kategori_id"`
	NamaKolom  string `json:"nama_kolom"`
	TipeData   string `json:"tipe_data"`
	Opsi       string `json:"opsi"`
	Wajib      bool   `json:"wajib"`
	Urutan     int    `json:"urutan"`
}

func Index(r *web.Request) *web.Response {
	koloms, err := model.Query[models.KolomDinamis]().With("kategori").OrderBy("urutan").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	kategoris, err := model.Query[models.KategoriPenerima]().OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	rows := make([]map[string]any, 0, len(koloms))
	for i := range koloms {
		k := &koloms[i]
		katNama := "Global (Semua Kategori)"
		if k.Kategori != nil {
			katNama = k.Kategori.Nama
		}
		rows = append(rows, map[string]any{
			"id":            k.ID,
			"kategori_id":   k.KategoriID,
			"kategori_nama": katNama,
			"nama_kolom":    k.NamaKolom,
			"tipe_data":     k.TipeData,
			"opsi":          k.Opsi,
			"options":       k.Options(),
			"wajib":         k.Wajib,
			"urutan":        k.Urutan,
		})
	}

	return inertia.Render("Kolom/Index", inertia.Props{
		"koloms":    rows,
		"kategoris": kategoris,
	})
}

func Store(r *web.Request) *web.Response {
	form, err := r.Bind[KolomForm]()
	if err != nil {
		return web.Fail(err)
	}

	k, msgField, msg := buildKolom(form)
	if msg != "" {
		return web.Invalid(msgField, msg)
	}
	if k.KategoriID != nil {
		exists, err := model.Query[models.KategoriPenerima]().WhereEq("id", *k.KategoriID).Exists(r)
		if err != nil {
			return web.Fail(err)
		}
		if !exists {
			return web.Invalid("kategori_id", "Kategori penerima tidak ditemukan.")
		}
	}

	if err := model.Create(r, &k); err != nil {
		return web.Fail(err)
	}

	models.RecordActivity(r, models.CurrentUser(r), nil, nil, "kolom.create", fmt.Sprintf("Menambah kolom dinamis %s", k.NamaKolom))

	return web.Back().With("success", "Kolom dinamis berhasil ditambahkan.")
}

func Update(r *web.Request) *web.Response {
	existing, err := model.FromRoute[models.KolomDinamis](r, "kolom")
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Bind[KolomForm]()
	if err != nil {
		return web.Fail(err)
	}

	built, msgField, msg := buildKolom(form)
	if msg != "" {
		return web.Invalid(msgField, msg)
	}
	if built.KategoriID != nil {
		exists, err := model.Query[models.KategoriPenerima]().WhereEq("id", *built.KategoriID).Exists(r)
		if err != nil {
			return web.Fail(err)
		}
		if !exists {
			return web.Invalid("kategori_id", "Kategori penerima tidak ditemukan.")
		}
	}

	existing.KategoriID = built.KategoriID
	existing.NamaKolom = built.NamaKolom
	existing.TipeData = built.TipeData
	existing.Opsi = built.Opsi
	existing.Wajib = built.Wajib
	existing.Urutan = built.Urutan

	if err := model.Save(r, &existing); err != nil {
		return web.Fail(err)
	}

	models.RecordActivity(r, models.CurrentUser(r), nil, nil, "kolom.update", fmt.Sprintf("Memperbarui kolom dinamis %s", existing.NamaKolom))

	return web.Back().With("success", "Kolom dinamis berhasil diperbarui.")
}

func Destroy(r *web.Request) *web.Response {
	existing, err := model.FromRoute[models.KolomDinamis](r, "kolom")
	if err != nil {
		return web.Fail(err)
	}

	nama := existing.NamaKolom
	if err := model.Delete(r, &existing); err != nil {
		return web.Fail(err)
	}

	models.RecordActivity(r, models.CurrentUser(r), nil, nil, "kolom.delete", fmt.Sprintf("Menghapus kolom dinamis %s", nama))

	return web.Back().With("success", "Kolom dinamis berhasil dihapus.")
}

func buildKolom(form KolomForm) (models.KolomDinamis, string, string) {
	nama := strings.TrimSpace(form.NamaKolom)
	if nama == "" || len([]rune(nama)) > 100 {
		return models.KolomDinamis{}, "nama_kolom", "Nama kolom wajib diisi (maks. 100 karakter)."
	}

	tipe := strings.TrimSpace(form.TipeData)
	switch tipe {
	case "text", "number", "date", "select":
	default:
		return models.KolomDinamis{}, "tipe_data", "Tipe data harus text, number, date, atau select."
	}

	var opsiPtr *string
	if tipe == "select" {
		raw := strings.TrimSpace(form.Opsi)
		if raw == "" {
			return models.KolomDinamis{}, "opsi", "Opsi pilihan (dipisahkan koma) wajib diisi untuk tipe select."
		}
		opsiPtr = &raw
	}

	var katID *int64
	if form.KategoriID != nil && *form.KategoriID > 0 {
		id := *form.KategoriID
		katID = &id
	}

	return models.KolomDinamis{
		KategoriID: katID,
		NamaKolom:  nama,
		TipeData:   tipe,
		Opsi:       opsiPtr,
		Wajib:      form.Wajib,
		Urutan:     form.Urutan,
	}, "", ""
}
