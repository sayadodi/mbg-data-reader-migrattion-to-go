package models

import (
	"strconv"
	"time"

	"go.laravel.com/date"
)

type MasterIbu struct {
	ID           int64      `json:"id"`
	DusunID      int64      `json:"dusun_id"`
	NIK          string     `json:"nik"`
	Nama         string     `json:"nama"`
	TanggalLahir *date.Date `json:"tanggal_lahir"`
	CreatedAt    *time.Time `json:"created_at"`
	UpdatedAt    *time.Time `json:"updated_at"`

	Dusun *Dusun `json:"dusun,omitzero" model:"belongs_to,foreign_key=dusun_id"`
}

func (MasterIbu) TableName() string {
	return "master_ibu"
}

func (m *MasterIbu) HasInvalidNIK() bool {
	if !IsDigits16(m.NIK) {
		return true
	}
	if m.TanggalLahir != nil && !m.TanggalLahir.IsZero() {
		expected := ExpectedDobSegmentFrom(*m.TanggalLahir, "P")
		return m.NIK[6:12] != expected
	}
	dd, errD := strconv.Atoi(m.NIK[6:8])
	mm, errM := strconv.Atoi(m.NIK[8:10])
	if errD != nil || errM != nil {
		return true
	}
	return dd < 41 || dd > 71 || mm < 1 || mm > 12
}
