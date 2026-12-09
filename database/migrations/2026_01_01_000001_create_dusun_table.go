package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createDusunTable(ctx context.Context) error {
	return schema.Create(ctx, "dusun", func(table *schema.Blueprint) {
		table.ID()
		table.String("nama").Length(100).Unique()
		table.Text("keterangan").Nullable()
		table.Timestamps()
	})
}
