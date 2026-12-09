package penerimamove

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/mbg"
	"app/models"
)

type MoveForm struct {
	TargetKategori   string `json:"target_kategori"`
	NamaAnak         string `json:"nama_anak"`
	NIKAnak          string `json:"nik_anak"`
	TanggalLahirAnak string `json:"tanggal_lahir_anak"`
	JenisKelaminAnak string `json:"jenis_kelamin_anak"`
	LilaAnak         string `json:"lila_anak"`
}

func Update(r *web.Request) *web.Response {
	paths := mbg.PathsFrom(r)
	fromKode, ok := paths.ResolveKategori(r.PathValue("kategori"))
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	fromKat, err := models.FindKategoriByKode(r, fromKode)
	if err != nil {
		return web.Fail(err)
	}

	p, err := model.FromRoute[models.Penerima](r, "penerima")
	if err != nil {
		return web.Fail(err)
	}
	if p.KategoriID != fromKat.ID {
		return web.Abort(http.StatusNotFound)
	}

	user := models.CurrentUser(r)
	if scope := user.EffectiveDusunID(); scope != nil && p.DusunID != *scope {
		return web.Abort(http.StatusForbidden)
	}

	form, err := r.Bind[MoveForm]()
	if err != nil {
		return web.Fail(err)
	}

	toKode := strings.TrimSpace(form.TargetKategori)
	if !models.CanTransitionKategori(fromKode, toKode) {
		return web.Invalid("target_kategori", fmt.Sprintf("Perpindahan kategori dari %s ke %s tidak diperbolehkan (hanya 1-arah maju).", fromKode, toKode))
	}

	toKat, err := models.FindKategoriByKode(r, toKode)
	if err != nil {
		return web.Fail(err)
	}

	today := models.TodayWIB(r)

	var archiveMother *struct {
		dusunID int64
		nik     string
		nama    string
		dob     date.Date
	}

	switch {
	case fromKode == models.KategoriBumil && toKode == models.KategoriBusui:
		p.KategoriID = toKat.ID
		p.HPHT = nil
		if na := strings.ToUpper(strings.TrimSpace(form.NamaAnak)); na != "" {
			if len([]rune(na)) > 255 {
				return web.Invalid("nama_anak", "Nama anak maksimal 255 karakter.")
			}
			p.NamaAnak = &na
		}
		if rawNikAnak := strings.TrimSpace(form.NIKAnak); rawNikAnak != "" {
			clean := models.DigitsOnly(rawNikAnak)
			if !models.IsDigits16(clean) {
				return web.Invalid("nik_anak", "NIK anak wajib tepat 16 digit angka.")
			}
			if clean == p.NIK {
				return web.Invalid("nik_anak", "NIK anak tidak boleh sama dengan NIK ibu.")
			}
			p.NIKAnak = &clean
		}
		if rawDobAnak := strings.TrimSpace(form.TanggalLahirAnak); rawDobAnak != "" {
			parsed, err := date.Parse(rawDobAnak)
			if err != nil {
				return web.Invalid("tanggal_lahir_anak", "Format tanggal lahir anak harus YYYY-MM-DD.")
			}
			if parsed.After(today) {
				return web.Invalid("tanggal_lahir_anak", "Tanggal lahir anak tidak boleh melebihi hari ini.")
			}
			if !parsed.After(p.TanggalLahir) {
				return web.Invalid("tanggal_lahir_anak", "Tanggal lahir anak harus lebih muda dari ibu.")
			}
			p.TanggalLahirAnak = &parsed
		}
		if strings.TrimSpace(form.LilaAnak) != "" {
			norm, err := actions.NormalizeDecimalString(form.LilaAnak)
			if err != nil {
				return web.Invalid("lila_anak", "LILA anak "+err.Error()+".")
			}
			p.LilaAnak = &norm
		}

	case fromKode == models.KategoriBusui && (toKode == models.KategoriBatita || toKode == models.KategoriBalita):
		namaAnak := strings.ToUpper(strings.TrimSpace(form.NamaAnak))
		if namaAnak == "" && p.NamaAnak != nil {
			namaAnak = strings.ToUpper(strings.TrimSpace(*p.NamaAnak))
		}
		if namaAnak == "" {
			return web.Invalid("nama_anak", "Nama anak wajib diisi saat pindah dari Ibu Menyusui.")
		}
		if len([]rune(namaAnak)) > 255 {
			return web.Invalid("nama_anak", "Nama anak maksimal 255 karakter.")
		}

		nikAnak := models.DigitsOnly(form.NIKAnak)
		if nikAnak == "" && p.NIKAnak != nil {
			nikAnak = models.DigitsOnly(*p.NIKAnak)
		}
		if !models.IsDigits16(nikAnak) {
			return web.Invalid("nik_anak", "NIK anak wajib tepat 16 digit angka.")
		}
		if nikAnak == p.NIK {
			return web.Invalid("nik_anak", "NIK anak tidak boleh sama dengan NIK ibu.")
		}

		exists, err := model.Query[models.Penerima]().WhereEq("nik", nikAnak).WhereNe("id", p.ID).Exists(r)
		if err != nil {
			return web.Fail(err)
		}
		if exists {
			return web.Invalid("nik_anak", "NIK anak sudah terdaftar pada penerima lain.")
		}

		var dobAnak date.Date
		if raw := strings.TrimSpace(form.TanggalLahirAnak); raw != "" {
			parsed, err := date.Parse(raw)
			if err != nil {
				return web.Invalid("tanggal_lahir_anak", "Format tanggal lahir anak harus YYYY-MM-DD.")
			}
			dobAnak = parsed
		} else if p.TanggalLahirAnak != nil && !p.TanggalLahirAnak.IsZero() {
			dobAnak = *p.TanggalLahirAnak
		} else {
			return web.Invalid("tanggal_lahir_anak", "Tanggal lahir anak wajib diisi saat pindah kategori.")
		}
		if dobAnak.After(today) {
			return web.Invalid("tanggal_lahir_anak", "Tanggal lahir anak tidak boleh melebihi hari ini.")
		}
		if !dobAnak.After(p.TanggalLahir) {
			return web.Invalid("tanggal_lahir_anak", "Tanggal lahir anak harus lebih muda dari ibu.")
		}

		jkAnak := strings.ToUpper(strings.TrimSpace(form.JenisKelaminAnak))
		if jkAnak != "L" && jkAnak != "P" {
			jkAnak = models.GenderFromNIK(nikAnak)
			if jkAnak == "" {
				return web.Invalid("jenis_kelamin_anak", "Jenis kelamin anak wajib dipilih (L/P).")
			}
		}

		var lilaAnak *string
		if strings.TrimSpace(form.LilaAnak) != "" {
			norm, err := actions.NormalizeDecimalString(form.LilaAnak)
			if err != nil {
				return web.Invalid("lila_anak", "LILA anak "+err.Error()+".")
			}
			lilaAnak = &norm
		} else if p.LilaAnak != nil {
			lilaAnak = p.LilaAnak
		}

		// Save mother identity to Master Ibu FIRST inside transaction (PRD 5.4)
		oldNamaIbu := strings.ToUpper(strings.TrimSpace(p.Nama))
		oldNikIbu := p.NIK
		oldDobIbu := p.TanggalLahir
		archiveMother = &struct {
			dusunID int64
			nik     string
			nama    string
			dob     date.Date
		}{
			dusunID: p.DusunID,
			nik:     oldNikIbu,
			nama:    oldNamaIbu,
			dob:     oldDobIbu,
		}

		// Swap child -> primary recipient, mother -> nama_ibu / nik_ibu / tanggal_lahir_ibu
		p.KategoriID = toKat.ID
		p.NamaIbu = &oldNamaIbu
		p.NIKIbu = &oldNikIbu
		p.TanggalLahirIbu = &oldDobIbu

		p.Nama = namaAnak
		p.NIK = nikAnak
		p.TanggalLahir = dobAnak
		p.JenisKelamin = jkAnak
		p.Lila = lilaAnak

		p.HPHT = nil
		p.NamaAnak = nil
		p.NIKAnak = nil
		p.TanggalLahirAnak = nil
		p.LilaAnak = nil

	case fromKode == models.KategoriBatita && toKode == models.KategoriBalita:
		p.KategoriID = toKat.ID
	}

	err = db.Transaction(r, func(tx context.Context) error {
		if archiveMother != nil {
			dob := archiveMother.dob
			if err := actions.SyncMasterIbu(tx, archiveMother.dusunID, archiveMother.nik, archiveMother.nama, &dob, user.IsPetugasDusun()); err != nil {
				return err
			}
		}
		if err := model.Save(tx, &p); err != nil {
			return err
		}
		if err := actions.MigrateDynamicValuesOnMove(tx, p.ID, toKat.ID); err != nil {
			return err
		}
		if archiveMother == nil {
			if err := actions.SyncPenerimaMasterIbu(tx, &p, toKode, user.IsPetugasDusun()); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("nik_anak", "NIK tujuan sudah digunakan oleh penerima lain.")
		}
		return web.Fail(err)
	}
	actions.InvalidatePortalCache(r)

	dusunID := p.DusunID
	models.RecordActivity(r, user, &dusunID, nil, "penerima.move", fmt.Sprintf("Pindah kategori #%d: %s → %s", p.ID, fromKode, toKode))

	return web.Redirect(paths.PenerimaURL(toKode)).With("success", fmt.Sprintf("Data berhasil dipindahkan ke kategori %s.", toKat.Nama))
}
