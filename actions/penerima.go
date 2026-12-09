package actions

import (
	"context"
	"fmt"
	"math"
	"strconv"
	"strings"

	"go.laravel.com/date"
	"go.laravel.com/model"

	"app/models"
)

func ActiveKolomForKategori(ctx context.Context, kategoriID int64) ([]models.KolomDinamis, error) {
	return model.Query[models.KolomDinamis]().
		WhereGroup(func(q *model.Builder[models.KolomDinamis]) *model.Builder[models.KolomDinamis] {
			return q.WhereNull("kategori_id").OrWhereEq("kategori_id", kategoriID)
		}).
		OrderBy("urutan").
		OrderBy("id").
		Get(ctx)
}

func NormalizeDecimalString(raw string) (string, error) {
	trimmed := strings.TrimSpace(strings.ReplaceAll(raw, ",", "."))
	if trimmed == "" {
		return "", nil
	}
	if len(trimmed) > 32 {
		return "", fmt.Errorf("panjang angka maksimal 32 karakter")
	}
	v, err := strconv.ParseFloat(trimmed, 64)
	if err != nil || math.IsNaN(v) || math.IsInf(v, 0) {
		return "", fmt.Errorf("harus berupa angka valid")
	}
	if v < 0 {
		return "", fmt.Errorf("nilai tidak boleh kurang dari 0")
	}
	return trimmed, nil
}

func ValidateDynamicKolomValues(koloms []models.KolomDinamis, values map[string]string) map[string]string {
	errs := make(map[string]string)
	for _, k := range koloms {
		key := strconv.FormatInt(k.ID, 10)
		val := strings.TrimSpace(values[key])
		fieldKey := fmt.Sprintf("kolom.%s", key)

		if val == "" {
			if k.Wajib {
				errs[fieldKey] = fmt.Sprintf("Kolom %s wajib diisi.", k.NamaKolom)
			}
			continue
		}

		switch k.TipeData {
		case "number":
			if _, err := NormalizeDecimalString(val); err != nil {
				errs[fieldKey] = fmt.Sprintf("Kolom %s %s.", k.NamaKolom, err.Error())
			}
		case "date":
			if _, err := date.Parse(val); err != nil {
				errs[fieldKey] = fmt.Sprintf("Kolom %s harus berformat tanggal YYYY-MM-DD.", k.NamaKolom)
			}
		case "select":
			valid := false
			for _, opt := range k.Options() {
				if opt == val {
					valid = true
					break
				}
			}
			if !valid {
				errs[fieldKey] = fmt.Sprintf("Pilihan kolom %s tidak valid.", k.NamaKolom)
			}
		default:
			if len([]rune(val)) > 255 {
				errs[fieldKey] = fmt.Sprintf("Kolom %s maksimal 255 karakter.", k.NamaKolom)
			}
		}
	}
	return errs
}

func SyncDynamicValuesAndHPHT(ctx context.Context, p *models.Penerima, kode string, koloms []models.KolomDinamis, values map[string]string) error {
	return syncDynamicValues(ctx, p, kode, koloms, values, false)
}

// SyncDynamicValuesPartial updates only keys explicitly present in values (never deletes omitted columns during Excel import).
func SyncDynamicValuesPartial(ctx context.Context, p *models.Penerima, kode string, koloms []models.KolomDinamis, values map[string]string) error {
	return syncDynamicValues(ctx, p, kode, koloms, values, true)
}

func syncDynamicValues(ctx context.Context, p *models.Penerima, kode string, koloms []models.KolomDinamis, values map[string]string, preserveMissing bool) error {
	if len(koloms) == 0 {
		return nil
	}

	resolved := make(map[string]string, len(values)+1)
	for k, v := range values {
		resolved[k] = v
	}

	// Two-way sync between standard hpht and dynamic column named "HPHT" on bumil
	if kode == models.KategoriBumil {
		today := models.TodayWIB(ctx)
		for _, k := range koloms {
			if !k.IsHPHT() {
				continue
			}
			key := strconv.FormatInt(k.ID, 10)
			dynVal := strings.TrimSpace(resolved[key])
			if p.HPHT != nil && !p.HPHT.IsZero() {
				resolved[key] = p.HPHT.String()
			} else if dynVal != "" {
				if parsed, err := date.Parse(dynVal); err == nil && !parsed.After(today) {
					p.HPHT = &parsed
					if err := model.Save(ctx, p); err != nil {
						return err
					}
				}
			}
		}
	}

	existingList, err := model.Query[models.NilaiKolomDinamis]().
		WhereEq("penerima_id", p.ID).
		Get(ctx)
	if err != nil {
		return err
	}
	existingByKolom := make(map[int64]*models.NilaiKolomDinamis, len(existingList))
	for i := range existingList {
		existingByKolom[existingList[i].KolomID] = &existingList[i]
	}

	var deleteIDs []int64
	var toInsert []models.NilaiKolomDinamis

	for _, k := range koloms {
		key := strconv.FormatInt(k.ID, 10)
		rawVal, provided := resolved[key]
		if preserveMissing && !provided {
			continue
		}

		val := strings.TrimSpace(rawVal)
		if k.TipeData == "number" && val != "" {
			if norm, err := NormalizeDecimalString(val); err == nil {
				val = norm
			}
		}

		existing := existingByKolom[k.ID]
		if val == "" {
			if existing != nil {
				deleteIDs = append(deleteIDs, existing.ID)
			}
			continue
		}

		v := val
		if existing != nil {
			if models.DerefTrim(existing.Nilai) != v {
				existing.Nilai = &v
				if err := model.Save(ctx, existing); err != nil {
					return err
				}
			}
		} else {
			toInsert = append(toInsert, models.NilaiKolomDinamis{
				PenerimaID: p.ID,
				KolomID:    k.ID,
				Nilai:      &v,
			})
		}
	}

	if len(deleteIDs) > 0 {
		if _, err := model.Query[models.NilaiKolomDinamis]().WhereIn("id", deleteIDs).Delete(ctx); err != nil {
			return err
		}
	}
	if len(toInsert) > 0 {
		if err := model.InsertMany(ctx, toInsert); err != nil {
			return err
		}
	}

	return nil
}

func MigrateDynamicValuesOnMove(ctx context.Context, penerimaID, targetKategoriID int64) error {
	existingValues, err := model.Query[models.NilaiKolomDinamis]().
		With("kolom").
		WhereEq("penerima_id", penerimaID).
		Get(ctx)
	if err != nil {
		return err
	}
	if len(existingValues) == 0 {
		return nil
	}

	targetKoloms, err := model.Query[models.KolomDinamis]().
		WhereEq("kategori_id", targetKategoriID).
		Get(ctx)
	if err != nil {
		return err
	}
	targetByName := make(map[string]int64, len(targetKoloms))
	for _, tk := range targetKoloms {
		targetByName[strings.ToLower(strings.TrimSpace(tk.NamaKolom))] = tk.ID
	}

	existingByKolom := make(map[int64]*models.NilaiKolomDinamis, len(existingValues))
	for i := range existingValues {
		existingByKolom[existingValues[i].KolomID] = &existingValues[i]
	}

	var deleteIDs []int64
	for i := range existingValues {
		nv := &existingValues[i]
		if nv.Kolom == nil {
			continue
		}
		// Keep global dynamic columns intact
		if nv.Kolom.KategoriID == nil {
			continue
		}
		if *nv.Kolom.KategoriID == targetKategoriID {
			continue
		}

		nameKey := strings.ToLower(strings.TrimSpace(nv.Kolom.NamaKolom))
		targetKolomID, ok := targetByName[nameKey]
		if !ok || nv.Nilai == nil || strings.TrimSpace(*nv.Nilai) == "" {
			deleteIDs = append(deleteIDs, nv.ID)
			continue
		}

		if targetVal, exists := existingByKolom[targetKolomID]; exists && targetVal.ID != nv.ID {
			targetVal.Nilai = nv.Nilai
			if err := model.Save(ctx, targetVal); err != nil {
				return err
			}
			deleteIDs = append(deleteIDs, nv.ID)
		} else {
			nv.KolomID = targetKolomID
			if err := model.Save(ctx, nv); err != nil {
				return err
			}
			existingByKolom[targetKolomID] = nv
		}
	}

	if len(deleteIDs) > 0 {
		if _, err := model.Query[models.NilaiKolomDinamis]().WhereIn("id", deleteIDs).Delete(ctx); err != nil {
			return err
		}
	}

	return nil
}
