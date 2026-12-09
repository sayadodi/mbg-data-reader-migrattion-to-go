package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createKolomDinamisTable(ctx context.Context) error {
	return schema.Create(ctx, "kolom_dinamis", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("kategori_id").Nullable().References("kategori_penerima").CascadeOnDelete()
		table.String("nama_kolom").Length(100)
		table.String("tipe_data").Length(20).Default("text")
		table.Text("opsi").Nullable()
		table.Boolean("wajib").Default(false)
		table.Integer("urutan").Default(0)
		table.Timestamps()

		table.Index("kategori_id", "urutan").Name("kolom_kat_urutan_idx")
	})
}
