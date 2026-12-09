package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createKategoriPenerimaTable(ctx context.Context) error {
	return schema.Create(ctx, "kategori_penerima", func(table *schema.Blueprint) {
		table.ID()
		table.String("nama").Length(50)
		table.String("kode").Length(20).Unique()
		table.Text("keterangan").Nullable()
		table.Timestamps()
	})
}
