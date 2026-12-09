package models

import (
	"strings"
	"time"
	"unicode/utf8"

	"go.laravel.com/date"
)

type GuidelineWarning struct {
	Type  string `json:"type"`
	Label string `json:"label"`
}

type Penerima struct {
	ID               int64      `json:"id"`
	DusunID          int64      `json:"dusun_id"`
	KategoriID       int64      `json:"kategori_id"`
	NIK              string     `json:"nik"`
	Nama             string     `json:"nama"`
	TanggalLahir     date.Date  `json:"tanggal_lahir"`
	JenisKelamin     string     `json:"jenis_kelamin"`
	HPHT             *date.Date `json:"hpht"`
	Lila             *string    `json:"lila"`
	NamaAnak         *string    `json:"nama_anak"`
	NIKAnak          *string    `json:"nik_anak"`
	TanggalLahirAnak *date.Date `json:"tanggal_lahir_anak"`
	LilaAnak         *string    `json:"lila_anak"`
	NamaIbu          *string    `json:"nama_ibu"`
	NIKIbu           *string    `json:"nik_ibu"`
	TanggalLahirIbu  *date.Date `json:"tanggal_lahir_ibu"`
	CreatedAt        *time.Time `json:"created_at"`
	UpdatedAt        *time.Time `json:"updated_at"`

	Dusun      *Dusun              `json:"dusun,omitzero" model:"belongs_to,foreign_key=dusun_id"`
	Kategori   *KategoriPenerima   `json:"kategori,omitzero" model:"belongs_to,foreign_key=kategori_id"`
	NilaiKolom []NilaiKolomDinamis `json:"nilai_kolom,omitzero" model:"has_many,foreign_key=penerima_id"`
}

func (Penerima) TableName() string {
	return "penerima"
}

func (p *Penerima) UpdatedAtISO() string {
	return FormatTimestampISO(p.UpdatedAt)
}

func (p *Penerima) GuidelineWarnings(today date.Date, kode string) []GuidelineWarning {
	warnings := make([]GuidelineWarning, 0)

	expectedSeg := ExpectedDobSegmentFrom(p.TanggalLahir, p.JenisKelamin)
	if !IsDigits16(p.NIK) || expectedSeg == "" || p.NIK[6:12] != expectedSeg {
		warnings = append(warnings, GuidelineWarning{Type: "danger", Label: "NIK ≠ Tgl Lahir/JK"})
	}

	nikAnak := derefTrim(p.NIKAnak)
	nikIbu := derefTrim(p.NIKIbu)
	if p.NIK != "" && ((nikAnak != "" && p.NIK == nikAnak) || (nikIbu != "" && p.NIK == nikIbu)) {
		warnings = append(warnings, GuidelineWarning{Type: "danger", Label: "NIK sama dengan pendamping"})
	}

	if (kode == KategoriBumil || kode == KategoriBusui) && strings.ToUpper(p.JenisKelamin) != "P" {
		warnings = append(warnings, GuidelineWarning{Type: "danger", Label: "Gender wajib P"})
	}

	if !p.TanggalLahir.IsZero() && p.TanggalLahir.After(today.AddMonths(-6)) {
		warnings = append(warnings, GuidelineWarning{Type: "danger", Label: "Usia < 6 bln"})
	}

	switch kode {
	case KategoriBumil:
		if p.HPHT != nil && !p.HPHT.IsZero() {
			if p.HPHT.After(today) || p.HPHT.Before(today.AddMonths(-11)) {
				warnings = append(warnings, GuidelineWarning{Type: "danger", Label: "HPHT > 11 bln • Pindah ke Busui"})
			}
		}

	case KategoriBusui:
		if derefTrim(p.NamaAnak) == "" || nikAnak == "" || p.TanggalLahirAnak == nil || p.TanggalLahirAnak.IsZero() {
			warnings = append(warnings, GuidelineWarning{Type: "warning", Label: "Data Anak kosong"})
		}
		if p.TanggalLahirAnak != nil && !p.TanggalLahirAnak.IsZero() {
			if p.TanggalLahirAnak.Before(today.AddMonths(-24)) {
				warnings = append(warnings, GuidelineWarning{Type: "danger", Label: "Anak > 2 thn • Pindah ke Batita"})
			}
			if !p.TanggalLahir.IsZero() && !p.TanggalLahirAnak.After(p.TanggalLahir) {
				warnings = append(warnings, GuidelineWarning{Type: "danger", Label: "Tgl lahir anak ≤ ibu"})
			}
		}

	case KategoriBatita, KategoriBalita:
		if derefTrim(p.NamaIbu) == "" || nikIbu == "" {
			warnings = append(warnings, GuidelineWarning{Type: "warning", Label: "Data Ibu kosong"})
		}
		if IsDigits16(nikIbu) && p.TanggalLahirIbu != nil && !p.TanggalLahirIbu.IsZero() {
			expIbu := ExpectedDobSegmentFrom(*p.TanggalLahirIbu, "P")
			if nikIbu[6:12] != expIbu {
				warnings = append(warnings, GuidelineWarning{Type: "danger", Label: "NIK Ibu ≠ Tgl Lahir Ibu"})
			}
		}
		if !p.TanggalLahir.IsZero() {
			cutoff60 := today.AddMonths(-60)
			if !p.TanggalLahir.After(cutoff60) {
				warnings = append(warnings, GuidelineWarning{Type: "danger", Label: "Usia ≥ 60 bln (> 59 bln)"})
			} else if kode == KategoriBatita && !p.TanggalLahir.After(today.AddMonths(-36)) {
				warnings = append(warnings, GuidelineWarning{Type: "warning", Label: "Usia ≥ 3 thn • Pindah ke Balita"})
			}
		}
	}

	return warnings
}

func SeverityFromWarnings(warnings []GuidelineWarning) string {
	hasWarning := false
	for _, w := range warnings {
		if w.Type == "danger" {
			return "danger"
		}
		if w.Type == "warning" {
			hasWarning = true
		}
	}
	if hasWarning {
		return "warning"
	}
	return "success"
}

func (p *Penerima) ValidationSeverity(today date.Date, kode string) string {
	return SeverityFromWarnings(p.GuidelineWarnings(today, kode))
}

func DerefTrim(s *string) string {
	if s == nil {
		return ""
	}
	return strings.TrimSpace(*s)
}

func derefTrim(s *string) string {
	return DerefTrim(s)
}

func FormatDatePtrISO(d *date.Date) string {
	if d == nil || d.IsZero() {
		return ""
	}
	return d.String()
}

func TruncateRunes(s string, maxRunes int) string {
	if maxRunes <= 0 || utf8.RuneCountInString(s) <= maxRunes {
		return s
	}
	i := 0
	for byteIdx := range s {
		if i == maxRunes {
			return s[:byteIdx]
		}
		i++
	}
	return s
}

func EscapeLike(raw string) string {
	s := strings.TrimSpace(raw)
	s = strings.NewReplacer("\\", "", "%", "", "_", "").Replace(s)
	return TruncateRunes(s, 100)
}
