package actions

import (
	"context"
	"time"

	"go.laravel.com/cache"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

const portalStatsCacheKey = "mbg:portal:stats:v1"

type CategoryValidationRow struct {
	ID     int64  `json:"id"`
	Kode   string `json:"kode"`
	Nama   string `json:"nama"`
	Total  int    `json:"total"`
	Valid  int    `json:"valid"`
	Kuning int    `json:"kuning"`
	Merah  int    `json:"merah"`
}

type ValidationSummaryTotals struct {
	Total  int `json:"total"`
	Valid  int `json:"valid"`
	Kuning int `json:"kuning"`
	Merah  int `json:"merah"`
}

func KategoriMaps(ctx context.Context) ([]models.KategoriPenerima, map[int64]string, error) {
	kategoris, err := model.Query[models.KategoriPenerima]().OrderBy("id").Get(ctx)
	if err != nil {
		return nil, nil, err
	}
	byID := make(map[int64]string, len(kategoris))
	for _, k := range kategoris {
		byID[k.ID] = k.Kode
	}
	return kategoris, byID, nil
}

func ScopedDusuns(ctx context.Context, dusunScope *int64) ([]models.Dusun, error) {
	q := model.Query[models.Dusun]().OrderBy("nama").OrderBy("id")
	if dusunScope != nil {
		q = q.WhereEq("id", *dusunScope)
	}
	return q.Get(ctx)
}

func DusunValidationSummary(ctx context.Context, dusunID int64) ([]models.KategoriPenerima, []CategoryValidationRow, ValidationSummaryTotals, error) {
	kategoris, katKodeByID, err := KategoriMaps(ctx)
	if err != nil {
		return nil, nil, ValidationSummaryTotals{}, err
	}

	rows := make([]CategoryValidationRow, len(kategoris))
	byKatID := make(map[int64]*CategoryValidationRow, len(kategoris))
	for i, k := range kategoris {
		rows[i] = CategoryValidationRow{
			ID:   k.ID,
			Kode: k.Kode,
			Nama: k.Nama,
		}
		byKatID[k.ID] = &rows[i]
	}

	var totals ValidationSummaryTotals
	if dusunID <= 0 {
		return kategoris, rows, totals, nil
	}

	today := models.TodayWIB(ctx)
	q := model.Query[models.Penerima]().WhereEq("dusun_id", dusunID)
	for chunk, err := range q.ChunkByID(ctx, 1000) {
		if err != nil {
			return nil, nil, ValidationSummaryTotals{}, err
		}
		for i := range chunk {
			p := &chunk[i]
			row := byKatID[p.KategoriID]
			if row == nil {
				continue
			}
			kode := katKodeByID[p.KategoriID]
			sev := p.ValidationSeverity(today, kode)
			row.Total++
			totals.Total++
			switch sev {
			case "danger":
				row.Merah++
				totals.Merah++
			case "warning":
				row.Kuning++
				totals.Kuning++
			default:
				row.Valid++
				totals.Valid++
			}
		}
	}

	return kategoris, rows, totals, nil
}

type DusunCoverage struct {
	ID         int64   `json:"id"`
	Nama       string  `json:"nama"`
	Keterangan *string `json:"keterangan"`
	Bumil      int64   `json:"bumil"`
	Busui      int64   `json:"busui"`
	Batita     int64   `json:"batita"`
	Balita     int64   `json:"balita"`
	Total      int64   `json:"total"`
}

type PortalStats struct {
	Total        int64           `json:"total"`
	Bumil        int64           `json:"bumil"`
	Busui        int64           `json:"busui"`
	Batita       int64           `json:"batita"`
	Balita       int64           `json:"balita"`
	TotalDusun   int             `json:"total_dusun"`
	UpdatedLabel string          `json:"updated_label"`
	Dusuns       []DusunCoverage `json:"dusuns"`
}

type SidebarCounts struct {
	Bumil     int64 `json:"bumil"`
	Busui     int64 `json:"busui"`
	Batita    int64 `json:"batita"`
	Balita    int64 `json:"balita"`
	MasterIbu int64 `json:"master_ibu"`
}

func InvalidatePortalCache(ctx context.Context) {
	_ = cache.Forget(ctx, portalStatsCacheKey)
}

func GetPortalStats(ctx context.Context) (PortalStats, error) {
	return cache.Remember(ctx, portalStatsCacheKey, 60*time.Second, func(ctx context.Context) (PortalStats, error) {
		return computePortalStats(ctx)
	})
}

func computePortalStats(ctx context.Context) (PortalStats, error) {
	dusuns, err := model.Query[models.Dusun]().OrderBy("nama").OrderBy("id").Get(ctx)
	if err != nil {
		return PortalStats{}, err
	}

	_, katKodeByID, err := KategoriMaps(ctx)
	if err != nil {
		return PortalStats{}, err
	}

	type aggRow struct {
		DusunID    int64 `db:"dusun_id"`
		KategoriID int64 `db:"kategori_id"`
		Total      int64 `db:"total"`
	}
	rows, err := db.Select[aggRow](ctx, "select dusun_id, kategori_id, count(*) as total from penerima group by dusun_id, kategori_id")
	if err != nil {
		return PortalStats{}, err
	}

	covByDusun := make(map[int64]*DusunCoverage, len(dusuns))
	covList := make([]DusunCoverage, len(dusuns))
	for i, d := range dusuns {
		covList[i] = DusunCoverage{
			ID:         d.ID,
			Nama:       d.Nama,
			Keterangan: d.Keterangan,
		}
		covByDusun[d.ID] = &covList[i]
	}

	stats := PortalStats{
		TotalDusun:   len(dusuns),
		UpdatedLabel: models.NowWIB(ctx).Format("02/01/2006 15:04 WIB"),
	}

	for _, r := range rows {
		kode := katKodeByID[r.KategoriID]
		cov := covByDusun[r.DusunID]
		switch kode {
		case models.KategoriBumil:
			stats.Bumil += r.Total
			if cov != nil {
				cov.Bumil += r.Total
			}
		case models.KategoriBusui:
			stats.Busui += r.Total
			if cov != nil {
				cov.Busui += r.Total
			}
		case models.KategoriBatita:
			stats.Batita += r.Total
			if cov != nil {
				cov.Batita += r.Total
			}
		case models.KategoriBalita:
			stats.Balita += r.Total
			if cov != nil {
				cov.Balita += r.Total
			}
		}
		stats.Total += r.Total
		if cov != nil {
			cov.Total += r.Total
		}
	}

	stats.Dusuns = covList
	return stats, nil
}

func GetSidebarCounts(ctx context.Context, user *models.User) (SidebarCounts, error) {
	var counts SidebarCounts
	if user == nil {
		return counts, nil
	}

	_, katKodeByID, err := KategoriMaps(ctx)
	if err != nil {
		return counts, err
	}

	type katRow struct {
		KategoriID int64 `db:"kategori_id"`
		Total      int64 `db:"total"`
	}

	var rows []katRow
	if did := user.EffectiveDusunID(); did != nil {
		rows, err = db.Select[katRow](ctx, "select kategori_id, count(*) as total from penerima where dusun_id = ? group by kategori_id", *did)
		if err != nil {
			return counts, err
		}
		cnt, err := model.Query[models.MasterIbu]().WhereEq("dusun_id", *did).Count(ctx)
		if err != nil {
			return counts, err
		}
		counts.MasterIbu = int64(cnt)
	} else {
		rows, err = db.Select[katRow](ctx, "select kategori_id, count(*) as total from penerima group by kategori_id")
		if err != nil {
			return counts, err
		}
		cnt, err := model.Query[models.MasterIbu]().Count(ctx)
		if err != nil {
			return counts, err
		}
		counts.MasterIbu = int64(cnt)
	}

	for _, row := range rows {
		switch katKodeByID[row.KategoriID] {
		case models.KategoriBumil:
			counts.Bumil = row.Total
		case models.KategoriBusui:
			counts.Busui = row.Total
		case models.KategoriBatita:
			counts.Batita = row.Total
		case models.KategoriBalita:
			counts.Balita = row.Total
		}
	}

	return counts, nil
}
