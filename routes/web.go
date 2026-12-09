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
	// Portal Publik
	route.Get("/", portal.Index).Name("portal.index")
	route.Get("/cakupan", portal.Cakupan).Name("portal.cakupan")
	route.Get("/panduan", portal.Panduan).Name("portal.panduan")
	route.Post("/verifikasi-nik", portal.VerifyNIKWeb).
		Middleware(middleware.ThrottlePerMinute(12).WithBucket("verify-nik"))

	// Legacy Redirects
	route.PermanentRedirect("/cek", "/")
	route.PermanentRedirect("/portal", "/")
	route.Redirect("/petugas/login", "/login")

	// Guest Auth Routes
	route.Middleware(auth.RedirectIfAuthenticated{}).Group(func(route *routing.Router) {
		route.Get("/login", sessions.Create).Name("login")
		route.Post("/login", sessions.Store).
			Middleware(middleware.ThrottlePerMinute(20).WithBucket("login"))
	})

	// Authenticated Routes
	route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
		route.Get("/session/keep-alive", sessions.KeepAlive).Name("session.keep-alive")
		route.Post("/logout", sessions.Destroy).Name("logout")

		// Developer Monitor Routes (404 stealth for non-developers, bypass 503)
		route.Middleware(mbg.RequireDeveloper{}).Group(func(route *routing.Router) {
			route.Get("/dev/monitor", devmonitor.Index).Name("dev.monitor")
			route.Post("/dev/monitor/toggle-access", devaccess.Store).Name("dev.toggle-access")
			route.Post("/dev/monitor/maintenance", devmaintenance.Store).Name("dev.maintenance")
			route.Post("/dev/monitor/backup", devbackup.Store).Name("dev.backup")
			route.Post("/dev/monitor/optimize", devmonitor.Optimize).Name("dev.optimize")
			route.Post("/dev/monitor/test-alert", devmonitor.TestAlert).Name("dev.test-alert")
			route.Post("/dev/monitor/clear-logs", devmonitor.ClearLogs).Name("dev.clear-logs")
		})

		// Posyandu Operational Routes
		route.Middleware(mbg.RequirePosyanduAccess{}).Group(func(route *routing.Router) {
			route.Get("/dashboard", dashboard.Index).Name("dashboard")

			route.Get("/penerima/{kategori}", penerima.Index).Name("penerima.index")
			route.Post("/penerima/{kategori}", penerima.Store).Name("penerima.store")
			route.Put("/penerima/{kategori}/{penerima}", penerima.Update).Name("penerima.update")
			route.Patch("/penerima/{kategori}/{penerima}/pindah", penerimamove.Update).Name("penerima.move")
			route.Delete("/penerima/{kategori}/{penerima}", penerima.Destroy).Name("penerima.destroy")
			route.Delete("/penerima/{kategori}", penerimabulk.Destroy).Name("penerima.bulk-destroy")
			route.Get("/penerima/{kategori}/template", penerimaimport.Template).Name("penerima.template")
			route.Post("/penerima/{kategori}/import", penerimaimport.Store).Name("penerima.import")

			// Import Excel (Dedicated Page)
			route.Get("/import", imports.Index).Name("import.index")
			route.Post("/import", imports.Store).Name("import.store")
			route.Get("/import/template-04", imports.Template04).Name("import.template04")

			// Export Excel & PDF
			route.Get("/export", exports.Index).Name("export.index")
			route.Get("/export/excel", exports.Excel).Name("export.excel")
			route.Get("/export/pdf", exports.PDF).Name("export.pdf")

			// Master Data Ibu
			route.Get("/master-ibu", masteribu.Index).Name("master-ibu.index")
			route.Get("/master-ibu/search", masteribu.Search).Name("master-ibu.search")
			route.Post("/master-ibu", masteribu.Store).Name("master-ibu.store")
			route.Post("/master-ibu/sync", masteribusync.Store).Name("master-ibu.sync")
			route.Put("/master-ibu/{masterIbu}", masteribu.Update).Name("master-ibu.update")
			route.Delete("/master-ibu/{masterIbu}", masteribu.Destroy).Name("master-ibu.destroy")

			// Super Admin Desa Routes
			route.Middleware(mbg.RequireSuperAdmin{}).Group(func(route *routing.Router) {
				route.Get("/dusun", dusun.Index).Name("dusun.index")
				route.Post("/dusun", dusun.Store).Name("dusun.store")
				route.Put("/dusun/{dusun}", dusun.Update).Name("dusun.update")
				route.Delete("/dusun/{dusun}", dusun.Destroy).Name("dusun.destroy")

				route.Get("/kolom", kolom.Index).Name("kolom.index")
				route.Post("/kolom", kolom.Store).Name("kolom.store")
				route.Put("/kolom/{kolom}", kolom.Update).Name("kolom.update")
				route.Delete("/kolom/{kolom}", kolom.Destroy).Name("kolom.destroy")

				route.Get("/pengaturan", pengaturan.Index).Name("pengaturan.index")
				route.Put("/pengaturan/profil", pengaturan.UpdateProfil).Name("pengaturan.profil")
				route.Put("/pengaturan/password", pengaturan.UpdatePassword).Name("pengaturan.password")
				route.Post("/pengaturan/users", pengaturan.StoreUser).Name("pengaturan.users.store")
				route.Put("/pengaturan/users/{user}", pengaturan.UpdateUser).Name("pengaturan.users.update")
				route.Put("/pengaturan/users/{user}/password", pengaturan.ResetUserPassword).Name("pengaturan.users.password")
				route.Delete("/pengaturan/users/{user}", pengaturan.DestroyUser).Name("pengaturan.users.destroy")
			})
		})
	})

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
