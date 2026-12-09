package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createNilaiKolomDinamisTable(ctx context.Context) error {
	return schema.Create(ctx, "nilai_kolom_dinamis", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("penerima_id").References("penerima").CascadeOnDelete()
		table.ForeignID("kolom_id").References("kolom_dinamis").CascadeOnDelete()
		table.Text("nilai").Nullable()
		table.Timestamps()

		table.Unique("penerima_id", "kolom_id").Name("nilai_kolom_penerima_kolom_unique")
	})
}
