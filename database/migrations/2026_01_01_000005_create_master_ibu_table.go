package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createMasterIbuTable(ctx context.Context) error {
	return schema.Create(ctx, "master_ibu", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("dusun_id").References("dusun").CascadeOnDelete()
		table.String("nik").Length(16).Unique()
		table.String("nama").Length(255)
		table.Date("tanggal_lahir").Nullable()
		table.Timestamps()

		table.Index("dusun_id", "nama").Name("master_ibu_dusun_nama_idx")
	})
}
