package seeders

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/model"

	"app/models"
)

var All = []laravel.Seeder{
	{Name: "kategori", Run: seedKategori},
	{Name: "database", Run: seedKategori},
}

func seedKategori(ctx context.Context) error {
	items := []struct {
		kode       string
		nama       string
		keterangan string
	}{
		{models.KategoriBumil, "Ibu Hamil", "Wanita hamil penerima MBG"},
		{models.KategoriBusui, "Ibu Menyusui", "Wanita menyusui penerima MBG"},
		{models.KategoriBatita, "Batita", "Anak usia di bawah 3 tahun"},
		{models.KategoriBalita, "Balita", "Anak usia di bawah 5 tahun"},
	}

	for _, item := range items {
		exists, err := model.Query[models.KategoriPenerima]().WhereEq("kode", item.kode).Exists(ctx)
		if err != nil {
			return err
		}
		if exists {
			continue
		}
		ket := item.keterangan
		k := models.KategoriPenerima{
			Nama:       item.nama,
			Kode:       item.kode,
			Keterangan: &ket,
		}
		if err := model.Create(ctx, &k); err != nil {
			return err
		}
	}

	return nil
}
