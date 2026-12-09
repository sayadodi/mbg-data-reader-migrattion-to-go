package models

import (
	"strings"
	"time"
)

type KolomDinamis struct {
	ID         int64      `json:"id"`
	KategoriID *int64     `json:"kategori_id"`
	NamaKolom  string     `json:"nama_kolom"`
	TipeData   string     `json:"tipe_data" db:",default"`
	Opsi       *string    `json:"opsi"`
	Wajib      bool       `json:"wajib" db:",default"`
	Urutan     int        `json:"urutan" db:",default"`
	CreatedAt  *time.Time `json:"created_at"`
	UpdatedAt  *time.Time `json:"updated_at"`

	Kategori *KategoriPenerima `json:"kategori,omitzero" model:"belongs_to,foreign_key=kategori_id"`
}

func (KolomDinamis) TableName() string {
	return "kolom_dinamis"
}

func (k *KolomDinamis) Options() []string {
	if k.Opsi == nil || strings.TrimSpace(*k.Opsi) == "" {
		return nil
	}
	raw := strings.Split(*k.Opsi, ",")
	out := make([]string, 0, len(raw))
	for _, item := range raw {
		trimmed := strings.TrimSpace(item)
		if trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

func (k *KolomDinamis) IsHPHT() bool {
	return strings.EqualFold(strings.TrimSpace(k.NamaKolom), "hpht")
}

type NilaiKolomDinamis struct {
	ID         int64      `json:"id"`
	PenerimaID int64      `json:"penerima_id"`
	KolomID    int64      `json:"kolom_id"`
	Nilai      *string    `json:"nilai"`
	CreatedAt  *time.Time `json:"created_at"`
	UpdatedAt  *time.Time `json:"updated_at"`

	Penerima *Penerima     `json:"penerima,omitzero" model:"belongs_to,foreign_key=penerima_id"`
	Kolom    *KolomDinamis `json:"kolom,omitzero" model:"belongs_to,foreign_key=kolom_id"`
}

func (NilaiKolomDinamis) TableName() string {
	return "nilai_kolom_dinamis"
}
