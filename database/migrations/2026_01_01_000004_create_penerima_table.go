package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createPenerimaTable(ctx context.Context) error {
	return schema.Create(ctx, "penerima", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("dusun_id").References("dusun").CascadeOnUpdate().RestrictOnDelete()
		table.ForeignID("kategori_id").References("kategori_penerima").CascadeOnUpdate().RestrictOnDelete()
		table.String("nik").Length(20).Unique()
		table.String("nama").Length(255)
		table.Date("tanggal_lahir")
		table.String("jenis_kelamin").Length(1)
		table.Date("hpht").Nullable()
		table.String("lila").Length(32).Nullable()
		table.String("nama_anak").Length(255).Nullable()
		table.String("nik_anak").Length(16).Nullable()
		table.Date("tanggal_lahir_anak").Nullable()
		table.String("lila_anak").Length(32).Nullable()
		table.String("nama_ibu").Length(255).Nullable()
		table.String("nik_ibu").Length(16).Nullable()
		table.Date("tanggal_lahir_ibu").Nullable()
		table.Timestamps()

		table.Index("kategori_id", "dusun_id").Name("penerima_kat_dusun_idx")
		table.Index("nik_ibu").Name("penerima_nik_ibu_idx")
		table.Index("nik_anak").Name("penerima_nik_anak_idx")
		table.Index("nama").Name("penerima_nama_idx")
		table.Index("kategori_id", "dusun_id", "id").Name("penerima_kat_dusun_id_idx")
		table.Index("kategori_id", "jenis_kelamin").Name("penerima_kat_jk_idx")
	})
}
