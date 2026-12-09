package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addRoleAndDusunToUsersTable(ctx context.Context) error {
	return schema.Alter(ctx, "users", func(table *schema.Blueprint) {
		table.String("role").Length(30).Default("petugas_dusun")
		table.ForeignID("dusun_id").Nullable().References("dusun").NullOnDelete()
	})
}
