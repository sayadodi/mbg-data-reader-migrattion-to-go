package routes

import (
	laravel "go.laravel.com"
	"go.laravel.com/config"
	"go.laravel.com/middleware"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/portal"
	"app/handlers/telegram"
	"app/mbg"
)

func API(route *routing.Router, cfg *config.Config) {
	route.Get("/version", version)

	nikThrottle := middleware.ThrottlePerMinute(12).WithBucket("api-verify-nik")
	route.Post("/verifikasi-nik", portal.VerifyNIKAPI).
		Middleware(nikThrottle, mbg.CheckMaintenance{})
	route.Post("/cek-nik", portal.VerifyNIKAPI).
		Middleware(nikThrottle, mbg.CheckMaintenance{})

	// Telegram Bot Admin Webhook (bypass CSRF & bypass 503)
	route.Post("/telegram/backup-webhook", telegram.Webhook).
		Middleware(middleware.ThrottlePerMinute(40).WithBucket("telegram-webhook"))
}

func version(*web.Request) *web.Response {
	return web.JSON(map[string]string{"laravel": laravel.Version})
}
