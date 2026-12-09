package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addPerformanceIndexes(ctx context.Context) error {
	if err := schema.Alter(ctx, "penerima", func(table *schema.Blueprint) {
		table.Index("dusun_id", "kategori_id").Name("penerima_dusun_kat_idx")
		table.Index("kategori_id", "nama", "id").Name("penerima_kat_nama_id_idx")
		table.Index("kategori_id", "dusun_id", "nama", "id").Name("penerima_kat_dusun_nama_id_idx")
		table.Index("dusun_id", "id").Name("penerima_dusun_id_idx")
	}); err != nil {
		return err
	}

	if err := schema.Alter(ctx, "master_ibu", func(table *schema.Blueprint) {
		table.Index("nama", "id").Name("master_ibu_nama_id_idx")
	}); err != nil {
		return err
	}

	if err := schema.Alter(ctx, "nilai_kolom_dinamis", func(table *schema.Blueprint) {
		table.Index("kolom_id").Name("nilai_kolom_kolom_id_idx")
	}); err != nil {
		return err
	}

	if err := schema.Alter(ctx, "activity_logs", func(table *schema.Blueprint) {
		table.Index("action", "dusun_id", "id").Name("activity_logs_action_dusun_id_idx")
		table.Index("dusun_id").Name("activity_logs_dusun_id_idx")
		table.Index("user_id").Name("activity_logs_user_id_idx")
	}); err != nil {
		return err
	}

	return schema.Alter(ctx, "users", func(table *schema.Blueprint) {
		table.Index("dusun_id").Name("users_dusun_id_idx")
		table.Index("role", "name").Name("users_role_name_idx")
	})
}
