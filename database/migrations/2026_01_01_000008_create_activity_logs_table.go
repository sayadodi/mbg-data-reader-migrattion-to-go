package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createActivityLogsTable(ctx context.Context) error {
	return schema.Create(ctx, "activity_logs", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("user_id").Nullable().References("users").NullOnDelete()
		table.String("user_name").Length(120)
		table.String("user_role").Length(30)
		table.ForeignID("dusun_id").Nullable().References("dusun").NullOnDelete()
		table.String("dusun_nama").Length(100).Nullable()
		table.String("action").Length(50).Index()
		table.String("summary").Length(255)
		table.Timestamp("created_at").UseCurrent().Index()
	})
}
