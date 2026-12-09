package penerima

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/web"

	"app/actions"
	"app/mbg"
	"app/models"
)

var errConcurrentEdit = errors.New("concurrent_edit")
var errDuplicateNIK = errors.New("duplicate_nik")

type ListFilters struct {
	Search         string `json:"search"`
	DusunID        int64  `json:"dusun_id"`
	JenisKelamin   string `json:"jenis_kelamin"`
	StatusValidasi string `json:"status_validasi"`
	PerPage        int    `json:"per_page"`
	Page           int    `json:"page"`
}

type FilterRequest struct {
	ListFilters
	Reset bool `json:"reset"`
}

func filterSessionKey(kode string) string {
	return "mbg_flt_penerima_" + kode
}

func Filter(r *web.Request) *web.Response {
	paths := mbg.PathsFrom(r)
	kode, ok := paths.ResolveKategori(r.PathValue("kategori"))
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	req, err := r.Bind[FilterRequest]()
	if err != nil {
		return web.Fail(err)
	}

	if r.HasSession() {
		key := filterSessionKey(kode)
		if req.Reset {
			r.Session().Forget(key)
		} else {
			req.Search = strings.TrimSpace(req.Search)
			if len(req.Search) > 120 {
				req.Search = req.Search[:120]
			}
			r.Session().Put(key, req.ListFilters)
		}
	}

	return web.Redirect(paths.PenerimaURL(kode))
}

type PenerimaRow struct {
	ID                 int64                     `json:"id"`
	DusunID            int64                     `json:"dusun_id"`
	DusunNama          string                    `json:"dusun_nama"`
	KategoriID         int64                     `json:"kategori_id"`
	KategoriKode       string                    `json:"kategori_kode"`
	NIK                string                    `json:"nik"`
	Nama               string                    `json:"nama"`
	TanggalLahir       string                    `json:"tanggal_lahir"`
	JenisKelamin       string                    `json:"jenis_kelamin"`
	HPHT               string                    `json:"hpht"`
	Lila               string                    `json:"lila"`
	NamaAnak           string                    `json:"nama_anak"`
	NIKAnak            string                    `json:"nik_anak"`
	TanggalLahirAnak   string                    `json:"tanggal_lahir_anak"`
	LilaAnak           string                    `json:"lila_anak"`
	NamaIbu            string                    `json:"nama_ibu"`
	NIKIbu             string                    `json:"nik_ibu"`
	TanggalLahirIbu    string                    `json:"tanggal_lahir_ibu"`
	UpdatedAtISO       string                    `json:"updated_at_iso"`
	GuidelineWarnings  []models.GuidelineWarning `json:"guideline_warnings"`
	ValidationSeverity string                    `json:"validation_severity"`
	NilaiKolom         map[string]string         `json:"nilai_kolom"`
}

type SaveForm struct {
	DusunID           int64             `json:"dusun_id"`
	NIK               string            `json:"nik"`
	Nama              string            `json:"nama"`
	TanggalLahir      string            `json:"tanggal_lahir"`
	JenisKelamin      string            `json:"jenis_kelamin"`
	HPHT              string            `json:"hpht"`
	Lila              string            `json:"lila"`
	NamaAnak          string            `json:"nama_anak"`
	NIKAnak           string            `json:"nik_anak"`
	TanggalLahirAnak  string            `json:"tanggal_lahir_anak"`
	LilaAnak          string            `json:"lila_anak"`
	NamaIbu           string            `json:"nama_ibu"`
	NIKIbu            string            `json:"nik_ibu"`
	TanggalLahirIbu   string            `json:"tanggal_lahir_ibu"`
	ExpectedUpdatedAt string            `json:"expected_updated_at"`
	Kolom             map[string]string `json:"kolom"`
}

func Index(r *web.Request) *web.Response {
	kode, ok := mbg.PathsFrom(r).ResolveKategori(r.PathValue("kategori"))
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	kategori, err := models.FindKategoriByKode(r, kode)
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	today := models.TodayWIB(r)
	var filters ListFilters
	if r.HasSession() {
		if saved, ok := r.Session().Value[ListFilters](filterSessionKey(kode)); ok {
			filters = saved
		}
	}

	perPage := 15
	switch filters.PerPage {
	case 15, 30, 50, 100:
		perPage = filters.PerPage
	}
	page := max(1, filters.Page)

	dusunScope := user.EffectiveDusunID()
	effectiveDusun := filters.DusunID
	if dusunScope != nil {
		effectiveDusun = *dusunScope
	}

	dusuns, err := actions.ScopedDusuns(r, dusunScope)
	if err != nil {
		return web.Fail(err)
	}
	dusunNameByID := make(map[int64]string, len(dusuns))
	for _, d := range dusuns {
		dusunNameByID[d.ID] = d.Nama
	}

	q := model.Query[models.Penerima]().
		WhereEq("kategori_id", kategori.ID)

	if effectiveDusun > 0 {
		q = q.WhereEq("dusun_id", effectiveDusun)
	}
	if filters.JenisKelamin == "L" || filters.JenisKelamin == "P" {
		q = q.WhereEq("jenis_kelamin", filters.JenisKelamin)
	}
	if s := models.EscapeLike(filters.Search); s != "" {
		pat := "%" + s + "%"
		q = q.WhereGroup(func(sub *model.Builder[models.Penerima]) *model.Builder[models.Penerima] {
			return sub.
				WhereLike("nama", pat, false).
				OrWhereLike("nik", pat, false).
				OrWhereLike("nama_ibu", pat, false).
				OrWhereLike("nik_ibu", pat, false).
				OrWhereLike("nama_anak", pat, false).
				OrWhereLike("nik_anak", pat, false)
		})
	}

	allRows, err := q.OrderBy("nama").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	// Single-pass validation tally + filter; hydrate nilai_kolom ONLY for the active page slice.
	type matchedEntry struct {
		p        *models.Penerima
		warnings []models.GuidelineWarning
		sev      string
	}
	matched := make([]matchedEntry, 0, min(len(allRows), perPage*2))
	counts := map[string]int{"all": 0, "merah": 0, "kuning": 0, "valid": 0}
	for i := range allRows {
		p := &allRows[i]
		warnings := p.GuidelineWarnings(today, kode)
		sev := models.SeverityFromWarnings(warnings)

		counts["all"]++
		switch sev {
		case "danger":
			counts["merah"]++
		case "warning":
			counts["kuning"]++
		default:
			counts["valid"]++
		}

		if !matchesValidationFilter(sev, filters.StatusValidasi) {
			continue
		}
		matched = append(matched, matchedEntry{p: p, warnings: warnings, sev: sev})
	}

	total := len(matched)
	lastPage := max(1, (total+perPage-1)/perPage)
	if page > lastPage {
		page = lastPage
	}
	start := (page - 1) * perPage
	end := min(total, start+perPage)
	pageMatched := matched[start:end]

	// Hydrate dynamic values ONLY for the 15-100 rows on the current page (prevents huge WhereIn & RAM bloat).
	nilaiByPenerima := make(map[int64]map[string]string, len(pageMatched))
	if len(pageMatched) > 0 {
		pageIDs := make([]int64, len(pageMatched))
		for i, m := range pageMatched {
			pageIDs[i] = m.p.ID
		}
		nvs, err := model.Query[models.NilaiKolomDinamis]().WhereIn("penerima_id", pageIDs).Get(r)
		if err != nil {
			return web.Fail(err)
		}
		for _, nv := range nvs {
			if nv.Nilai == nil {
				continue
			}
			mm := nilaiByPenerima[nv.PenerimaID]
			if mm == nil {
				mm = make(map[string]string)
				nilaiByPenerima[nv.PenerimaID] = mm
			}
			mm[strconv.FormatInt(nv.KolomID, 10)] = *nv.Nilai
		}
	}

	pageItems := make([]PenerimaRow, 0, len(pageMatched))
	for _, m := range pageMatched {
		nilaiMap := nilaiByPenerima[m.p.ID]
		if nilaiMap == nil {
			nilaiMap = map[string]string{}
		}
		pageItems = append(pageItems, toPenerimaRow(m.p, kode, dusunNameByID[m.p.DusunID], m.warnings, m.sev, nilaiMap))
	}

	koloms, err := actions.ActiveKolomForKategori(r, kategori.ID)
	if err != nil {
		return web.Fail(err)
	}
	kolomPayload := make([]map[string]any, 0, len(koloms))
	for i := range koloms {
		k := &koloms[i]
		kolomPayload = append(kolomPayload, map[string]any{
			"id":          k.ID,
			"kategori_id": k.KategoriID,
			"nama_kolom":  k.NamaKolom,
			"tipe_data":   k.TipeData,
			"opsi":        k.Opsi,
			"options":     k.Options(),
			"wajib":       k.Wajib,
			"urutan":      k.Urutan,
		})
	}

	// Preload max 25 Master Ibu rows (PRD 1.4)
	miQ := model.Query[models.MasterIbu]().OrderBy("nama").Limit(25)
	if dusunScope != nil {
		miQ = miQ.WhereEq("dusun_id", *dusunScope)
	}
	masterIbus, err := miQ.Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Penerima/Index", inertia.Props{
		"kategori": map[string]any{
			"id":                  kategori.ID,
			"nama":                kategori.Nama,
			"kode":                kategori.Kode,
			"allowed_transitions": models.AllowedNextKodes(kode),
		},
		"items": pageItems,
		"pagination": map[string]any{
			"current_page": page,
			"last_page":    lastPage,
			"per_page":     perPage,
			"total":        total,
			"from":         min(total, start+1),
			"to":           end,
		},
		"filters": map[string]any{
			"search":          filters.Search,
			"dusun_id":        effectiveDusun,
			"jenis_kelamin":   filters.JenisKelamin,
			"status_validasi": filters.StatusValidasi,
			"per_page":        perPage,
		},
		"severityCounts": counts,
		"dusuns":         dusuns,
		"koloms":         kolomPayload,
		"masterIbus":     masterIbus,
	})
}

func Store(r *web.Request) *web.Response {
	kode, ok := mbg.PathsFrom(r).ResolveKategori(r.PathValue("kategori"))
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	kategori, err := models.FindKategoriByKode(r, kode)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Bind[SaveForm]()
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	today := models.TodayWIB(r)
	koloms, err := actions.ActiveKolomForKategori(r, kategori.ID)
	if err != nil {
		return web.Fail(err)
	}

	p, fieldErrs, err := validateAndBuildPenerima(r, user, kode, kategori.ID, 0, form, koloms, today)
	if err != nil {
		return web.Fail(err)
	}
	if len(fieldErrs) > 0 {
		return invalidErrors(fieldErrs)
	}

	if err := db.Transaction(r, func(ctx context.Context) error {
		if err := model.Create(ctx, &p); err != nil {
			if db.IsUniqueViolation(err) {
				return errDuplicateNIK
			}
			return err
		}
		if err := actions.SyncDynamicValuesAndHPHT(ctx, &p, kode, koloms, form.Kolom); err != nil {
			return err
		}
		return actions.SyncPenerimaMasterIbu(ctx, &p, kode, user.IsPetugasDusun())
	}); err != nil {
		if errors.Is(err, errDuplicateNIK) {
			return web.Invalid("nik", "NIK sudah terdaftar pada data penerima lain.")
		}
		return web.Fail(err)
	}
	actions.InvalidatePortalCache(r)

	dusunID := p.DusunID
	models.RecordActivity(r, user, &dusunID, nil, "penerima.create", fmt.Sprintf("Menambah penerima kategori %s", kode))

	redirect := web.Back().With("success", fmt.Sprintf("Data %s berhasil disimpan.", kategori.Nama))
	if msg := nikMismatchWarning(&p); msg != "" {
		redirect = redirect.With("warning", msg)
	}
	return redirect
}

func Update(r *web.Request) *web.Response {
	kode, ok := mbg.PathsFrom(r).ResolveKategori(r.PathValue("kategori"))
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	kategori, err := models.FindKategoriByKode(r, kode)
	if err != nil {
		return web.Fail(err)
	}

	existing, err := model.FromRoute[models.Penerima](r, "penerima")
	if err != nil {
		return web.Fail(err)
	}
	if existing.KategoriID != kategori.ID {
		return web.Abort(http.StatusNotFound)
	}

	user := models.CurrentUser(r)
	if scope := user.EffectiveDusunID(); scope != nil && existing.DusunID != *scope {
		return web.Abort(http.StatusForbidden)
	}

	form, err := r.Bind[SaveForm]()
	if err != nil {
		return web.Fail(err)
	}

	// Optimistic Locking (PRD 5.1)
	if expected := strings.TrimSpace(form.ExpectedUpdatedAt); expected != "" {
		currentISO := existing.UpdatedAtISO()
		if currentISO != "" && expected != currentISO {
			return web.Back().With("warning", "Data telah diperbarui oleh pengguna lain. Muat ulang halaman sebelum menyimpan perubahan.")
		}
	}

	today := models.TodayWIB(r)
	koloms, err := actions.ActiveKolomForKategori(r, kategori.ID)
	if err != nil {
		return web.Fail(err)
	}

	built, fieldErrs, err := validateAndBuildPenerima(r, user, kode, kategori.ID, existing.ID, form, koloms, today)
	if err != nil {
		return web.Fail(err)
	}
	if len(fieldErrs) > 0 {
		return invalidErrors(fieldErrs)
	}

	built.ID = existing.ID
	built.CreatedAt = existing.CreatedAt
	expected := strings.TrimSpace(form.ExpectedUpdatedAt)

	if err := db.Transaction(r, func(ctx context.Context) error {
		locked, err := model.Query[models.Penerima]().WhereEq("id", existing.ID).LockForUpdate().First(ctx)
		if err != nil {
			return err
		}
		if expected != "" {
			currentISO := locked.UpdatedAtISO()
			if currentISO != "" && expected != currentISO {
				return errConcurrentEdit
			}
		}
		if err := model.Save(ctx, &built); err != nil {
			if db.IsUniqueViolation(err) {
				return errDuplicateNIK
			}
			return err
		}
		if err := actions.SyncDynamicValuesAndHPHT(ctx, &built, kode, koloms, form.Kolom); err != nil {
			return err
		}
		return actions.SyncPenerimaMasterIbu(ctx, &built, kode, user.IsPetugasDusun())
	}); err != nil {
		if errors.Is(err, errConcurrentEdit) {
			return web.Back().With("warning", "Data telah diperbarui oleh pengguna lain. Muat ulang halaman sebelum menyimpan perubahan.")
		}
		if errors.Is(err, errDuplicateNIK) {
			return web.Invalid("nik", "NIK sudah digunakan oleh penerima lain.")
		}
		return web.Fail(err)
	}
	actions.InvalidatePortalCache(r)

	dusunID := built.DusunID
	models.RecordActivity(r, user, &dusunID, nil, "penerima.update", fmt.Sprintf("Memperbarui penerima #%d kategori %s", built.ID, kode))

	redirect := web.Back().With("success", "Perubahan data penerima berhasil disimpan.")
	if msg := nikMismatchWarning(&built); msg != "" {
		redirect = redirect.With("warning", msg)
	}
	return redirect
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

	existing, err := model.FromRoute[models.Penerima](r, "penerima")
	if err != nil {
		return web.Fail(err)
	}
	if existing.KategoriID != kategori.ID {
		return web.Abort(http.StatusNotFound)
	}

	user := models.CurrentUser(r)
	if scope := user.EffectiveDusunID(); scope != nil && existing.DusunID != *scope {
		return web.Abort(http.StatusForbidden)
	}

	dusunID := existing.DusunID
	if err := model.Delete(r, &existing); err != nil {
		return web.Fail(err)
	}
	actions.InvalidatePortalCache(r)

	models.RecordActivity(r, user, &dusunID, nil, "penerima.delete", fmt.Sprintf("Menghapus penerima #%d kategori %s", existing.ID, kode))

	return web.Back().With("success", "Data penerima berhasil dihapus.")
}

func validateAndBuildPenerima(
	r *web.Request,
	user *models.User,
	kode string,
	kategoriID int64,
	ignoreID int64,
	form SaveForm,
	koloms []models.KolomDinamis,
	today date.Date,
) (models.Penerima, map[string]string, error) {
	errs := make(map[string]string)

	// Force dusun_id for petugas_dusun (anti-IDOR)
	dusunID := form.DusunID
	if scope := user.EffectiveDusunID(); scope != nil {
		dusunID = *scope
	}
	if dusunID <= 0 {
		errs["dusun_id"] = "Wilayah dusun wajib dipilih."
	} else {
		exists, err := model.Query[models.Dusun]().WhereEq("id", dusunID).Exists(r)
		if err != nil {
			return models.Penerima{}, nil, err
		}
		if !exists {
			errs["dusun_id"] = "Wilayah dusun tidak ditemukan."
		}
	}

	nik := models.DigitsOnly(form.NIK)
	if !models.IsDigits16(nik) {
		errs["nik"] = "NIK wajib tepat 16 digit angka."
	} else {
		uq := model.Query[models.Penerima]().WhereEq("nik", nik)
		if ignoreID > 0 {
			uq = uq.WhereNe("id", ignoreID)
		}
		exists, err := uq.Exists(r)
		if err != nil {
			return models.Penerima{}, nil, err
		}
		if exists {
			errs["nik"] = "NIK sudah terdaftar pada penerima lain."
		}
	}

	nama := strings.ToUpper(strings.TrimSpace(form.Nama))
	if nama == "" {
		errs["nama"] = "Nama lengkap wajib diisi."
	} else if len([]rune(nama)) > 255 {
		errs["nama"] = "Nama lengkap maksimal 255 karakter."
	}

	var dob date.Date
	if strings.TrimSpace(form.TanggalLahir) == "" {
		errs["tanggal_lahir"] = "Tanggal lahir wajib diisi."
	} else if parsed, err := date.Parse(strings.TrimSpace(form.TanggalLahir)); err != nil {
		errs["tanggal_lahir"] = "Format tanggal lahir harus YYYY-MM-DD."
	} else if parsed.After(today) {
		errs["tanggal_lahir"] = "Tanggal lahir tidak boleh melebihi hari ini."
	} else {
		dob = parsed
	}

	jk := strings.ToUpper(strings.TrimSpace(form.JenisKelamin))
	if kode == models.KategoriBumil || kode == models.KategoriBusui {
		if jk != "P" {
			errs["jenis_kelamin"] = "Jenis kelamin pada kategori Ibu Hamil & Ibu Menyusui wajib Perempuan (P)."
		}
	} else {
		if jk != "L" && jk != "P" {
			errs["jenis_kelamin"] = "Jenis kelamin wajib L atau P."
		}
	}

	var lilaPtr *string
	if strings.TrimSpace(form.Lila) != "" {
		norm, err := actions.NormalizeDecimalString(form.Lila)
		if err != nil {
			errs["lila"] = "LILA " + err.Error() + "."
		} else {
			lilaPtr = &norm
		}
	}

	var (
		hphtPtr     *date.Date
		namaAnakPtr *string
		nikAnakPtr  *string
		dobAnakPtr  *date.Date
		lilaAnakPtr *string
		namaIbuPtr  *string
		nikIbuPtr   *string
		dobIbuPtr   *date.Date
	)

	if kode == models.KategoriBumil && strings.TrimSpace(form.HPHT) != "" {
		if parsed, err := date.Parse(strings.TrimSpace(form.HPHT)); err != nil {
			errs["hpht"] = "Format HPHT harus YYYY-MM-DD."
		} else if parsed.After(today) {
			errs["hpht"] = "Tanggal HPHT tidak boleh di masa depan."
		} else {
			hphtPtr = &parsed
		}
	}

	if kode == models.KategoriBusui {
		if na := strings.ToUpper(strings.TrimSpace(form.NamaAnak)); na != "" {
			if len([]rune(na)) > 255 {
				errs["nama_anak"] = "Nama anak maksimal 255 karakter."
			} else {
				namaAnakPtr = &na
			}
		}
		if rawNikAnak := strings.TrimSpace(form.NIKAnak); rawNikAnak != "" {
			clean := models.DigitsOnly(rawNikAnak)
			if !models.IsDigits16(clean) {
				errs["nik_anak"] = "NIK anak wajib tepat 16 digit angka."
			} else if clean == nik {
				errs["nik_anak"] = "NIK anak tidak boleh sama dengan NIK ibu."
			} else {
				nikAnakPtr = &clean
			}
		}
		if rawDobAnak := strings.TrimSpace(form.TanggalLahirAnak); rawDobAnak != "" {
			if parsed, err := date.Parse(rawDobAnak); err != nil {
				errs["tanggal_lahir_anak"] = "Format tanggal lahir anak harus YYYY-MM-DD."
			} else if parsed.After(today) {
				errs["tanggal_lahir_anak"] = "Tanggal lahir anak tidak boleh melebihi hari ini."
			} else if !dob.IsZero() && !parsed.After(dob) {
				errs["tanggal_lahir_anak"] = "Tanggal lahir anak harus lebih muda dari tanggal lahir ibu."
			} else {
				dobAnakPtr = &parsed
			}
		}
		if strings.TrimSpace(form.LilaAnak) != "" {
			norm, err := actions.NormalizeDecimalString(form.LilaAnak)
			if err != nil {
				errs["lila_anak"] = "LILA anak " + err.Error() + "."
			} else {
				lilaAnakPtr = &norm
			}
		}
	}

	if kode == models.KategoriBatita || kode == models.KategoriBalita {
		if ni := strings.ToUpper(strings.TrimSpace(form.NamaIbu)); ni != "" {
			if len([]rune(ni)) > 255 {
				errs["nama_ibu"] = "Nama ibu maksimal 255 karakter."
			} else {
				namaIbuPtr = &ni
			}
		}
		if rawNikIbu := strings.TrimSpace(form.NIKIbu); rawNikIbu != "" {
			clean := models.DigitsOnly(rawNikIbu)
			if !models.IsDigits16(clean) {
				errs["nik_ibu"] = "NIK ibu wajib tepat 16 digit angka."
			} else if clean == nik {
				errs["nik_ibu"] = "NIK ibu tidak boleh sama dengan NIK anak."
			} else {
				nikIbuPtr = &clean
			}
		}
		if rawDobIbu := strings.TrimSpace(form.TanggalLahirIbu); rawDobIbu != "" {
			if parsed, err := date.Parse(rawDobIbu); err != nil {
				errs["tanggal_lahir_ibu"] = "Format tanggal lahir ibu harus YYYY-MM-DD."
			} else if parsed.After(today) {
				errs["tanggal_lahir_ibu"] = "Tanggal lahir ibu tidak boleh melebihi hari ini."
			} else {
				dobIbuPtr = &parsed
			}
		}
	}

	for fk, msg := range actions.ValidateDynamicKolomValues(koloms, form.Kolom) {
		errs[fk] = msg
	}

	p := models.Penerima{
		DusunID:          dusunID,
		KategoriID:       kategoriID,
		NIK:              nik,
		Nama:             nama,
		TanggalLahir:     dob,
		JenisKelamin:     jk,
		HPHT:             hphtPtr,
		Lila:             lilaPtr,
		NamaAnak:         namaAnakPtr,
		NIKAnak:          nikAnakPtr,
		TanggalLahirAnak: dobAnakPtr,
		LilaAnak:         lilaAnakPtr,
		NamaIbu:          namaIbuPtr,
		NIKIbu:           nikIbuPtr,
		TanggalLahirIbu:  dobIbuPtr,
	}

	return p, errs, nil
}

func nikMismatchWarning(p *models.Penerima) string {
	expected := models.ExpectedDobSegmentFrom(p.TanggalLahir, p.JenisKelamin)
	if models.IsDigits16(p.NIK) && expected != "" && p.NIK[6:12] != expected {
		return fmt.Sprintf("Perhatian: digit 7–12 NIK (%s) tidak cocok dengan tanggal lahir/jenis kelamin (seharusnya %s). Baris ditandai Merah untuk pengecekan ulang.", p.NIK[6:12], expected)
	}
	return ""
}

func matchesValidationFilter(sev, filter string) bool {
	switch filter {
	case "merah":
		return sev == "danger"
	case "kuning":
		return sev == "warning"
	case "bermasalah":
		return sev == "danger" || sev == "warning"
	case "valid":
		return sev == "success"
	default:
		return true
	}
}

func toPenerimaRow(p *models.Penerima, kode, dusunNama string, warnings []models.GuidelineWarning, sev string, nilaiMap map[string]string) PenerimaRow {
	return PenerimaRow{
		ID:                 p.ID,
		DusunID:            p.DusunID,
		DusunNama:          dusunNama,
		KategoriID:         p.KategoriID,
		KategoriKode:       kode,
		NIK:                p.NIK,
		Nama:               p.Nama,
		TanggalLahir:       dateToStr(p.TanggalLahir),
		JenisKelamin:       p.JenisKelamin,
		HPHT:               models.FormatDatePtrISO(p.HPHT),
		Lila:               models.DerefTrim(p.Lila),
		NamaAnak:           models.DerefTrim(p.NamaAnak),
		NIKAnak:            models.DerefTrim(p.NIKAnak),
		TanggalLahirAnak:   models.FormatDatePtrISO(p.TanggalLahirAnak),
		LilaAnak:           models.DerefTrim(p.LilaAnak),
		NamaIbu:            models.DerefTrim(p.NamaIbu),
		NIKIbu:             models.DerefTrim(p.NIKIbu),
		TanggalLahirIbu:    models.FormatDatePtrISO(p.TanggalLahirIbu),
		UpdatedAtISO:       p.UpdatedAtISO(),
		GuidelineWarnings:  warnings,
		ValidationSeverity: sev,
		NilaiKolom:         nilaiMap,
	}
}

func dateToStr(d date.Date) string {
	if d.IsZero() {
		return ""
	}
	return d.String()
}

func invalidErrors(errs map[string]string) *web.Response {
	if len(errs) == 0 {
		return web.Invalid("form", "Data tidak valid.")
	}
	keys := make([]string, 0, len(errs))
	for k := range errs {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	var ve validation.Errors
	for _, k := range keys {
		ve.Add(k, errs[k])
	}
	return web.InvalidErrors(ve)
}
