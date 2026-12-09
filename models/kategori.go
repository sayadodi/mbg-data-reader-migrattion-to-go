package models

import (
	"context"
	"time"

	"go.laravel.com/model"
)

const (
	KategoriBumil  = "bumil"
	KategoriBusui  = "busui"
	KategoriBatita = "batita"
	KategoriBalita = "balita"
)

type KategoriPenerima struct {
	ID         int64      `json:"id"`
	Nama       string     `json:"nama"`
	Kode       string     `json:"kode"`
	Keterangan *string    `json:"keterangan"`
	CreatedAt  *time.Time `json:"created_at"`
	UpdatedAt  *time.Time `json:"updated_at"`
}

func (KategoriPenerima) TableName() string {
	return "kategori_penerima"
}

func ValidKategoriKode(kode string) bool {
	switch kode {
	case KategoriBumil, KategoriBusui, KategoriBatita, KategoriBalita:
		return true
	default:
		return false
	}
}

func AllowedNextKodes(fromKode string) []string {
	switch fromKode {
	case KategoriBumil:
		return []string{KategoriBusui}
	case KategoriBusui:
		return []string{KategoriBatita, KategoriBalita}
	case KategoriBatita:
		return []string{KategoriBalita}
	default:
		return nil
	}
}

func CanTransitionKategori(fromKode, toKode string) bool {
	for _, allowed := range AllowedNextKodes(fromKode) {
		if allowed == toKode {
			return true
		}
	}
	return false
}

func Template04SubKategori(kode string) string {
	switch kode {
	case KategoriBumil:
		return "POS - Ibu Hamil"
	case KategoriBusui:
		return "POS - Ibu Menyusui"
	default:
		return "POS - Balita"
	}
}

func Template04SubcategoryCode(kode string) string {
	switch kode {
	case KategoriBumil:
		return "pos15-ibu-hamil"
	case KategoriBusui:
		return "pos15-ibu-menyusui"
	default:
		return "pos15-balita"
	}
}

func FindKategoriByKode(ctx context.Context, kode string) (KategoriPenerima, error) {
	return model.Query[KategoriPenerima]().WhereEq("kode", kode).First(ctx)
}
