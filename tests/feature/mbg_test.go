package feature_test

import (
	"archive/zip"
	"bytes"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
	"go.laravel.com/config"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"app/database/factories"
	"app/mbg"
	"app/models"
	"app/services"
	"app/tests"
)

func testPaths(c *laraveltest.Client) mbg.RoutePaths {
	return mbg.Paths(config.From(c.Context()))
}

func strPtr(s string) *string { return &s }

func Test1_PortalPublikDanPrivasi(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()

	dusun := client.Create(factories.Dusun)
	bumilKat, _ := models.FindKategoriByKode(ctx, models.KategoriBumil)
	busuiKat, _ := models.FindKategoriByKode(ctx, models.KategoriBusui)

	// Stage 1: Valid Bumil (12 Mei 1995 -> P -> 520595)
	dobIbu, _ := date.Parse("1995-05-12")
	bumil := models.Penerima{
		DusunID:      dusun.ID,
		KategoriID:   bumilKat.ID,
		NIK:          "3513125205950001",
		Nama:         "SITI RAHAYU",
		TanggalLahir: dobIbu,
		JenisKelamin: "P",
	}
	if err := model.Create(ctx, &bumil); err != nil {
		t.Fatal(err)
	}

	// Stage 2: Busui with Anak Pendamping
	dobAnak, _ := date.Parse("2026-01-10")
	busui := models.Penerima{
		DusunID:          dusun.ID,
		KategoriID:       busuiKat.ID,
		NIK:              "3513125205950002",
		Nama:             "DEWI LESTARI",
		TanggalLahir:     dobIbu,
		JenisKelamin:     "P",
		NamaAnak:         strPtr("BAYI RAHMAT"),
		NIKAnak:          strPtr("3513121001260009"),
		TanggalLahirAnak: &dobAnak,
	}
	if err := model.Create(ctx, &busui); err != nil {
		t.Fatal(err)
	}

	// Stage 3: Master Ibu only
	mi := models.MasterIbu{
		DusunID: dusun.ID,
		NIK:     "3513125205950088",
		Nama:    "AMINAH ARSIP",
	}
	if err := model.Create(ctx, &mi); err != nil {
		t.Fatal(err)
	}

	client.Get("/").AssertOK().AssertInertia("Portal/Index").
		AssertHeader("X-Frame-Options", "DENY").
		AssertHeader("X-Content-Type-Options", "nosniff")
	client.Get("/cakupan").AssertOK().AssertInertia("Portal/Cakupan")
	client.Get("/panduan").AssertOK().AssertInertia("Portal/Panduan")

	// Honeypot rejected 422
	client.PostJSON("/api/verifikasi-nik", map[string]any{
		"nik":     "3513125205950001",
		"website": "http://spam.example",
	}).AssertUnprocessable()

	// Stage 1 Active masked, zero PII leak
	res1 := client.PostJSON("/api/verifikasi-nik", map[string]any{"nik": "3513125205950001"}).AssertOK()
	res1.AssertSee(`"status":"AKTIF"`).
		AssertSee(`"masked_name":"S*** R*****"`).
		AssertSee(`"masked_nik":"3513••••••••0001"`).
		AssertDontSee("SITI RAHAYU").
		AssertDontSee("3513125205950001").
		AssertDontSee("1995-05-12")

	// Stage 2 Child NIK returns Anak Pendamping without leaking mother's name
	res2 := client.PostJSON("/api/cek-nik", map[string]any{"nik": "3513121001260009"}).AssertOK()
	res2.AssertSee(`"status":"AKTIF"`).
		AssertSee("Anak Pendamping").
		AssertSee(`"masked_name":"B*** R*****"`).
		AssertDontSee("DEWI LESTARI").
		AssertDontSee("3513125205950002")

	// Stage 3 Master Ibu returns VERIFIKASI
	res3 := client.PostJSON("/api/verifikasi-nik", map[string]any{"nik": "3513125205950088"}).AssertOK()
	res3.AssertSee(`"status":"VERIFIKASI"`).
		AssertSee("Arsip Master Ibu").
		AssertDontSee("AMINAH ARSIP")

	// Stage 4 Not found
	client.PostJSON("/api/verifikasi-nik", map[string]any{"nik": "3513129999999999"}).AssertOK().
		AssertSee(`"status":"BELUM_TERDAFTAR"`).
		AssertSee(`"found":false`)
}

func Test2_AturanInputKetatDanValidasi(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()

	dusun := client.Create(factories.Dusun)
	admin := client.Create(factories.User.State(factories.SuperAdmin))
	bumilKat, _ := models.FindKategoriByKode(ctx, models.KategoriBumil)

	// Create mandatory select dynamic column for bumil
	opsi := "Ya, Tidak"
	kid := bumilKat.ID
	dynKolom := models.KolomDinamis{
		KategoriID: &kid,
		NamaKolom:  "Konsumsi TTD",
		TipeData:   "select",
		Opsi:       &opsi,
		Wajib:      true,
		Urutan:     1,
	}
	if err := model.Create(ctx, &dynKolom); err != nil {
		t.Fatal(err)
	}

	paths := testPaths(client)
	authed := client.ActingAs(&admin)

	// Reject gender L on bumil (422 JSON)
	authed.PostJSON(paths.PenerimaURL(models.KategoriBumil), map[string]any{
		"dusun_id":      dusun.ID,
		"nik":           "3513121205950001",
		"nama":          "BUDI SALAH",
		"tanggal_lahir": "1995-05-12",
		"jenis_kelamin": "L",
	}).AssertUnprocessable()

	// Reject future tanggal_lahir & negative lila
	authed.PostJSON(paths.PenerimaURL(models.KategoriBumil), map[string]any{
		"dusun_id":      dusun.ID,
		"nik":           "3513125205950003",
		"nama":          "IBU MASA DEPAN",
		"tanggal_lahir": "2099-01-01",
		"jenis_kelamin": "P",
		"lila":          "-5",
	}).AssertUnprocessable()

	// Reject nik_anak == nik and tanggal_lahir_anak <= tanggal_lahir on busui
	authed.PostJSON(paths.PenerimaURL(models.KategoriBusui), map[string]any{
		"dusun_id":           dusun.ID,
		"nik":                "3513125205950004",
		"nama":               "IBU BUSUI",
		"tanggal_lahir":      "1995-05-12",
		"jenis_kelamin":      "P",
		"nik_anak":           "3513125205950004",
		"tanggal_lahir_anak": "1990-01-01",
	}).AssertUnprocessable()

	// Reject missing mandatory dynamic column and invalid select option
	authed.PostJSON(paths.PenerimaURL(models.KategoriBumil), map[string]any{
		"dusun_id":      dusun.ID,
		"nik":           "3513125205950005",
		"nama":          "IBU TANPA KOLOM",
		"tanggal_lahir": "1995-05-12",
		"jenis_kelamin": "P",
		"kolom":         map[string]string{},
	}).AssertUnprocessable()

	// Valid creation passes when mandatory dynamic column is valid
	authed.PostJSON(paths.PenerimaURL(models.KategoriBumil), map[string]any{
		"dusun_id":      dusun.ID,
		"nik":           "3513125205950005",
		"nama":          "IBU LENGKAP",
		"tanggal_lahir": "1995-05-12",
		"jenis_kelamin": "P",
		"lila":          "24,5",
		"kolom":         map[string]string{strconvInt64(dynKolom.ID): "Ya"},
	}).AssertRedirect("/")

	client.AssertDatabaseHas("penerima", db.Values{"nik": "3513125205950005", "lila": "24.5"})
}

func Test3_SiklusHidupDanMasterIbu(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()

	paths := testPaths(client)
	dusun := client.Create(factories.Dusun)
	admin := client.Create(factories.User.State(factories.SuperAdmin))
	authed := client.ActingAs(&admin)

	// 1. Create Bumil -> auto-syncs master_ibu
	authed.PostJSON(paths.PenerimaURL(models.KategoriBumil), map[string]any{
		"dusun_id":      dusun.ID,
		"nik":           "3513125205950011",
		"nama":          "Siti Mulyani",
		"tanggal_lahir": "1995-05-12",
		"jenis_kelamin": "P",
		"hpht":          "2026-06-01",
	}).AssertRedirect("/")

	client.AssertDatabaseHas("master_ibu", db.Values{"nik": "3513125205950011", "nama": "SITI MULYANI"})

	// Check POST master-ibu search with context=main shows [Aktif: Ibu Hamil]
	authed.PostJSON(paths.MasterIbuSearch, map[string]any{
		"q":       "Mulyani",
		"context": "main",
	}).AssertOK().AssertSee("[Aktif: Ibu Hamil]")

	p, err := model.Query[models.Penerima]().WhereEq("nik", "3513125205950011").First(ctx)
	if err != nil {
		t.Fatal(err)
	}

	// 2. Move bumil -> busui succeeds & Master Ibu exposes active_detail relation via session filter
	authed.PatchJSON(paths.PenerimaURL(models.KategoriBumil)+"/"+strconvInt64(p.ID)+"/m", map[string]any{
		"target_kategori": "busui",
	}).AssertRedirect(paths.PenerimaURL(models.KategoriBusui))

	authed.PostJSON(paths.MasterIbuFilter, map[string]any{
		"search": "3513125205950011",
	}).AssertRedirect(paths.MasterIbu)
	authed.Get(paths.MasterIbu).AssertOK().
		AssertInertia("MasterIbu/Index").
		AssertSee("active_detail").
		AssertSee("Ibu Menyusui")

	// 3. Backward move busui -> bumil rejected 422
	authed.PatchJSON(paths.PenerimaURL(models.KategoriBusui)+"/"+strconvInt64(p.ID)+"/m", map[string]any{
		"target_kategori": "bumil",
	}).AssertUnprocessable()

	// 4. Move busui -> balita swaps child to primary & mother to nama_ibu/nik_ibu
	authed.PatchJSON(paths.PenerimaURL(models.KategoriBusui)+"/"+strconvInt64(p.ID)+"/m", map[string]any{
		"target_kategori":    "balita",
		"nama_anak":          "Ahmad Balita",
		"nik_anak":           "3513121506230077",
		"tanggal_lahir_anak": "2023-06-15",
		"jenis_kelamin_anak": "L",
	}).AssertRedirect(paths.PenerimaURL(models.KategoriBalita))

	swapped, err := model.Find[models.Penerima](ctx, p.ID)
	if err != nil {
		t.Fatal(err)
	}
	if swapped.NIK != "3513121506230077" || swapped.Nama != "AHMAD BALITA" || swapped.NIKIbu == nil || *swapped.NIKIbu != "3513125205950011" {
		t.Fatalf("unexpected swapped penerima: %+v", swapped)
	}

	// 5. Cascade update Master Ibu updates child's nama_ibu
	mi, err := model.Query[models.MasterIbu]().WhereEq("nik", "3513125205950011").First(ctx)
	if err != nil {
		t.Fatal(err)
	}
	authed.WithHeader("Referer", paths.MasterIbu).PutJSON(paths.MasterIbu+"/"+strconvInt64(mi.ID), map[string]any{
		"dusun_id":      dusun.ID,
		"nik":           "3513125205950011",
		"nama":          "Siti Mulyani Baru",
		"tanggal_lahir": "1995-05-12",
	}).AssertRedirect(paths.MasterIbu)

	client.AssertDatabaseHas("penerima", db.Values{"id": p.ID, "nama_ibu": "SITI MULYANI BARU"})

	// 6. Master Ibu relation payload exposes linked child in Balita & status=anak session filter works
	authed.PostJSON(paths.MasterIbuFilter, map[string]any{
		"search": "3513125205950011",
		"status": "anak",
	}).AssertRedirect(paths.MasterIbu)
	authed.Get(paths.MasterIbu).AssertOK().
		AssertInertia("MasterIbu/Index").
		AssertSee("AHMAD BALITA").
		AssertSee("balita").
		AssertSee("status_counts")
}

func Test4_RBACDanIsolasiDusun(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()

	dusunA := client.Create(factories.Dusun)
	dusunB := client.Create(factories.Dusun)
	petugasA := client.Create(factories.User.State(factories.PetugasDusun(dusunA.ID)))
	bumilKat, _ := models.FindKategoriByKode(ctx, models.KategoriBumil)

	dob, _ := date.Parse("1994-03-10")
	pB := models.Penerima{
		DusunID:      dusunB.ID,
		KategoriID:   bumilKat.ID,
		NIK:          "3513125003940099",
		Nama:         "WARGA DUSUN B",
		TanggalLahir: dob,
		JenisKelamin: "P",
	}
	if err := model.Create(ctx, &pB); err != nil {
		t.Fatal(err)
	}

	paths := testPaths(client)
	pa := client.ActingAs(&petugasA)

	// 403 on Super Admin routes
	pa.Get(paths.Dusun).AssertForbidden()
	pa.Get(paths.Kolom).AssertForbidden()
	pa.Get(paths.Pengaturan).AssertForbidden()

	// Cannot delete dusun B record via single delete or bulk delete
	bumilURL := paths.PenerimaURL(models.KategoriBumil)
	pa.Delete(bumilURL + "/" + strconvInt64(pB.ID)).AssertForbidden()
	pa.WithHeader("Referer", bumilURL).DeleteJSON(bumilURL, map[string]any{
		"mode":         "all",
		"dusun_id":     dusunB.ID,
		"confirm_text": "HAPUS",
	}).AssertRedirect(bumilURL)

	// Dusun B record must still exist!
	client.AssertDatabaseHas("penerima", db.Values{"id": pB.ID})

	// Cross-dusun import skip test for petugas_dusun
	tplBytes, err := services.ExportTemplate04XLSX([]services.Template04Row{
		{Penerima: pB, KategoriKode: models.KategoriBumil},
	})
	if err != nil {
		t.Fatal(err)
	}
	summary, err := services.ImportExcelBytes(ctx, tplBytes, models.KategoriBumil, dusunA.ID, true, false, false)
	if err != nil {
		t.Fatal(err)
	}
	if summary.SkippedOtherDusun != 1 {
		t.Fatalf("expected SkippedOtherDusun=1, got %+v", summary)
	}
}

func Test5_Template04LaporanImportDanPDF(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()

	dusun := client.Create(factories.Dusun)
	admin := client.Create(factories.User.State(factories.SuperAdmin))
	bumilKat, _ := models.FindKategoriByKode(ctx, models.KategoriBumil)

	dob, _ := date.Parse("1995-05-12")
	hpht, _ := date.Parse("2026-07-01")
	p := models.Penerima{
		DusunID:      dusun.ID,
		KategoriID:   bumilKat.ID,
		NIK:          "3513125205950055",
		Nama:         "FATIMAH EXPORT",
		TanggalLahir: dob,
		JenisKelamin: "P",
		HPHT:         &hpht,
	}
	if err := model.Create(ctx, &p); err != nil {
		t.Fatal(err)
	}

	paths := testPaths(client)
	authed := client.ActingAs(&admin)

	// 1. Export template-04 ZIP check (via POST body, zero query string)
	expRes := authed.PostJSON(paths.ExportExcel, map[string]any{
		"dusun_id": dusun.ID,
		"format":   "template04",
	}).AssertOK()
	xlsxBytes := []byte(expRes.Body)

	zr, err := zip.NewReader(bytes.NewReader(xlsxBytes), int64(len(xlsxBytes)))
	if err != nil {
		t.Fatalf("export/excel did not produce valid ZIP: %v", err)
	}
	foundSheet1, foundSheet2 := false, false
	for _, f := range zr.File {
		if f.Name == "xl/worksheets/sheet1.xml" {
			foundSheet1 = true
			rc, _ := f.Open()
			raw, _ := io.ReadAll(rc)
			rc.Close()
			xmlStr := string(raw)
			if !strings.Contains(xmlStr, "POS - Ibu Hamil") || !strings.Contains(xmlStr, "FATIMAH EXPORT") || !strings.Contains(xmlStr, `ref="I3:I10000"`) {
				t.Fatalf("sheet1.xml missing expected template-04 content")
			}
		}
		if f.Name == "xl/worksheets/sheet2.xml" {
			foundSheet2 = true
		}
	}
	if !foundSheet1 || !foundSheet2 {
		t.Fatalf("template-04 ZIP missing sheet1 or sheet2")
	}

	// 2. Round-trip import template-04 (Gotcha #9 verification!)
	if err := model.Delete(ctx, &p); err != nil {
		t.Fatal(err)
	}
	summary, err := services.ImportExcelBytes(ctx, xlsxBytes, models.KategoriBumil, dusun.ID, false, false, true)
	if err != nil {
		t.Fatalf("round-trip import template-04 failed: %v", err)
	}
	if summary.Format != "template-04" || summary.Created != 1 {
		t.Fatalf("expected round-trip template-04 Created=1, got %+v", summary)
	}
	client.AssertDatabaseHas("penerima", db.Values{"nik": "3513125205950055", "nama": "FATIMAH EXPORT"})

	// 3. Export Excel Laporan Multi-Sheet & Category Import Template
	lapRes := authed.PostJSON(paths.ExportExcel, map[string]any{
		"dusun_id": dusun.ID,
		"format":   "laporan",
	}).AssertOK()
	if _, err := excelize.OpenReader(bytes.NewReader([]byte(lapRes.Body))); err != nil {
		t.Fatalf("laporan xlsx invalid: %v", err)
	}

	tplRes := authed.Get(paths.PenerimaTemplateURL(models.KategoriBumil)).AssertOK()
	if _, err := excelize.OpenReader(bytes.NewReader([]byte(tplRes.Body))); err != nil {
		t.Fatalf("template xlsx invalid: %v", err)
	}

	// 4. Export PDF A4 Landscape (via POST body)
	authed.PostJSON(paths.ExportPDF, map[string]any{
		"dusun_id": dusun.ID,
	}).AssertOK().
		AssertSee("Posyandu Desa Alastengah").
		AssertSee("FATIMAH EXPORT")

	// 5. Dedicated import page, blank template-04 download, and real multipart POST import
	authed.Get(paths.Import).AssertOK().AssertSee("Import/Index")

	blankTpl := authed.Get(paths.ImportTemplate04).AssertOK()
	if _, err := zip.NewReader(bytes.NewReader([]byte(blankTpl.Body)), int64(len(blankTpl.Body))); err != nil {
		t.Fatalf("import template-04 did not produce valid ZIP/XLSX: %v", err)
	}

	if _, err := db.Exec(ctx, "delete from penerima where nik = ?", "3513125205950055"); err != nil {
		t.Fatal(err)
	}
	authed.Upload(paths.Import, url.Values{
		"dusun_id": {strconvInt64(dusun.ID)},
	}, webtest.File{
		Field:   "file",
		Name:    "posyandu-template04.xlsx",
		Content: xlsxBytes,
	}).AssertRedirect(paths.Import)
	client.AssertDatabaseHas("penerima", db.Values{"nik": "3513125205950055", "nama": "FATIMAH EXPORT"})
}

func Test6_DeveloperIsolationMaintenance503TelegramDanBackup(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{
		"TELEGRAM_BACKUP_WEBHOOK_SECRET": "rahasia-webhook-123",
		"TELEGRAM_BACKUP_CHAT_ID":        "99887766",
		"BACKUP_ZIP_PASSWORD":            "kunci-aes-256",
	}))
	ctx := client.Context()

	paths := testPaths(client)
	admin := client.Create(factories.User.State(factories.SuperAdmin))
	dev := client.Create(factories.User.State(factories.Developer))

	// Non-developer gets 404 stealth on DevMonitor and cannot see/edit/delete developer in Pengaturan
	admClient := client.ActingAs(&admin)
	admClient.Get(paths.DevMonitor).AssertNotFound()
	admClient.Get(paths.Pengaturan).AssertOK().AssertDontSee(dev.Email)
	admClient.PutJSON(paths.PengaturanUsers+"/"+strconvInt64(dev.ID), map[string]any{
		"name":  "Hack",
		"email": dev.Email,
		"role":  "super_admin",
	}).AssertNotFound()
	admClient.Delete(paths.PengaturanUsers + "/" + strconvInt64(dev.ID)).AssertNotFound()

	// Developer default Monitor-Only redirects from dashboard -> devMonitor & has nil sidebarCounts
	devClient := client.ActingAs(&dev)
	devClient.Get(paths.Dashboard).AssertRedirect(paths.DevMonitor)
	devClient.Get(paths.DevMonitor).AssertOK().AssertInertia("Dev/Monitor")

	// Toggle Full Access ON -> can access dashboard; toggle OFF -> blocked again
	devClient.Post(paths.DevToggleAccess, nil).AssertRedirect(paths.Dashboard)
	devClient.Get(paths.Dashboard).AssertOK().AssertInertia("Dashboard/Index")
	devClient.Post(paths.DevToggleAccess, nil).AssertRedirect(paths.DevMonitor)
	devClient.Get(paths.Dashboard).AssertRedirect(paths.DevMonitor)

	// Activate HTTP 503 Maintenance
	devClient.WithHeader("Referer", paths.DevMonitor).PostJSON(paths.DevMaintenance, map[string]any{
		"enabled": true,
		"message": "Pemeliharaan uji coba",
		"eta":     "5 menit",
	}).AssertRedirect(paths.DevMonitor)

	// Guest, API, and Super Admin get 503; login and Developer stay accessible
	client.Get("/").AssertStatus(http.StatusServiceUnavailable)
	client.PostJSON("/api/verifikasi-nik", map[string]any{"nik": "3513125205950001"}).AssertStatus(http.StatusServiceUnavailable)
	admClient.Get(paths.Dashboard).AssertStatus(http.StatusServiceUnavailable)
	client.Get(paths.Login).AssertOK()
	devClient.Get(paths.DevMonitor).AssertOK()

	// Telegram webhook rejects invalid secret with 403
	client.WithHeader("X-Telegram-Bot-Api-Secret-Token", "salah").
		PostJSON("/api/telegram/backup-webhook", map[string]any{}).
		AssertForbidden()

	// Telegram webhook /maintenance off with valid secret reopens service!
	client.WithHeader("X-Telegram-Bot-Api-Secret-Token", "rahasia-webhook-123").
		PostJSON("/api/telegram/backup-webhook", map[string]any{
			"update_id": 1,
			"message": map[string]any{
				"message_id": 10,
				"text":       "/maintenance off",
				"chat":       map[string]any{"id": 99887766},
			},
		}).AssertOK().AssertSee("DINONAKTIFKAN")

	// Service is now 200 OK again!
	client.Get("/").AssertOK()

	// Verify AES-256 Backup ZIP creation
	info, err := services.From(ctx).Backup.RunBackup(ctx)
	if err != nil {
		t.Fatalf("backup failed: %v", err)
	}
	if !info.Encrypted || info.SizeBytes == 0 {
		t.Fatalf("expected encrypted non-empty backup zip, got %+v", info)
	}
	if _, err := os.Stat(info.Path); err != nil {
		t.Fatalf("backup zip missing on disk: %v", err)
	}
}

func Test7_KompatibilitasDataLegacyTimestampNull(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()

	admin := client.Create(factories.User.State(factories.SuperAdmin))
	bumilKat, _ := models.FindKategoriByKode(ctx, models.KategoriBumil)

	// Insert raw rows with created_at = NULL, updated_at = NULL (Gotcha #7)
	resD, err := db.Exec(ctx, "insert into dusun (nama, keterangan, created_at, updated_at) values (?, ?, NULL, NULL)", "Dusun Legacy Null", "Legacy PHP")
	if err != nil {
		t.Fatal(err)
	}
	dusunID, _ := resD.LastInsertId()

	if _, err := db.Exec(ctx, "insert into penerima (dusun_id, kategori_id, nik, nama, tanggal_lahir, jenis_kelamin, created_at, updated_at) values (?, ?, ?, ?, ?, ?, NULL, NULL)",
		dusunID, bumilKat.ID, "3513125205950066", "IBU LEGACY NULL", "1995-05-12", "P"); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(ctx, "insert into master_ibu (dusun_id, nik, nama, tanggal_lahir, created_at, updated_at) values (?, ?, ?, ?, NULL, NULL)",
		dusunID, "3513125205950066", "IBU LEGACY NULL", "1995-05-12"); err != nil {
		t.Fatal(err)
	}

	// Must render cleanly without nil pointer panic
	paths := testPaths(client)
	client.Get("/cakupan").AssertOK().AssertSee("Dusun Legacy Null")
	authed := client.ActingAs(&admin)
	authed.Get(paths.Dashboard).AssertOK()
	authed.Get(paths.PenerimaURL(models.KategoriBumil)).AssertOK().AssertSee("IBU LEGACY NULL")
	authed.Get(paths.MasterIbu).AssertOK().AssertSee("IBU LEGACY NULL")
}

func Test8_KeamananLintasDusunImporDanProteksiData(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()

	dusunA := client.Create(factories.Dusun)
	dusunB := client.Create(factories.Dusun)
	batitaKat, _ := models.FindKategoriByKode(ctx, models.KategoriBatita)
	bumilKat, _ := models.FindKategoriByKode(ctx, models.KategoriBumil)

	// 1. Cross-dusun exact_nik lookup masks PII for petugas_dusun
	dobIbu, _ := date.Parse("1994-04-10")
	masterB := models.MasterIbu{
		DusunID:      dusunB.ID,
		NIK:          "3513125004940077",
		Nama:         "RAHASIA DUSUN LAIN",
		TanggalLahir: &dobIbu,
	}
	if err := model.Create(ctx, &masterB); err != nil {
		t.Fatal(err)
	}
	penerimaB := models.Penerima{
		DusunID:      dusunB.ID,
		KategoriID:   bumilKat.ID,
		NIK:          "3513125004940077",
		Nama:         "RAHASIA DUSUN LAIN",
		TanggalLahir: dobIbu,
		JenisKelamin: "P",
	}
	if err := model.Create(ctx, &penerimaB); err != nil {
		t.Fatal(err)
	}

	paths := testPaths(client)
	petugasA := client.Create(factories.User.State(factories.PetugasDusun(dusunA.ID)))
	petugasClient := client.ActingAs(&petugasA)
	petugasClient.PostJSON(paths.MasterIbuSearch, map[string]any{
		"q":         "3513125004940077",
		"exact_nik": "1",
	}).
		AssertOK().
		AssertDontSee("RAHASIA DUSUN LAIN").
		AssertDontSee("1994-04-10").
		AssertSee("dusun lain")

	// 2. Legacy multi-sheet re-import preserves tanggal_lahir_ibu & omitted dynamic columns
	dobAnak, _ := date.Parse("2024-06-15")
	kolomKeep := models.KolomDinamis{
		KategoriID: &batitaKat.ID,
		NamaKolom:  "Catatan Khusus",
		TipeData:   "text",
		Urutan:     1,
	}
	if err := model.Create(ctx, &kolomKeep); err != nil {
		t.Fatal(err)
	}
	anak := models.Penerima{
		DusunID:         dusunA.ID,
		KategoriID:      batitaKat.ID,
		NIK:             "3513121506240088",
		Nama:            "ANAK PERTAMA",
		TanggalLahir:    dobAnak,
		JenisKelamin:    "L",
		NamaIbu:         strPtr("IBU PERTAMA"),
		NIKIbu:          strPtr("3513125004940088"),
		TanggalLahirIbu: &dobIbu,
	}
	if err := model.Create(ctx, &anak); err != nil {
		t.Fatal(err)
	}
	if err := model.Create(ctx, &models.NilaiKolomDinamis{
		PenerimaID: anak.ID,
		KolomID:    kolomKeep.ID,
		Nilai:      strPtr("ALERGI SUSU"),
	}); err != nil {
		t.Fatal(err)
	}

	// Build a Laporan-style Excel without "Tgl Lahir Ibu" and without "Catatan Khusus" column
	f := excelize.NewFile()
	_ = f.SetSheetName("Sheet1", "Batita")
	_ = f.SetSheetRow("Batita", "A1", &[]any{"No", "NISN/NIK", "Nama Penerima", "Tanggal Lahir", "Jenis Kelamin", "Nama Ibu", "NIK Ibu"})
	_ = f.SetSheetRow("Batita", "A2", &[]any{1, "3513121506240088", "ANAK PERTAMA UPDATE", "2024-06-15", "L", "IBU PERTAMA", "3513125004940088"})
	var xlsBuf bytes.Buffer
	if err := f.Write(&xlsBuf); err != nil {
		t.Fatal(err)
	}
	_ = f.Close()

	summary, err := services.ImportExcelBytes(ctx, xlsBuf.Bytes(), models.KategoriBatita, dusunA.ID, false, false, true)
	if err != nil {
		t.Fatalf("legacy import failed: %v", err)
	}
	if summary.Updated != 1 {
		t.Fatalf("expected 1 updated row, got %+v", summary)
	}
	reloadedAnak, err := model.Find[models.Penerima](ctx, anak.ID)
	if err != nil {
		t.Fatal(err)
	}
	if reloadedAnak.TanggalLahirIbu == nil || reloadedAnak.TanggalLahirIbu.String() != "1994-04-10" {
		t.Fatalf("expected tanggal_lahir_ibu preserved, got %v", reloadedAnak.TanggalLahirIbu)
	}
	reloadedDyn, err := model.Query[models.NilaiKolomDinamis]().WhereEq("penerima_id", anak.ID).WhereEq("kolom_id", kolomKeep.ID).First(ctx)
	if err != nil || reloadedDyn.Nilai == nil || *reloadedDyn.Nilai != "ALERGI SUSU" {
		t.Fatalf("expected omitted dynamic column preserved, got err=%v val=%+v", err, reloadedDyn)
	}

	// 3. Pengaturan password confirmation cannot be bypassed with empty string & admin cannot self-demote
	hashedPass, err := hash.Make(ctx, "Rahasia123!")
	if err != nil {
		t.Fatal(err)
	}
	admin := client.Create(factories.User.State(factories.SuperAdmin))
	admin.Password = hashedPass
	if err := model.Save(ctx, &admin); err != nil {
		t.Fatal(err)
	}
	adminClient := client.ActingAs(&admin)

	adminClient.PutJSON(paths.PengaturanPassword, map[string]any{
		"current_password":      "Rahasia123!",
		"password":              "BaruRahasia456!",
		"password_confirmation": "",
	}).AssertStatus(http.StatusUnprocessableEntity)

	adminClient.PutJSON(paths.PengaturanUsers+"/"+strconvInt64(admin.ID), map[string]any{
		"name":     admin.Name,
		"email":    admin.Email,
		"role":     models.RolePetugasDusun,
		"dusun_id": dusunA.ID,
	}).AssertStatus(http.StatusUnprocessableEntity)

	// 4. Dusun Destroy refuses deletion when master_ibu rows exist (no silent CASCADE wipe)
	dusunOnlyMaster := client.Create(factories.Dusun)
	if err := model.Create(ctx, &models.MasterIbu{
		DusunID: dusunOnlyMaster.ID,
		NIK:     "3513125004940099",
		Nama:    "IBU DILINDUNGI",
	}); err != nil {
		t.Fatal(err)
	}
	adminClient.WithoutRedirects().Delete(paths.Dusun + "/" + strconvInt64(dusunOnlyMaster.ID)).AssertStatus(http.StatusFound)
	stillExists, err := model.Query[models.Dusun]().WhereEq("id", dusunOnlyMaster.ID).Exists(ctx)
	if err != nil || !stillExists {
		t.Fatalf("expected dusun with master_ibu to be protected from deletion, exists=%v err=%v", stillExists, err)
	}
}

func Test9_OpaqueRoutesDanFilterTanpaQueryURL(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	paths := testPaths(client)

	// 1. All legacy predictable admin & login routes must return 404
	for _, legacy := range []string{
		"/login",
		"/petugas/login",
		"/dashboard",
		"/penerima/bumil",
		"/penerima/busui",
		"/master-ibu",
		"/dusun",
		"/kolom",
		"/pengaturan",
		"/import",
		"/export",
		"/dev/monitor",
	} {
		client.Get(legacy).AssertNotFound()
	}

	// 2. Guest portal response ONLY reveals routes.login, never admin/dev URLs
	guestPortal := client.Get("/").AssertOK()
	guestPortal.AssertSee(paths.Login).
		AssertDontSee(paths.Dashboard).
		AssertDontSee(paths.DevMonitor).
		AssertDontSee(paths.MasterIbu)

	// 3. Regular admin never sees devMonitor route in shared props
	dusun := client.Create(factories.Dusun)
	admin := client.Create(factories.User.State(factories.SuperAdmin))
	bumilKat, _ := models.FindKategoriByKode(ctx, models.KategoriBumil)
	dob, _ := date.Parse("1995-05-12")
	for _, row := range []struct{ nik, nama string }{
		{"3513125205950101", "ARINI PERTAMA"},
		{"3513125205950102", "BUDIATI KEDUA"},
	} {
		if err := model.Create(ctx, &models.Penerima{
			DusunID:      dusun.ID,
			KategoriID:   bumilKat.ID,
			NIK:          row.nik,
			Nama:         row.nama,
			TanggalLahir: dob,
			JenisKelamin: "P",
		}); err != nil {
			t.Fatal(err)
		}
	}

	admClient := client.ActingAs(&admin)
	admClient.Get(paths.PenerimaBase + "/bumil").AssertNotFound()
	admClient.Get(paths.Dashboard).AssertOK().
		AssertSee(paths.MasterIbu).
		AssertDontSee(paths.DevMonitor)

	// 4. Session-backed POST filter works cleanly with zero query string in redirect URL
	bumilURL := paths.PenerimaURL(models.KategoriBumil)
	bumilFilterURL := paths.PenerimaFilterURL(models.KategoriBumil)
	admClient.PostJSON(bumilFilterURL, map[string]any{
		"search": "ARINI",
	}).AssertRedirect(bumilURL)

	admClient.Get(bumilURL).AssertOK().
		AssertSee("ARINI PERTAMA").
		AssertDontSee("BUDIATI KEDUA")

	// 5. Reset filter clears session filter cleanly
	admClient.PostJSON(bumilFilterURL, map[string]any{
		"reset": true,
	}).AssertRedirect(bumilURL)

	admClient.Get(bumilURL).AssertOK().
		AssertSee("ARINI PERTAMA").
		AssertSee("BUDIATI KEDUA")
}

func strconvInt64(n int64) string {
	return url.QueryEscape(strings.TrimSpace(formatInt64(n)))
}

func formatInt64(n int64) string {
	if n == 0 {
		return "0"
	}
	var buf [20]byte
	i := len(buf)
	neg := n < 0
	if neg {
		n = -n
	}
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	if neg {
		i--
		buf[i] = '-'
	}
	return string(buf[i:])
}
