package dashboard

import (
	"strings"

	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type ActionAlert struct {
	Kode         string `json:"kode"`
	Title        string `json:"title"`
	Detail       string `json:"detail"`
	Count        int    `json:"count"`
	Type         string `json:"type"`
	StatusFilter string `json:"status_filter"`
}

type DusunMatrixRow struct {
	ID     int64  `json:"id"`
	Nama   string `json:"nama"`
	Bumil  int    `json:"bumil"`
	Busui  int    `json:"busui"`
	Batita int    `json:"batita"`
	Balita int    `json:"balita"`
	Total  int    `json:"total"`
	Merah  int    `json:"merah"`
	Kuning int    `json:"kuning"`
}

func Index(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	today := models.TodayWIB(r)
	dusunScope := user.EffectiveDusunID()

	dusuns, err := actions.ScopedDusuns(r, dusunScope)
	if err != nil {
		return web.Fail(err)
	}

	_, katKodeByID, err := actions.KategoriMaps(r)
	if err != nil {
		return web.Fail(err)
	}

	pQ := model.Query[models.Penerima]()
	if dusunScope != nil {
		pQ = pQ.WhereEq("dusun_id", *dusunScope)
	}

	matrix := make([]DusunMatrixRow, len(dusuns))
	matrixByID := make(map[int64]*DusunMatrixRow, len(dusuns))
	for i, d := range dusuns {
		matrix[i] = DusunMatrixRow{ID: d.ID, Nama: d.Nama}
		matrixByID[d.ID] = &matrix[i]
	}

	var (
		totalCount  int
		bumilCount  int
		busuiCount  int
		batitaCount int
		balitaCount int
		lakiCount   int
		peremCount  int
		merahTotal  int
		kuningTotal int

		alertBumilHPHT  int
		alertBusuiAnak  int
		alertBatita3Thn int
		alertBalita5Thn int
	)

	cutoff11 := today.AddMonths(-11)
	cutoff24 := today.AddMonths(-24)
	cutoff36 := today.AddMonths(-36)
	cutoff60 := today.AddMonths(-60)

	for chunk, err := range pQ.ChunkByID(r, 1000) {
		if err != nil {
			return web.Fail(err)
		}
		for i := range chunk {
			p := &chunk[i]
			totalCount++
			kode := katKodeByID[p.KategoriID]
			row := matrixByID[p.DusunID]

			switch kode {
			case models.KategoriBumil:
				bumilCount++
				if row != nil {
					row.Bumil++
				}
				if p.HPHT != nil && !p.HPHT.IsZero() && (p.HPHT.After(today) || p.HPHT.Before(cutoff11)) {
					alertBumilHPHT++
				}
			case models.KategoriBusui:
				busuiCount++
				if row != nil {
					row.Busui++
				}
				if p.TanggalLahirAnak != nil && !p.TanggalLahirAnak.IsZero() && p.TanggalLahirAnak.Before(cutoff24) {
					alertBusuiAnak++
				}
			case models.KategoriBatita:
				batitaCount++
				if row != nil {
					row.Batita++
				}
				if !p.TanggalLahir.IsZero() && p.TanggalLahir.After(cutoff60) && !p.TanggalLahir.After(cutoff36) {
					alertBatita3Thn++
				}
			case models.KategoriBalita:
				balitaCount++
				if row != nil {
					row.Balita++
				}
				if !p.TanggalLahir.IsZero() && !p.TanggalLahir.After(cutoff60) {
					alertBalita5Thn++
				}
			}

			if row != nil {
				row.Total++
			}

			if strings.EqualFold(p.JenisKelamin, "L") {
				lakiCount++
			} else {
				peremCount++
			}

			sev := p.ValidationSeverity(today, kode)
			if sev == "danger" {
				merahTotal++
				if row != nil {
					row.Merah++
				}
			} else if sev == "warning" {
				kuningTotal++
				if row != nil {
					row.Kuning++
				}
			}
		}
	}

	actionAlerts := make([]ActionAlert, 0, 4)
	if alertBumilHPHT > 0 {
		actionAlerts = append(actionAlerts, ActionAlert{
			Kode:         models.KategoriBumil,
			Title:        "Ibu Hamil (HPHT > 11 Bulan)",
			Detail:       "Periksa status persalinan dan pindahkan ke Ibu Menyusui.",
			Count:        alertBumilHPHT,
			Type:         "danger",
			StatusFilter: "merah",
		})
	}
	if alertBusuiAnak > 0 {
		actionAlerts = append(actionAlerts, ActionAlert{
			Kode:         models.KategoriBusui,
			Title:        "Ibu Menyusui (Anak > 2 Tahun)",
			Detail:       "Usia anak pendamping melewati 24 bulan; lanjutkan pindah ke Batita.",
			Count:        alertBusuiAnak,
			Type:         "danger",
			StatusFilter: "merah",
		})
	}
	if alertBatita3Thn > 0 {
		actionAlerts = append(actionAlerts, ActionAlert{
			Kode:         models.KategoriBatita,
			Title:        "Batita (Usia ≥ 3 Tahun)",
			Detail:       "Anak siap dipindahkan ke kategori Balita.",
			Count:        alertBatita3Thn,
			Type:         "warning",
			StatusFilter: "bermasalah",
		})
	}
	if alertBalita5Thn > 0 {
		actionAlerts = append(actionAlerts, ActionAlert{
			Kode:         models.KategoriBalita,
			Title:        "Balita (Usia ≥ 5 Tahun / Lulus)",
			Detail:       "Usia anak mencapai ≥ 60 bulan; evaluasi kelulusan program.",
			Count:        alertBalita5Thn,
			Type:         "danger",
			StatusFilter: "merah",
		})
	}

	return inertia.Render("Dashboard/Index", inertia.Props{
		"summary": map[string]any{
			"total":       totalCount,
			"bumil":       bumilCount,
			"busui":       busuiCount,
			"batita":      batitaCount,
			"balita":      balitaCount,
			"laki":        lakiCount,
			"perempuan":   peremCount,
			"merah":       merahTotal,
			"kuning":      kuningTotal,
			"total_dusun": len(dusuns),
			"today_label": models.FormatDateIndo(today),
		},
		"actionAlerts": actionAlerts,
		"dusunMatrix":  matrix,
	})
}
