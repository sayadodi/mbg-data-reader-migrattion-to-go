package masteribu

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/mbg"
	"app/models"
)

var errDuplicateMasterIbuNIK = errors.New("duplicate master_ibu nik")

type ListFilters struct {
	Search  string `json:"search"`
	DusunID int64  `json:"dusun_id"`
	Status  string `json:"status"`
	PerPage int    `json:"per_page"`
	Page    int    `json:"page"`
}

type FilterRequest struct {
	ListFilters
	Reset bool `json:"reset"`
}

const masterIbuFilterSessionKey = "mbg_flt_masteribu"

func Filter(r *web.Request) *web.Response {
	req, err := r.Bind[FilterRequest]()
	if err != nil {
		return web.Fail(err)
	}
	if r.HasSession() {
		if req.Reset {
			r.Session().Forget(masterIbuFilterSessionKey)
		} else {
			req.Search = strings.TrimSpace(req.Search)
			if len(req.Search) > 120 {
				req.Search = req.Search[:120]
			}
			r.Session().Put(masterIbuFilterSessionKey, req.ListFilters)
		}
	}
	return web.Redirect(mbg.PathsFrom(r).MasterIbu)
}

type SearchFilters struct {
	Q        string `json:"q"`
	ExactNIK string `json:"exact_nik"`
	Context  string `json:"context"`
}

type SaveForm struct {
	DusunID      int64  `json:"dusun_id"`
	NIK          string `json:"nik"`
	Nama         string `json:"nama"`
	TanggalLahir string `json:"tanggal_lahir"`
}

type ActiveRelationDetail struct {
	ID                 int64                     `json:"id"`
	KategoriKode       string                    `json:"kategori_kode"`
	KategoriNama       string                    `json:"kategori_nama"`
	DusunNama          string                    `json:"dusun_nama"`
	SameDusun          bool                      `json:"same_dusun"`
	HPHT               string                    `json:"hpht"`
	Lila               string                    `json:"lila"`
	NamaAnak           string                    `json:"nama_anak"`
	NIKAnak            string                    `json:"nik_anak"`
	TanggalLahirAnak   string                    `json:"tanggal_lahir_anak"`
	LilaAnak           string                    `json:"lila_anak"`
	ValidationSeverity string                    `json:"validation_severity"`
	GuidelineWarnings  []models.GuidelineWarning `json:"guideline_warnings"`
}

type ChildRelationDetail struct {
	ID                 int64                     `json:"id"`
	KategoriKode       string                    `json:"kategori_kode"`
	KategoriNama       string                    `json:"kategori_nama"`
	DusunNama          string                    `json:"dusun_nama"`
	SameDusun          bool                      `json:"same_dusun"`
	Nama               string                    `json:"nama"`
	NIK                string                    `json:"nik"`
	TanggalLahir       string                    `json:"tanggal_lahir"`
	JenisKelamin       string                    `json:"jenis_kelamin"`
	Lila               string                    `json:"lila"`
	ValidationSeverity string                    `json:"validation_severity"`
	GuidelineWarnings  []models.GuidelineWarning `json:"guideline_warnings"`
}

type MasterIbuRow struct {
	ID            int64                 `json:"id"`
	DusunID       int64                 `json:"dusun_id"`
	DusunNama     string                `json:"dusun_nama"`
	NIK           string                `json:"nik"`
	Nama          string                `json:"nama"`
	TanggalLahir  string                `json:"tanggal_lahir"`
	HasInvalidNIK bool                  `json:"has_invalid_nik"`
	ActiveStatus  string                `json:"active_status"`
	ChildrenCount int                   `json:"children_count"`
	CanDelete     bool                  `json:"can_delete"`
	ActiveDetail  *ActiveRelationDetail `json:"active_detail"`
	Children      []ChildRelationDetail `json:"children"`
}

func Index(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	var filters ListFilters
	if r.HasSession() {
		if saved, ok := r.Session().Value[ListFilters](masterIbuFilterSessionKey); ok {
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
	dusunByID := make(map[int64]string, len(dusuns))
	for _, d := range dusuns {
		dusunByID[d.ID] = d.Nama
	}

	kategoris, _, err := actions.KategoriMaps(r)
	if err != nil {
		return web.Fail(err)
	}
	katByID := make(map[int64]models.KategoriPenerima, len(kategoris))
	for _, k := range kategoris {
		katByID[k.ID] = k
	}

	q := model.Query[models.MasterIbu]()
	if effectiveDusun > 0 {
		q = q.WhereEq("dusun_id", effectiveDusun)
	}
	if s := strings.TrimSpace(filters.Search); s != "" {
		pat := "%" + models.EscapeLike(s) + "%"
		q = q.WhereGroup(func(sub *model.Builder[models.MasterIbu]) *model.Builder[models.MasterIbu] {
			return sub.WhereLike("nama", pat, false).OrWhereLike("nik", pat, false)
		})
	}

	allItems, err := q.OrderBy("nama").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	// Index-only scans for status counts & filtering (scales safely past SQL parameter limits)
	activeSet := map[string]struct{}{}
	hasChildSet := map[string]struct{}{}
	if len(allItems) > 0 {
		type nikRow struct {
			NIK string `db:"nik"`
		}
		activeNiks, err := db.Select[nikRow](r, "select nik from penerima")
		if err != nil {
			return web.Fail(err)
		}
		activeSet = make(map[string]struct{}, len(activeNiks))
		for _, row := range activeNiks {
			activeSet[row.NIK] = struct{}{}
		}

		type nikIbuRow struct {
			NIKIbu string `db:"nik_ibu"`
		}
		childParentNiks, err := db.Select[nikIbuRow](r, "select distinct nik_ibu from penerima where nik_ibu is not null and nik_ibu <> ''")
		if err != nil {
			return web.Fail(err)
		}
		hasChildSet = make(map[string]struct{}, len(childParentNiks))
		for _, row := range childParentNiks {
			if trimmed := strings.TrimSpace(row.NIKIbu); trimmed != "" {
				hasChildSet[trimmed] = struct{}{}
			}
		}
	}

	statusFilter := strings.TrimSpace(filters.Status)
	statusCounts := map[string]int{
		"all":     len(allItems),
		"aktif":   0,
		"anak":    0,
		"bebas":   0,
		"invalid": 0,
	}

	filtered := make([]models.MasterIbu, 0, len(allItems))
	for i := range allItems {
		m := &allItems[i]
		_, hasActive := activeSet[m.NIK]
		_, hasKids := hasChildSet[m.NIK]
		isInvalid := m.HasInvalidNIK()

		if hasActive {
			statusCounts["aktif"]++
		}
		if hasKids {
			statusCounts["anak"]++
		}
		if !hasActive && !hasKids {
			statusCounts["bebas"]++
		}
		if isInvalid {
			statusCounts["invalid"]++
		}

		keep := true
		switch statusFilter {
		case "aktif":
			keep = hasActive
		case "anak":
			keep = hasKids
		case "bebas":
			keep = !hasActive && !hasKids
		case "invalid":
			keep = isInvalid
		default:
			statusFilter = ""
		}
		if keep {
			filtered = append(filtered, *m)
		}
	}

	total := len(filtered)
	lastPage := max(1, (total+perPage-1)/perPage)
	if page > lastPage {
		page = lastPage
	}
	start := (page - 1) * perPage
	end := min(total, start+perPage)
	pageSlice := filtered[start:end]

	// Hydrate detailed active + child relations ONLY for the current page (15–100 rows max)
	today := models.TodayWIB(r)
	activeMap := map[string]string{}
	activeDetailMap := map[string]*ActiveRelationDetail{}
	childrenMap := map[string][]ChildRelationDetail{}
	if len(pageSlice) > 0 {
		pageNiks := make([]string, len(pageSlice))
		for i, m := range pageSlice {
			pageNiks[i] = m.NIK
		}

		activeRecs, err := model.Query[models.Penerima]().WhereIn("nik", pageNiks).Get(r)
		if err != nil {
			return web.Fail(err)
		}
		for i := range activeRecs {
			ar := &activeRecs[i]
			katNama, katKode := "Aktif", ""
			if k, ok := katByID[ar.KategoriID]; ok {
				katNama = k.Nama
				katKode = k.Kode
			}
			sameDusun := dusunScope == nil || ar.DusunID == *dusunScope
			dusunLabel := "Dusun lain"
			if sameDusun {
				dusunLabel = dusunByID[ar.DusunID]
			}
			warnings := ar.GuidelineWarnings(today, katKode)
			sev := models.SeverityFromWarnings(warnings)
			namaAnak := models.DerefTrim(ar.NamaAnak)
			nikAnak := models.DerefTrim(ar.NIKAnak)
			if !sameDusun {
				if namaAnak != "" {
					namaAnak = models.MaskName(namaAnak)
				}
				if nikAnak != "" {
					nikAnak = models.MaskNIK(nikAnak)
				}
			}

			activeMap[ar.NIK] = katNama
			activeDetailMap[ar.NIK] = &ActiveRelationDetail{
				ID:                 ar.ID,
				KategoriKode:       katKode,
				KategoriNama:       katNama,
				DusunNama:          dusunLabel,
				SameDusun:          sameDusun,
				HPHT:               models.FormatDatePtrISO(ar.HPHT),
				Lila:               models.DerefTrim(ar.Lila),
				NamaAnak:           namaAnak,
				NIKAnak:            nikAnak,
				TanggalLahirAnak:   models.FormatDatePtrISO(ar.TanggalLahirAnak),
				LilaAnak:           models.DerefTrim(ar.LilaAnak),
				ValidationSeverity: sev,
				GuidelineWarnings:  warnings,
			}
		}

		childRecs, err := model.Query[models.Penerima]().
			WhereIn("nik_ibu", pageNiks).
			OrderBy("tanggal_lahir").
			OrderBy("id").
			Get(r)
		if err != nil {
			return web.Fail(err)
		}
		for i := range childRecs {
			cr := &childRecs[i]
			ibuNIK := models.DerefTrim(cr.NIKIbu)
			if ibuNIK == "" {
				continue
			}
			katNama, katKode := "Anak", ""
			if k, ok := katByID[cr.KategoriID]; ok {
				katNama = k.Nama
				katKode = k.Kode
			}
			sameDusun := dusunScope == nil || cr.DusunID == *dusunScope
			dusunLabel := "Dusun lain"
			if sameDusun {
				dusunLabel = dusunByID[cr.DusunID]
			}
			dobStr := ""
			if !cr.TanggalLahir.IsZero() {
				dobStr = cr.TanggalLahir.String()
			}
			namaLabel := cr.Nama
			nikLabel := cr.NIK
			if !sameDusun {
				namaLabel = models.MaskName(cr.Nama)
				nikLabel = models.MaskNIK(cr.NIK)
			}
			warnings := cr.GuidelineWarnings(today, katKode)
			sev := models.SeverityFromWarnings(warnings)

			childrenMap[ibuNIK] = append(childrenMap[ibuNIK], ChildRelationDetail{
				ID:                 cr.ID,
				KategoriKode:       katKode,
				KategoriNama:       katNama,
				DusunNama:          dusunLabel,
				SameDusun:          sameDusun,
				Nama:               namaLabel,
				NIK:                nikLabel,
				TanggalLahir:       dobStr,
				JenisKelamin:       cr.JenisKelamin,
				Lila:               models.DerefTrim(cr.Lila),
				ValidationSeverity: sev,
				GuidelineWarnings:  warnings,
			})
		}
	}

	rows := make([]MasterIbuRow, 0, len(pageSlice))
	for i := range pageSlice {
		m := &pageSlice[i]
		invalid := m.HasInvalidNIK()
		activeStat := activeMap[m.NIK]
		kids := childrenMap[m.NIK]
		if kids == nil {
			kids = []ChildRelationDetail{}
		}
		childCnt := len(kids)
		canDelete := (activeStat == "" && childCnt == 0) || invalid

		rows = append(rows, MasterIbuRow{
			ID:            m.ID,
			DusunID:       m.DusunID,
			DusunNama:     dusunByID[m.DusunID],
			NIK:           m.NIK,
			Nama:          m.Nama,
			TanggalLahir:  models.FormatDatePtrISO(m.TanggalLahir),
			HasInvalidNIK: invalid,
			ActiveStatus:  activeStat,
			ChildrenCount: childCnt,
			CanDelete:     canDelete,
			ActiveDetail:  activeDetailMap[m.NIK],
			Children:      kids,
		})
	}

	return inertia.Render("MasterIbu/Index", inertia.Props{
		"items": rows,
		"pagination": map[string]any{
			"current_page": page,
			"last_page":    lastPage,
			"per_page":     perPage,
			"total":        total,
			"from":         min(total, start+1),
			"to":           end,
		},
		"filters": map[string]any{
			"search":   filters.Search,
			"dusun_id": effectiveDusun,
			"status":   statusFilter,
			"per_page": perPage,
		},
		"status_counts": statusCounts,
		"dusuns":        dusuns,
	})
}

func Search(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	dusunScope := user.EffectiveDusunID()
	f, _ := r.Bind[SearchFilters]()

	qText := strings.TrimSpace(f.Q)

	miQ := model.Query[models.MasterIbu]()
	if dusunScope != nil {
		miQ = miQ.WhereEq("dusun_id", *dusunScope)
	}
	if qText != "" {
		pat := "%" + models.EscapeLike(qText) + "%"
		miQ = miQ.WhereGroup(func(sub *model.Builder[models.MasterIbu]) *model.Builder[models.MasterIbu] {
			return sub.WhereLike("nama", pat, false).OrWhereLike("nik", pat, false)
		})
	}

	list, err := miQ.OrderBy("nama").Limit(25).Get(r)
	if err != nil {
		return web.Fail(err)
	}

	activeMap := map[string]string{}
	if f.Context == "main" && len(list) > 0 {
		niks := make([]string, len(list))
		for i, m := range list {
			niks[i] = m.NIK
		}
		activeRecs, err := model.Query[models.Penerima]().With("kategori").WhereIn("nik", niks).Get(r)
		if err != nil {
			return web.Fail(err)
		}
		for _, ar := range activeRecs {
			katNama := "Aktif"
			if ar.Kategori != nil {
				katNama = ar.Kategori.Nama
			}
			activeMap[ar.NIK] = katNama
		}
	}

	results := make([]map[string]any, 0, len(list))
	for i := range list {
		m := &list[i]
		text := fmt.Sprintf("%s (%s)", m.Nama, m.NIK)
		if f.Context == "main" {
			if katNama, ok := activeMap[m.NIK]; ok {
				text = fmt.Sprintf("%s [Aktif: %s]", text, katNama)
			}
		}
		dobStr := ""
		if m.TanggalLahir != nil && !m.TanggalLahir.IsZero() {
			dobStr = m.TanggalLahir.String()
		}
		results = append(results, map[string]any{
			"id":            m.ID,
			"dusun_id":      m.DusunID,
			"nik":           m.NIK,
			"nama":          m.Nama,
			"tanggal_lahir": dobStr,
			"text":          text,
		})
	}

	if f.ExactNIK == "1" {
		cleanNIK := models.DigitsOnly(qText)
		var exact any = nil
		var activeRecipient any = nil

		if models.IsDigits16(cleanNIK) {
			if m, err := model.Query[models.MasterIbu]().With("dusun").WhereEq("nik", cleanNIK).First(r); err == nil {
				sameDusun := dusunScope == nil || m.DusunID == *dusunScope
				dusunLabel := "dusun lain"
				namaLabel := models.MaskName(m.Nama)
				dobStr := ""
				if sameDusun {
					if m.Dusun != nil {
						dusunLabel = m.Dusun.Nama
					} else {
						dusunLabel = ""
					}
					namaLabel = m.Nama
					dobStr = models.FormatDatePtrISO(m.TanggalLahir)
				}
				exact = map[string]any{
					"id":            m.ID,
					"dusun_id":      m.DusunID,
					"dusun":         dusunLabel,
					"same_dusun":    sameDusun,
					"nik":           m.NIK,
					"nama":          namaLabel,
					"tanggal_lahir": dobStr,
				}
			}

			if p, err := model.Query[models.Penerima]().With("dusun", "kategori").WhereEq("nik", cleanNIK).First(r); err == nil {
				sameDusun := dusunScope == nil || p.DusunID == *dusunScope
				dusunLabel := "dusun lain"
				namaLabel := models.MaskName(p.Nama)
				if sameDusun {
					if p.Dusun != nil {
						dusunLabel = p.Dusun.Nama
					} else {
						dusunLabel = ""
					}
					namaLabel = p.Nama
				}
				katNama := ""
				katKode := ""
				if p.Kategori != nil {
					katNama = p.Kategori.Nama
					katKode = p.Kategori.Kode
				}
				activeRecipient = map[string]any{
					"id":            p.ID,
					"nama":          namaLabel,
					"kategori":      katNama,
					"kategori_kode": katKode,
					"dusun":         dusunLabel,
					"same_dusun":    sameDusun,
				}
			}
		}

		return web.JSON(map[string]any{
			"results":          results,
			"exact":            exact,
			"active_recipient": activeRecipient,
		})
	}

	return web.JSON(map[string]any{
		"results": results,
	})
}

func Store(r *web.Request) *web.Response {
	form, err := r.Bind[SaveForm]()
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	today := models.TodayWIB(r)

	dusunID := form.DusunID
	if scope := user.EffectiveDusunID(); scope != nil {
		dusunID = *scope
	}
	if dusunID <= 0 {
		return web.Invalid("dusun_id", "Wilayah dusun wajib dipilih.")
	}
	dusunExists, err := model.Query[models.Dusun]().WhereEq("id", dusunID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	if !dusunExists {
		return web.Invalid("dusun_id", "Wilayah dusun tidak ditemukan.")
	}

	nik := models.DigitsOnly(form.NIK)
	if !models.IsDigits16(nik) {
		return web.Invalid("nik", "NIK ibu wajib tepat 16 digit angka.")
	}
	nama := strings.ToUpper(strings.TrimSpace(form.Nama))
	if nama == "" {
		return web.Invalid("nama", "Nama ibu wajib diisi.")
	}
	if len([]rune(nama)) > 255 {
		return web.Invalid("nama", "Nama ibu maksimal 255 karakter.")
	}

	var dobPtr *date.Date
	if raw := strings.TrimSpace(form.TanggalLahir); raw != "" {
		parsed, err := date.Parse(raw)
		if err != nil {
			return web.Invalid("tanggal_lahir", "Format tanggal lahir harus YYYY-MM-DD.")
		}
		if parsed.After(today) {
			return web.Invalid("tanggal_lahir", "Tanggal lahir tidak boleh di masa depan.")
		}
		dobPtr = &parsed
	}

	m := models.MasterIbu{
		DusunID:      dusunID,
		NIK:          nik,
		Nama:         nama,
		TanggalLahir: dobPtr,
	}
	if err := model.Create(r, &m); err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("nik", "NIK ibu sudah terdaftar di Master Data Ibu.")
		}
		return web.Fail(err)
	}

	models.RecordActivity(r, user, &dusunID, nil, "master_ibu.create", fmt.Sprintf("Menambah arsip Master Ibu #%d", m.ID))

	return web.Back().With("success", "Data Master Ibu berhasil ditambahkan.")
}

func Update(r *web.Request) *web.Response {
	existing, err := model.FromRoute[models.MasterIbu](r, "masterIbu")
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	dusunScope := user.EffectiveDusunID()
	if dusunScope != nil && existing.DusunID != *dusunScope {
		return web.Abort(http.StatusForbidden)
	}

	form, err := r.Bind[SaveForm]()
	if err != nil {
		return web.Fail(err)
	}

	today := models.TodayWIB(r)
	dusunID := form.DusunID
	if dusunScope != nil {
		dusunID = *dusunScope
	}
	if dusunID <= 0 {
		dusunID = existing.DusunID
	}
	if dusunID != existing.DusunID {
		dusunExists, err := model.Query[models.Dusun]().WhereEq("id", dusunID).Exists(r)
		if err != nil {
			return web.Fail(err)
		}
		if !dusunExists {
			return web.Invalid("dusun_id", "Wilayah dusun tidak ditemukan.")
		}
	}

	nik := models.DigitsOnly(form.NIK)
	if !models.IsDigits16(nik) {
		return web.Invalid("nik", "NIK ibu wajib tepat 16 digit angka.")
	}
	nama := strings.ToUpper(strings.TrimSpace(form.Nama))
	if nama == "" {
		return web.Invalid("nama", "Nama ibu wajib diisi.")
	}
	if len([]rune(nama)) > 255 {
		return web.Invalid("nama", "Nama ibu maksimal 255 karakter.")
	}

	var dobPtr *date.Date
	if raw := strings.TrimSpace(form.TanggalLahir); raw != "" {
		parsed, err := date.Parse(raw)
		if err != nil {
			return web.Invalid("tanggal_lahir", "Format tanggal lahir harus YYYY-MM-DD.")
		}
		if parsed.After(today) {
			return web.Invalid("tanggal_lahir", "Tanggal lahir tidak boleh di masa depan.")
		}
		dobPtr = &parsed
	}

	oldNIK := existing.NIK
	existing.DusunID = dusunID
	existing.NIK = nik
	existing.Nama = nama
	existing.TanggalLahir = dobPtr

	err = db.Transaction(r, func(tx context.Context) error {
		if err := model.Save(tx, &existing); err != nil {
			if db.IsUniqueViolation(err) {
				return errDuplicateMasterIbuNIK
			}
			return err
		}

		// Cascade update to Batita/Balita children linked by oldNIK (PRD 5.5)
		cascadeQ := model.Query[models.Penerima]().WhereEq("nik_ibu", oldNIK)
		if dusunScope != nil {
			cascadeQ = cascadeQ.WhereEq("dusun_id", *dusunScope)
		}
		vals := db.Values{
			"nama_ibu":          nama,
			"nik_ibu":           nik,
			"tanggal_lahir_ibu": dobPtr,
		}
		if _, err := cascadeQ.Update(tx, vals); err != nil {
			return err
		}
		return nil
	})
	if err != nil {
		if errors.Is(err, errDuplicateMasterIbuNIK) {
			return web.Invalid("nik", "NIK ibu sudah digunakan pada arsip lain.")
		}
		return web.Fail(err)
	}

	actions.InvalidatePortalCache(r)
	models.RecordActivity(r, user, &dusunID, nil, "master_ibu.update", fmt.Sprintf("Memperbarui Master Ibu #%d (+cascade anak)", existing.ID))

	return web.Back().With("success", "Data Master Ibu dan keterkaitan anak berhasil diperbarui.")
}

func Destroy(r *web.Request) *web.Response {
	existing, err := model.FromRoute[models.MasterIbu](r, "masterIbu")
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	if scope := user.EffectiveDusunID(); scope != nil && existing.DusunID != *scope {
		return web.Abort(http.StatusForbidden)
	}

	isActive, err := model.Query[models.Penerima]().WhereEq("nik", existing.NIK).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	hasChildren, err := model.Query[models.Penerima]().WhereEq("nik_ibu", existing.NIK).Exists(r)
	if err != nil {
		return web.Fail(err)
	}

	// Protected if linked UNLESS HasInvalidNIK() == true (PRD 5.5)
	if (isActive || hasChildren) && !existing.HasInvalidNIK() {
		return web.Back().With("error", "Master Ibu masih terhubung dengan penerima aktif atau data anak dan tidak dapat dihapus.")
	}

	dusunID := existing.DusunID
	if err := model.Delete(r, &existing); err != nil {
		return web.Fail(err)
	}

	models.RecordActivity(r, user, &dusunID, nil, "master_ibu.delete", fmt.Sprintf("Menghapus arsip Master Ibu #%d", existing.ID))

	return web.Back().With("success", "Arsip Master Ibu berhasil dihapus.")
}
