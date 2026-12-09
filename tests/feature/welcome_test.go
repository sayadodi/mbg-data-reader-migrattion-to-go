package feature_test

import (
	"testing"

	"go.laravel.com/config"
	"go.laravel.com/date"
	"go.laravel.com/model"

	"app/database/factories"
	"app/mbg"
	"app/models"
	"app/tests"
)

func TestPortalPagesAndVerifyNIK(t *testing.T) {
	client := tests.New(t)

	res := client.Get("/").AssertOK().AssertInertia("Portal/Index")
	res.AssertHeader("X-Frame-Options", "DENY")
	res.AssertHeader("X-Content-Type-Options", "nosniff")
	res.AssertSee(`href="/favicon-64x64.png?v=2"`)
	res.AssertSee(`href="/favicon-32x32.png?v=2"`)

	paths := mbg.Paths(config.From(client.Context()))
	client.Get("/cakupan").AssertOK().AssertInertia("Portal/Cakupan")
	client.Get("/panduan").AssertOK().AssertInertia("Portal/Panduan")
	client.Get(paths.Login).AssertOK().AssertInertia("Auth/Login")

	// Predictable login paths return 404 to scanners
	client.Get("/login").AssertNotFound()
	client.Get("/petugas/login").AssertNotFound()

	client.Get("/cek").AssertRedirect("/")
	client.Get("/portal").AssertRedirect("/")

	// Honeypot must return 422
	client.PostJSON("/api/verifikasi-nik", map[string]any{
		"nik":     "3513125205950001",
		"website": "spam-bot",
	}).AssertUnprocessable()

	// Seed a valid Ibu Hamil (born 12 May 1995 -> P segment 520595)
	dusun := client.Create(factories.Dusun)
	bumilKat, err := models.FindKategoriByKode(client.Context(), models.KategoriBumil)
	if err != nil {
		t.Fatal(err)
	}
	dob, _ := date.Parse("1995-05-12")
	p := models.Penerima{
		DusunID:      dusun.ID,
		KategoriID:   bumilKat.ID,
		NIK:          "3513125205950001",
		Nama:         "SITI RAHAYU",
		TanggalLahir: dob,
		JenisKelamin: "P",
	}
	if err := model.Create(client.Context(), &p); err != nil {
		t.Fatal(err)
	}

	apiRes := client.PostJSON("/api/verifikasi-nik", map[string]any{
		"nik": "3513125205950001",
	}).AssertOK()
	apiRes.AssertSee(`"status":"AKTIF"`)
	apiRes.AssertSee(`"masked_name":"S*** R*****"`)
	apiRes.AssertSee(`"masked_nik":"3513••••••••0001"`)
	apiRes.AssertDontSee("SITI RAHAYU")
	apiRes.AssertDontSee("3513125205950001")
	apiRes.AssertDontSee("1995-05-12")
}
