package portal

import (
	"net/http"
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type VerifyNIKRequest struct {
	NIK     string `json:"nik"`
	Website string `json:"website"`
}

type VerifyNIKResult struct {
	OK           bool   `json:"ok"`
	Found        bool   `json:"found"`
	Status       string `json:"status"`
	StatusLabel  string `json:"status_label"`
	MaskedName   string `json:"masked_name,omitempty"`
	MaskedNIK    string `json:"masked_nik"`
	Kategori     string `json:"kategori,omitempty"`
	KategoriKode string `json:"kategori_kode,omitempty"`
	Dusun        string `json:"dusun,omitempty"`
	CheckedAt    string `json:"checked_at"`
	Message      string `json:"message"`
}

func Index(r *web.Request) *web.Response {
	stats, err := actions.GetPortalStats(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Portal/Index", inertia.Props{
		"stats": stats,
	})
}

func Cakupan(r *web.Request) *web.Response {
	stats, err := actions.GetPortalStats(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Portal/Cakupan", inertia.Props{
		"stats": stats,
	})
}

func Panduan(r *web.Request) *web.Response {
	return inertia.Render("Portal/Panduan", inertia.Props{})
}

func VerifyNIKAPI(r *web.Request) *web.Response {
	return handleVerifyNIK(r, true)
}

func VerifyNIKWeb(r *web.Request) *web.Response {
	return handleVerifyNIK(r, false)
}

func handleVerifyNIK(r *web.Request, asJSON bool) *web.Response {
	input, err := r.Bind[VerifyNIKRequest]()
	if err != nil {
		if asJSON {
			return web.JSON(map[string]any{
				"ok":      false,
				"message": "Format permintaan tidak valid.",
			}).WithStatus(http.StatusUnprocessableEntity)
		}
		return web.Invalid("nik", "Format permintaan tidak valid.")
	}

	if strings.TrimSpace(input.Website) != "" {
		if asJSON {
			return web.JSON(map[string]any{
				"ok":      false,
				"message": "Permintaan tidak valid.",
			}).WithStatus(http.StatusUnprocessableEntity)
		}
		return web.Invalid("nik", "Permintaan tidak valid.")
	}

	nik := models.DigitsOnly(input.NIK)
	if !models.IsDigits16(nik) {
		if asJSON {
			return web.JSON(map[string]any{
				"ok":      false,
				"message": "NIK harus terdiri dari tepat 16 digit angka.",
			}).WithStatus(http.StatusUnprocessableEntity)
		}
		return web.Invalid("nik", "NIK harus terdiri dari tepat 16 digit angka.")
	}

	result, err := lookupPublicNIK(r, nik)
	if err != nil {
		return web.Fail(err)
	}

	if asJSON {
		return web.JSON(result)
	}

	stats, err := actions.GetPortalStats(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Portal/Index", inertia.Props{
		"stats":        stats,
		"verifyResult": result,
	})
}

func lookupPublicNIK(r *web.Request, nik string) (VerifyNIKResult, error) {
	checkedAt := models.NowWIB(r).Format("02/01/2006 15:04 WIB")
	today := models.TodayWIB(r)
	maskedNIK := models.MaskNIK(nik)

	// Stage 1: exact match penerima.nik
	p, err := model.Query[models.Penerima]().
		With("dusun", "kategori").
		WhereEq("nik", nik).
		First(r)
	if err == nil {
		kode := ""
		katNama := ""
		if p.Kategori != nil {
			kode = p.Kategori.Kode
			katNama = p.Kategori.Nama
		}
		dusunNama := ""
		if p.Dusun != nil {
			dusunNama = p.Dusun.Nama
		}

		hasDanger := p.ValidationSeverity(today, kode) == "danger"

		if hasDanger {
			return VerifyNIKResult{
				OK:           true,
				Found:        true,
				Status:       "VERIFIKASI",
				StatusLabel:  "Proses Verifikasi",
				MaskedName:   models.MaskName(p.Nama),
				MaskedNIK:    maskedNIK,
				Kategori:     katNama,
				KategoriKode: kode,
				Dusun:        dusunNama,
				CheckedAt:    checkedAt,
				Message:      "NIK tercatat pada pendataan Posyandu Desa Alastengah, namun terdapat kelengkapan data yang sedang diverifikasi oleh kader dusun.",
			}, nil
		}

		return VerifyNIKResult{
			OK:           true,
			Found:        true,
			Status:       "AKTIF",
			StatusLabel:  "Terdaftar Aktif",
			MaskedName:   models.MaskName(p.Nama),
			MaskedNIK:    maskedNIK,
			Kategori:     katNama,
			KategoriKode: kode,
			Dusun:        dusunNama,
			CheckedAt:    checkedAt,
			Message:      "NIK tercatat sebagai penerima aktif program Makan Bergizi Gratis (MBG) Posyandu Desa Alastengah.",
		}, nil
	} else if !db.IsNotFound(err) {
		return VerifyNIKResult{}, err
	}

	// Stage 2: exact match penerima.nik_anak (never leak mother identity)
	anakRow, err := model.Query[models.Penerima]().
		With("dusun").
		WhereEq("nik_anak", nik).
		First(r)
	if err == nil {
		namaAnak := "Anak Pendamping"
		if anakRow.NamaAnak != nil && strings.TrimSpace(*anakRow.NamaAnak) != "" {
			namaAnak = *anakRow.NamaAnak
		}
		dusunNama := ""
		if anakRow.Dusun != nil {
			dusunNama = anakRow.Dusun.Nama
		}

		return VerifyNIKResult{
			OK:           true,
			Found:        true,
			Status:       "AKTIF",
			StatusLabel:  "Terdaftar Aktif (Anak Pendamping)",
			MaskedName:   models.MaskName(namaAnak),
			MaskedNIK:    maskedNIK,
			Kategori:     "Ibu Menyusui (Anak Pendamping)",
			KategoriKode: models.KategoriBusui,
			Dusun:        dusunNama,
			CheckedAt:    checkedAt,
			Message:      "NIK anak tercatat aktif sebagai anak pendamping pada kategori Ibu Menyusui Posyandu Desa Alastengah.",
		}, nil
	} else if !db.IsNotFound(err) {
		return VerifyNIKResult{}, err
	}

	// Stage 3: exact match master_ibu.nik
	ibuRow, err := model.Query[models.MasterIbu]().
		With("dusun").
		WhereEq("nik", nik).
		First(r)
	if err == nil {
		dusunNama := ""
		if ibuRow.Dusun != nil {
			dusunNama = ibuRow.Dusun.Nama
		}

		return VerifyNIKResult{
			OK:           true,
			Found:        true,
			Status:       "VERIFIKASI",
			StatusLabel:  "Proses Verifikasi",
			MaskedName:   models.MaskName(ibuRow.Nama),
			MaskedNIK:    maskedNIK,
			Kategori:     "Arsip Master Ibu Posyandu",
			KategoriKode: models.KategoriBumil,
			Dusun:        dusunNama,
			CheckedAt:    checkedAt,
			Message:      "NIK ditemukan pada Arsip Master Data Ibu Posyandu. Hubungi kader dusun bila memerlukan pembaruan status kepesertaan aktif.",
		}, nil
	} else if !db.IsNotFound(err) {
		return VerifyNIKResult{}, err
	}

	// Stage 4: not found
	return VerifyNIKResult{
		OK:          true,
		Found:       false,
		Status:      "BELUM_TERDAFTAR",
		StatusLabel: "Belum Terdaftar",
		MaskedNIK:   maskedNIK,
		CheckedAt:   checkedAt,
		Message:     "NIK belum ditemukan pada pendataan aktif Posyandu Desa Alastengah. Silakan bawa KTP/KK ke kader posyandu dusun setempat.",
	}, nil
}
