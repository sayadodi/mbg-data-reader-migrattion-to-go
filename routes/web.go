package routes

import (
	"net/http"

	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/middleware"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/dashboard"
	"app/handlers/devaccess"
	"app/handlers/devbackup"
	"app/handlers/devmaintenance"
	"app/handlers/devmonitor"
	"app/handlers/dusun"
	"app/handlers/exports"
	"app/handlers/imports"
	"app/handlers/kolom"
	"app/handlers/masteribu"
	"app/handlers/masteribusync"
	"app/handlers/penerima"
	"app/handlers/penerimabulk"
	"app/handlers/penerimaimport"
	"app/handlers/penerimamove"
	"app/handlers/pengaturan"
	"app/handlers/portal"
	"app/handlers/sessions"
	"app/mbg"
)

func Web(route *routing.Router, cfg *config.Config) {
	p := mbg.Paths(cfg)

	// Portal Publik (ramah warga)
	route.Get("/", portal.Index).Name("portal.index")
	route.Get("/cakupan", portal.Cakupan).Name("portal.cakupan")
	route.Get("/panduan", portal.Panduan).Name("portal.panduan")
	route.Post("/verifikasi-nik", portal.VerifyNIKWeb).
		Middleware(middleware.ThrottlePerMinute(12).WithBucket("verify-nik"))

	// Legacy Public Redirects
	route.PermanentRedirect("/cek", "/")
	route.PermanentRedirect("/portal", "/")

	// Guest Auth Routes (opaque HMAC path derived from APP_KEY)
	route.Middleware(auth.RedirectIfAuthenticated{}).Group(func(route *routing.Router) {
		route.Get(p.Login, sessions.Create).Name("login")
		route.Post(p.Login, sessions.Store).
			Middleware(middleware.ThrottlePerMinute(20).WithBucket("login"))
	})

	// Authenticated Routes (all panel paths opaque)
	route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
		route.Get(p.KeepAlive, sessions.KeepAlive).Name("session.keep-alive")
		route.Post(p.Logout, sessions.Destroy).Name("logout")

		// Developer Monitor Routes (404 stealth for non-developers, bypass 503)
		route.Middleware(mbg.RequireDeveloper{}).Group(func(route *routing.Router) {
			route.Get(p.DevMonitor, devmonitor.Index).Name("dev.monitor")
			route.Post(p.DevToggleAccess, devaccess.Store).Name("dev.toggle-access")
			route.Post(p.DevMaintenance, devmaintenance.Store).Name("dev.maintenance")
			route.Post(p.DevBackup, devbackup.Store).Name("dev.backup")
			route.Post(p.DevOptimize, devmonitor.Optimize).Name("dev.optimize")
			route.Post(p.DevTestAlert, devmonitor.TestAlert).Name("dev.test-alert")
			route.Post(p.DevClearLogs, devmonitor.ClearLogs).Name("dev.clear-logs")
		})

		// Posyandu Operational Routes
		route.Middleware(mbg.RequirePosyanduAccess{}).Group(func(route *routing.Router) {
			route.Get(p.Dashboard, dashboard.Index).Name("dashboard")

			route.Get(p.PenerimaBase+"/{kategori}", penerima.Index).Name("penerima.index")
			route.Post(p.PenerimaBase+"/{kategori}/q", penerima.Filter).Name("penerima.filter")
			route.Post(p.PenerimaBase+"/{kategori}", penerima.Store).Name("penerima.store")
			route.Put(p.PenerimaBase+"/{kategori}/{penerima}", penerima.Update).Name("penerima.update")
			route.Patch(p.PenerimaBase+"/{kategori}/{penerima}/m", penerimamove.Update).Name("penerima.move")
			route.Delete(p.PenerimaBase+"/{kategori}/{penerima}", penerima.Destroy).Name("penerima.destroy")
			route.Delete(p.PenerimaBase+"/{kategori}", penerimabulk.Destroy).Name("penerima.bulk-destroy")
			route.Get(p.PenerimaBase+"/{kategori}/t", penerimaimport.Template).Name("penerima.template")
			route.Post(p.PenerimaBase+"/{kategori}/i", penerimaimport.Store).Name("penerima.import")

			// Import Excel (Dedicated Page)
			route.Get(p.Import, imports.Index).Name("import.index")
			route.Post(p.ImportFilter, imports.Filter).Name("import.filter")
			route.Post(p.Import, imports.Store).Name("import.store")
			route.Get(p.ImportTemplate04, imports.Template04).Name("import.template04")

			// Export Excel & PDF (POST body hides filter params from URL/logs)
			route.Get(p.Export, exports.Index).Name("export.index")
			route.Post(p.ExportFilter, exports.Filter).Name("export.filter")
			route.Post(p.ExportExcel, exports.Excel).Name("export.excel")
			route.Post(p.ExportPDF, exports.PDF).Name("export.pdf")

			// Master Data Ibu
			route.Get(p.MasterIbu, masteribu.Index).Name("master-ibu.index")
			route.Post(p.MasterIbuFilter, masteribu.Filter).Name("master-ibu.filter")
			route.Post(p.MasterIbuSearch, masteribu.Search).Name("master-ibu.search")
			route.Post(p.MasterIbu, masteribu.Store).Name("master-ibu.store")
			route.Post(p.MasterIbuSync, masteribusync.Store).Name("master-ibu.sync")
			route.Put(p.MasterIbu+"/{masterIbu}", masteribu.Update).Name("master-ibu.update")
			route.Delete(p.MasterIbu+"/{masterIbu}", masteribu.Destroy).Name("master-ibu.destroy")

			// Super Admin Desa Routes
			route.Middleware(mbg.RequireSuperAdmin{}).Group(func(route *routing.Router) {
				route.Get(p.Dusun, dusun.Index).Name("dusun.index")
				route.Post(p.Dusun, dusun.Store).Name("dusun.store")
				route.Put(p.Dusun+"/{dusun}", dusun.Update).Name("dusun.update")
				route.Delete(p.Dusun+"/{dusun}", dusun.Destroy).Name("dusun.destroy")

				route.Get(p.Kolom, kolom.Index).Name("kolom.index")
				route.Post(p.Kolom, kolom.Store).Name("kolom.store")
				route.Put(p.Kolom+"/{kolom}", kolom.Update).Name("kolom.update")
				route.Delete(p.Kolom+"/{kolom}", kolom.Destroy).Name("kolom.destroy")

				route.Get(p.Pengaturan, pengaturan.Index).Name("pengaturan.index")
				route.Put(p.PengaturanProfil, pengaturan.UpdateProfil).Name("pengaturan.profil")
				route.Put(p.PengaturanPassword, pengaturan.UpdatePassword).Name("pengaturan.password")
				route.Post(p.PengaturanUsers, pengaturan.StoreUser).Name("pengaturan.users.store")
				route.Put(p.PengaturanUsers+"/{user}", pengaturan.UpdateUser).Name("pengaturan.users.update")
				route.Put(p.PengaturanUsers+"/{user}/k", pengaturan.ResetUserPassword).Name("pengaturan.users.password")
				route.Delete(p.PengaturanUsers+"/{user}", pengaturan.DestroyUser).Name("pengaturan.users.destroy")
			})
		})
	})

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
