package models

import "time"

type Dusun struct {
	ID         int64      `json:"id"`
	Nama       string     `json:"nama"`
	Keterangan *string    `json:"keterangan"`
	CreatedAt  *time.Time `json:"created_at"`
	UpdatedAt  *time.Time `json:"updated_at"`

	Penerimas  []Penerima  `json:"penerimas,omitzero" model:"has_many,foreign_key=dusun_id"`
	MasterIbus []MasterIbu `json:"master_ibus,omitzero" model:"has_many,foreign_key=dusun_id"`
}

func (Dusun) TableName() string {
	return "dusun"
}
