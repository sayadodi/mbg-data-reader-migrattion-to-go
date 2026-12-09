package actions

import (
	"context"
	"strings"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

func SyncMasterIbu(ctx context.Context, dusunID int64, nik, nama string, dob *date.Date, restrictCrossDusun bool) error {
	return syncMasterIbu(ctx, dusunID, nik, nama, dob, restrictCrossDusun, true)
}

func syncMasterIbu(ctx context.Context, dusunID int64, nik, nama string, dob *date.Date, restrictCrossDusun bool, overwriteExistingName bool) error {
	cleanNIK := models.DigitsOnly(nik)
	cleanNama := strings.ToUpper(strings.TrimSpace(nama))
	if !models.IsDigits16(cleanNIK) || cleanNama == "" || dusunID <= 0 {
		return nil
	}

	existing, err := model.Query[models.MasterIbu]().WhereEq("nik", cleanNIK).First(ctx)
	if err == nil {
		if restrictCrossDusun && existing.DusunID != dusunID {
			return nil
		}
		if overwriteExistingName {
			existing.DusunID = dusunID
			existing.Nama = cleanNama
		}
		if dob != nil && !dob.IsZero() && (overwriteExistingName || existing.TanggalLahir == nil || existing.TanggalLahir.IsZero()) {
			d := *dob
			existing.TanggalLahir = &d
		}
		return model.Save(ctx, &existing)
	}
	if !db.IsNotFound(err) {
		return err
	}

	var dobCopy *date.Date
	if dob != nil && !dob.IsZero() {
		d := *dob
		dobCopy = &d
	}
	created := models.MasterIbu{
		DusunID:      dusunID,
		NIK:          cleanNIK,
		Nama:         cleanNama,
		TanggalLahir: dobCopy,
	}
	if err := model.Create(ctx, &created); err != nil {
		if db.IsUniqueViolation(err) {
			return nil
		}
		return err
	}
	return nil
}

func SyncPenerimaMasterIbu(ctx context.Context, p *models.Penerima, kode string, restrictCrossDusun bool) error {
	if p == nil {
		return nil
	}
	switch kode {
	case models.KategoriBumil, models.KategoriBusui:
		dob := p.TanggalLahir
		return SyncMasterIbu(ctx, p.DusunID, p.NIK, p.Nama, &dob, restrictCrossDusun)
	case models.KategoriBatita, models.KategoriBalita:
		if p.NIKIbu == nil || p.NamaIbu == nil {
			return nil
		}
		// Never silently overwrite canonical Master Ibu name from a child's form typo
		return syncMasterIbu(ctx, p.DusunID, *p.NIKIbu, *p.NamaIbu, p.TanggalLahirIbu, restrictCrossDusun, false)
	default:
		return nil
	}
}

type motherSyncCandidate struct {
	dusunID   int64
	nik       string
	nama      string
	dob       *date.Date
	overwrite bool
}

func BulkSyncMasterIbu(ctx context.Context, dusunScope *int64, restrictCrossDusun bool) (int, error) {
	_, katKodeByID, err := KategoriMaps(ctx)
	if err != nil {
		return 0, err
	}

	q := model.Query[models.Penerima]()
	if dusunScope != nil {
		q = q.WhereEq("dusun_id", *dusunScope)
	}

	synced := 0
	for chunk, err := range q.ChunkByID(ctx, 500) {
		if err != nil {
			return synced, err
		}

		// Deduplicate mothers per chunk, prioritizing canonical Bumil/Busui records over Batita/Balita child rows.
		candidates := make(map[string]motherSyncCandidate, len(chunk))
		niks := make([]string, 0, len(chunk))
		for i := range chunk {
			p := &chunk[i]
			kode := katKodeByID[p.KategoriID]

			var cand motherSyncCandidate
			switch kode {
			case models.KategoriBumil, models.KategoriBusui:
				cleanNIK := models.DigitsOnly(p.NIK)
				cleanNama := strings.ToUpper(strings.TrimSpace(p.Nama))
				if !models.IsDigits16(cleanNIK) || cleanNama == "" {
					continue
				}
				dob := p.TanggalLahir
				cand = motherSyncCandidate{
					dusunID:   p.DusunID,
					nik:       cleanNIK,
					nama:      cleanNama,
					dob:       &dob,
					overwrite: true,
				}
			case models.KategoriBatita, models.KategoriBalita:
				if p.NIKIbu == nil || p.NamaIbu == nil {
					continue
				}
				cleanNIK := models.DigitsOnly(*p.NIKIbu)
				cleanNama := strings.ToUpper(strings.TrimSpace(*p.NamaIbu))
				if !models.IsDigits16(cleanNIK) || cleanNama == "" {
					continue
				}
				var dobCopy *date.Date
				if p.TanggalLahirIbu != nil && !p.TanggalLahirIbu.IsZero() {
					d := *p.TanggalLahirIbu
					dobCopy = &d
				}
				cand = motherSyncCandidate{
					dusunID:   p.DusunID,
					nik:       cleanNIK,
					nama:      cleanNama,
					dob:       dobCopy,
					overwrite: false,
				}
			default:
				continue
			}

			if prev, exists := candidates[cand.nik]; exists {
				if cand.overwrite && !prev.overwrite {
					candidates[cand.nik] = cand
				} else if prev.dob == nil && cand.dob != nil {
					prev.dob = cand.dob
					candidates[cand.nik] = prev
				}
			} else {
				candidates[cand.nik] = cand
				niks = append(niks, cand.nik)
			}
		}

		if len(niks) == 0 {
			continue
		}

		existingRows, err := model.Query[models.MasterIbu]().WhereIn("nik", niks).Get(ctx)
		if err != nil {
			return synced, err
		}
		existingByNIK := make(map[string]*models.MasterIbu, len(existingRows))
		for i := range existingRows {
			existingByNIK[existingRows[i].NIK] = &existingRows[i]
		}

		toInsert := make([]models.MasterIbu, 0)
		for _, nik := range niks {
			cand := candidates[nik]
			if existing, ok := existingByNIK[nik]; ok {
				if restrictCrossDusun && existing.DusunID != cand.dusunID {
					continue
				}
				changed := false
				if cand.overwrite {
					if existing.DusunID != cand.dusunID {
						existing.DusunID = cand.dusunID
						changed = true
					}
					if existing.Nama != cand.nama {
						existing.Nama = cand.nama
						changed = true
					}
				}
				if cand.dob != nil && !cand.dob.IsZero() && (cand.overwrite || existing.TanggalLahir == nil || existing.TanggalLahir.IsZero()) {
					if existing.TanggalLahir == nil || *existing.TanggalLahir != *cand.dob {
						d := *cand.dob
						existing.TanggalLahir = &d
						changed = true
					}
				}
				if changed {
					if err := model.Save(ctx, existing); err != nil {
						return synced, err
					}
				}
				synced++
				continue
			}

			toInsert = append(toInsert, models.MasterIbu{
				DusunID:      cand.dusunID,
				NIK:          cand.nik,
				Nama:         cand.nama,
				TanggalLahir: cand.dob,
			})
			synced++
		}

		if len(toInsert) > 0 {
			if err := model.InsertMany(ctx, toInsert); err != nil {
				// Fallback to per-row safe create if a concurrent writer inserted one of the NIKs
				for i := range toInsert {
					if createErr := model.Create(ctx, &toInsert[i]); createErr != nil && !db.IsUniqueViolation(createErr) {
						return synced, createErr
					}
				}
			}
		}
	}

	return synced, nil
}
