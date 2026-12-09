package migrations

import "go.laravel.com/db"

var All = []db.Migration{
	{Name: "0001_01_01_000000_create_users_table", Run: createUsersTable},
	{Name: "0001_01_01_000001_create_cache_table", Run: createCacheTable},
	{Name: "0001_01_01_000002_create_jobs_table", Run: createJobsTable},
	{Name: "2026_01_01_000001_create_dusun_table", Run: createDusunTable},
	{Name: "2026_01_01_000002_create_kategori_penerima_table", Run: createKategoriPenerimaTable},
	{Name: "2026_01_01_000003_add_role_and_dusun_to_users_table", Run: addRoleAndDusunToUsersTable},
	{Name: "2026_01_01_000004_create_penerima_table", Run: createPenerimaTable},
	{Name: "2026_01_01_000005_create_master_ibu_table", Run: createMasterIbuTable},
	{Name: "2026_01_01_000006_create_kolom_dinamis_table", Run: createKolomDinamisTable},
	{Name: "2026_01_01_000007_create_nilai_kolom_dinamis_table", Run: createNilaiKolomDinamisTable},
	{Name: "2026_01_01_000008_create_activity_logs_table", Run: createActivityLogsTable},
	{Name: "2026_01_01_000009_add_performance_indexes", Run: addPerformanceIndexes},
}
