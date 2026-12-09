package telegram

import (
	"net/http"

	"go.laravel.com/web"

	"app/services"
)

func Webhook(r *web.Request) *web.Response {
	svc := services.From(r)
	secretHeader := r.Header.Get("X-Telegram-Bot-Api-Secret-Token")
	if !svc.Telegram.VerifyWebhookSecret(secretHeader) {
		return web.JSON(map[string]any{
			"ok":      false,
			"message": "Forbidden: secret token tidak valid.",
		}).WithStatus(http.StatusForbidden)
	}

	upd, err := r.Bind[services.TelegramUpdate]()
	if err != nil {
		return web.JSON(map[string]any{
			"ok":      false,
			"message": "Payload Telegram tidak valid.",
		}).WithStatus(http.StatusBadRequest)
	}

	reply, allowed, err := svc.Telegram.HandleWebhookUpdate(r, upd)
	if err != nil {
		return web.Fail(err)
	}
	if !allowed {
		return web.JSON(map[string]any{
			"ok":      false,
			"message": reply,
		}).WithStatus(http.StatusForbidden)
	}

	return web.JSON(map[string]any{
		"ok":    true,
		"reply": reply,
	})
}
