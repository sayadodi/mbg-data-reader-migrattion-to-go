package services

import (
	"bytes"
	"context"
	"crypto/md5"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type TelegramUpdate struct {
	UpdateID int64 `json:"update_id"`
	Message  *struct {
		MessageID int64  `json:"message_id"`
		Text      string `json:"text"`
		Chat      struct {
			ID int64 `json:"id"`
		} `json:"chat"`
	} `json:"message"`
	CallbackQuery *struct {
		ID      string `json:"id"`
		Data    string `json:"data"`
		Message *struct {
			Chat struct {
				ID int64 `json:"id"`
			} `json:"chat"`
		} `json:"message"`
	} `json:"callback_query"`
}

type TelegramBackupBotService struct {
	token         string
	chatID        string
	webhookSecret string
	notifyErrors  bool
	appEnv        string
	client        *http.Client
	maintenance   *MaintenanceModeService
	backup        *DatabaseBackupService

	cooldownMu sync.Mutex
	cooldowns  map[string]time.Time
}

func NewTelegramBackupBotService(
	cfg MBGConfig,
	maint *MaintenanceModeService,
	backup *DatabaseBackupService,
) *TelegramBackupBotService {
	return &TelegramBackupBotService{
		token:         strings.TrimSpace(cfg.TelegramBotToken),
		chatID:        strings.TrimSpace(cfg.TelegramChatID),
		webhookSecret: strings.TrimSpace(cfg.TelegramWebhookSecret),
		notifyErrors:  cfg.TelegramNotifyErrors,
		appEnv:        cfg.AppEnv,
		client:        &http.Client{Timeout: 20 * time.Second},
		maintenance:   maint,
		backup:        backup,
		cooldowns:     make(map[string]time.Time),
	}
}

func (s *TelegramBackupBotService) IsConfigured() bool {
	return s.token != "" && s.chatID != ""
}

func (s *TelegramBackupBotService) CanReportErrors() bool {
	return s.appEnv == "production" && s.notifyErrors && s.IsConfigured()
}

func (s *TelegramBackupBotService) VerifyWebhookSecret(headerToken string) bool {
	if s.webhookSecret == "" || headerToken == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(headerToken), []byte(s.webhookSecret)) == 1
}

func (s *TelegramBackupBotService) IsAllowedChat(chatID int64) bool {
	if s.chatID == "" {
		return false
	}
	return fmt.Sprintf("%d", chatID) == s.chatID
}

func (s *TelegramBackupBotService) SendMessage(ctx context.Context, text string, withMenu bool) error {
	if !s.IsConfigured() {
		return fmt.Errorf("telegram: bot belum dikonfigurasi (TELEGRAM_BACKUP_BOT_TOKEN / TELEGRAM_BACKUP_CHAT_ID kosong)")
	}
	payload := map[string]any{
		"chat_id":    s.chatID,
		"text":       text,
		"parse_mode": "HTML",
	}
	if withMenu {
		payload["reply_markup"] = map[string]any{
			"inline_keyboard": [][]map[string]string{
				{
					{"text": "Backup Sekarang", "callback_data": "/backup"},
					{"text": "Status Sistem", "callback_data": "/status"},
				},
				{
					{"text": "Kesehatan Server", "callback_data": "/kesehatan"},
					{"text": "Aktivitas Terbaru", "callback_data": "/aktivitas"},
				},
				{
					{"text": "Maintenance ON", "callback_data": "/maintenance on"},
					{"text": "Maintenance OFF", "callback_data": "/maintenance off"},
				},
			},
		}
	}

	raw, _ := json.Marshal(payload)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("https://api.telegram.org/bot%s/sendMessage", s.token), bytes.NewReader(raw))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := s.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return fmt.Errorf("telegram sendMessage status %d: %s", resp.StatusCode, string(body))
	}
	return nil
}

func (s *TelegramBackupBotService) SendDocument(ctx context.Context, filePath, caption string) error {
	if !s.IsConfigured() {
		return nil
	}
	f, err := os.Open(filePath)
	if err != nil {
		return err
	}
	pr, pw := io.Pipe()
	mw := multipart.NewWriter(pw)
	contentType := mw.FormDataContentType()

	go func() {
		defer f.Close()
		var writeErr error
		defer func() {
			if cerr := mw.Close(); writeErr == nil && cerr != nil {
				writeErr = cerr
			}
			pw.CloseWithError(writeErr)
		}()
		if err := mw.WriteField("chat_id", s.chatID); err != nil {
			writeErr = err
			return
		}
		if err := mw.WriteField("caption", caption); err != nil {
			writeErr = err
			return
		}
		part, err := mw.CreateFormFile("document", filepath.Base(filePath))
		if err != nil {
			writeErr = err
			return
		}
		if _, err := io.Copy(part, f); err != nil {
			writeErr = err
			return
		}
	}()

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("https://api.telegram.org/bot%s/sendDocument", s.token), pr)
	if err != nil {
		_ = pr.Close()
		return err
	}
	req.Header.Set("Content-Type", contentType)
	resp, err := s.client.Do(req)
	if err != nil {
		_ = pr.Close()
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		out, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return fmt.Errorf("telegram sendDocument status %d: %s", resp.StatusCode, string(out))
	}
	return nil
}

func (s *TelegramBackupBotService) SetupWebhook(ctx context.Context, baseURL string) error {
	if !s.IsConfigured() {
		return fmt.Errorf("telegram: token/chat_id belum diatur di .env")
	}
	if s.webhookSecret == "" {
		return fmt.Errorf("telegram: TELEGRAM_BACKUP_WEBHOOK_SECRET wajib diatur sebelum mendaftarkan webhook")
	}
	webhookURL := strings.TrimRight(strings.TrimSpace(baseURL), "/") + "/api/telegram/backup-webhook"
	whBody, _ := json.Marshal(map[string]any{
		"url":          webhookURL,
		"secret_token": s.webhookSecret,
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("https://api.telegram.org/bot%s/setWebhook", s.token), bytes.NewReader(whBody))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := s.client.Do(req)
	if err != nil {
		return err
	}
	resp.Body.Close()
	if resp.StatusCode >= 300 {
		return fmt.Errorf("telegram setWebhook HTTP %d", resp.StatusCode)
	}

	commands := []map[string]string{
		{"command": "menu", "description": "Tampilkan menu interaktif admin"},
		{"command": "backup", "description": "Jalankan backup database terenkripsi sekarang"},
		{"command": "otomatis", "description": "Aktifkan/matikan jadwal backup otomatis"},
		{"command": "setjam", "description": "Atur jam backup WIB (contoh: /setjam 02:00)"},
		{"command": "maintenance", "description": "Kontrol Mode Pemeliharaan 503 (on|off|status)"},
		{"command": "status", "description": "Ringkasan status layanan & backup"},
		{"command": "kesehatan", "description": "Cek latensi DB, memori, dan cron"},
		{"command": "aktivitas", "description": "Lihat 10 log aktivitas terakhir (tanpa PII)"},
		{"command": "riwayat", "description": "Daftar arsip backup terbaru"},
		{"command": "bantuan", "description": "Daftar seluruh perintah bot"},
	}
	cmdBody, _ := json.Marshal(map[string]any{"commands": commands})
	req2, err := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("https://api.telegram.org/bot%s/setMyCommands", s.token), bytes.NewReader(cmdBody))
	if err != nil {
		return err
	}
	req2.Header.Set("Content-Type", "application/json")
	resp2, err := s.client.Do(req2)
	if err != nil {
		return err
	}
	resp2.Body.Close()
	if resp2.StatusCode >= 300 {
		return fmt.Errorf("telegram setMyCommands HTTP %d", resp2.StatusCode)
	}
	return nil
}

func (s *TelegramBackupBotService) HandleWebhookUpdate(ctx context.Context, upd TelegramUpdate) (string, bool, error) {
	var chatID int64
	var rawText string

	if upd.Message != nil {
		chatID = upd.Message.Chat.ID
		rawText = strings.TrimSpace(upd.Message.Text)
	} else if upd.CallbackQuery != nil && upd.CallbackQuery.Message != nil {
		chatID = upd.CallbackQuery.Message.Chat.ID
		rawText = strings.TrimSpace(upd.CallbackQuery.Data)
	} else {
		return "", false, nil
	}

	if !s.IsAllowedChat(chatID) {
		return "Chat tidak diizinkan.", false, nil
	}
	if rawText == "" {
		return "", false, nil
	}

	fields := strings.Fields(rawText)
	cmd := strings.ToLower(fields[0])
	if at := strings.Index(cmd, "@"); at > 0 {
		cmd = cmd[:at]
	}
	arg := ""
	if len(fields) > 1 {
		arg = strings.TrimSpace(strings.Join(fields[1:], " "))
	}

	var reply string
	showMenu := false

	switch cmd {
	case "/menu", "/start":
		showMenu = true
		reply = "<b>Panel Bot Admin — Posyandu Desa Alastengah</b>\nPilih perintah cepat di bawah ini atau ketik /bantuan."

	case "/bantuan":
		reply = "<b>Daftar 10 Perintah Admin MBG:</b>\n" +
			"/menu — Menu tombol cepat\n" +
			"/backup — Backup DB ZIP AES-256 sekarang\n" +
			"/otomatis — Toggle backup otomatis harian\n" +
			"/setjam HH:MM — Atur jadwal WIB\n" +
			"/maintenance [on|off|status] — Mode 503\n" +
			"/status — Status layanan & arsip\n" +
			"/kesehatan — Ping DB, RAM & heartbeat cron\n" +
			"/aktivitas — 10 aktivitas terbaru\n" +
			"/riwayat — Daftar arsip backup terbaru\n" +
			"/bantuan — Panduan perintah"

	case "/maintenance":
		sub := strings.ToLower(arg)
		switch sub {
		case "on":
			st, err := s.maintenance.Enable(ctx, "", "±10 menit", "Telegram Bot Admin")
			if err != nil {
				return "", true, err
			}
			models.RecordActivity(ctx, nil, nil, nil, "maintenance.on", "Mode pemeliharaan 503 diaktifkan via Telegram")
			reply = fmt.Sprintf("Mode Pemeliharaan HTTP 503 <b>DIAKTIFKAN</b>.\nMulai: %s\nPesan: %s", html.EscapeString(st.EnabledAt), html.EscapeString(st.Message))
		case "off":
			if _, err := s.maintenance.Disable(); err != nil {
				return "", true, err
			}
			models.RecordActivity(ctx, nil, nil, nil, "maintenance.off", "Mode pemeliharaan 503 dinonaktifkan via Telegram")
			reply = "Mode Pemeliharaan HTTP 503 <b>DINONAKTIFKAN</b>. Layanan kembali normal."
		default:
			st := s.maintenance.State()
			if st.Enabled {
				reply = fmt.Sprintf("Status Maintenance: <b>AKTIF (HTTP 503)</b>\nMulai: %s\nEstimasi: %s", html.EscapeString(st.EnabledAt), html.EscapeString(st.ETA))
			} else {
				reply = "Status Maintenance: <b>NONAKTIF (Layanan Normal)</b>"
			}
		}

	case "/backup":
		info, err := s.backup.RunBackup(ctx)
		if err != nil {
			reply = "Gagal menjalankan backup: " + html.EscapeString(err.Error())
		} else {
			models.RecordActivity(ctx, nil, nil, nil, "backup.telegram", fmt.Sprintf("Backup manual via Telegram (%s)", info.Name))
			reply = fmt.Sprintf("Backup berhasil: <code>%s</code> (%.1f KB, AES-256: %v)", html.EscapeString(info.Name), float64(info.SizeBytes)/1024, info.Encrypted)
			if s.IsConfigured() {
				_ = s.SendDocument(ctx, info.Path, fmt.Sprintf("Backup MBG Alastengah — %s", info.CreatedAt))
			}
		}

	case "/otomatis":
		sched := s.backup.LoadSchedule()
		sched.Enabled = !sched.Enabled
		_ = s.backup.SaveSchedule(sched)
		statusText := "NONAKTIF"
		if sched.Enabled {
			statusText = "AKTIF"
		}
		reply = fmt.Sprintf("Backup otomatis sekarang <b>%s</b> (Jadwal %s pukul %s WIB).", statusText, html.EscapeString(sched.Frequency), html.EscapeString(sched.Time))

	case "/setjam":
		if _, err := time.Parse("15:04", arg); err != nil {
			reply = "Format jam tidak valid. Gunakan format 24-jam HH:MM, contoh: <code>/setjam 02:00</code>"
		} else {
			sched := s.backup.LoadSchedule()
			sched.Time = arg
			_ = s.backup.SaveSchedule(sched)
			reply = fmt.Sprintf("Jam backup otomatis diubah ke <b>%s WIB</b>.", html.EscapeString(arg))
		}

	case "/status":
		archives, totalSize := s.backup.ListArchives()
		sched := s.backup.LoadSchedule()
		maint := s.maintenance.State()
		maintLbl := "Normal"
		if maint.Enabled {
			maintLbl = "Maintenance 503 AKTIF"
		}
		reply = fmt.Sprintf("<b>Status MBG DataReader (Go)</b>\nLayanan: %s\nArsip Backup: %d file (%.1f KB)\nBackup Otomatis: %v (%s WIB)\nDetak Cron: %s",
			maintLbl, len(archives), float64(totalSize)/1024, sched.Enabled, html.EscapeString(sched.Time), html.EscapeString(nonEmptyOrDash(sched.LastTickAt)))

	case "/kesehatan":
		start := time.Now()
		_, err := db.SelectOne[int](ctx, "select 1")
		latMs := float64(time.Since(start).Microseconds()) / 1000.0
		dbStat := fmt.Sprintf("OK (%.2f ms)", latMs)
		if err != nil {
			dbStat = "ERROR: " + html.EscapeString(err.Error())
		}
		var mem runtime.MemStats
		runtime.ReadMemStats(&mem)
		sched := s.backup.LoadSchedule()
		reply = fmt.Sprintf("<b>Kesehatan Server</b>\nDatabase: %s\nRuntime: %s\nMemori Heap: %.1f MB\nGoroutines: %d\nCron Terakhir: %s",
			dbStat, html.EscapeString(runtime.Version()), float64(mem.Alloc)/1024/1024, runtime.NumGoroutine(), html.EscapeString(nonEmptyOrDash(sched.LastTickAt)))

	case "/aktivitas":
		logs, err := model.Query[models.ActivityLog]().OrderByDesc("id").Limit(10).Get(ctx)
		if err != nil || len(logs) == 0 {
			reply = "Belum ada catatan aktivitas."
		} else {
			var lines []string
			lines = append(lines, "<b>10 Aktivitas Terbaru (Nihil PII):</b>")
			for _, l := range logs {
				lines = append(lines, fmt.Sprintf("• [%s] %s (%s): %s",
					html.EscapeString(models.FormatWIB(l.CreatedAt)),
					html.EscapeString(l.UserName),
					html.EscapeString(l.Action),
					html.EscapeString(l.Summary),
				))
			}
			reply = strings.Join(lines, "\n")
		}

	case "/riwayat":
		archives, _ := s.backup.ListArchives()
		if len(archives) == 0 {
			reply = "Belum ada arsip backup tersimpan."
		} else {
			limit := min(10, len(archives))
			var lines []string
			lines = append(lines, "<b>Arsip Backup Terbaru:</b>")
			for i := 0; i < limit; i++ {
				a := archives[i]
				lines = append(lines, fmt.Sprintf("• <code>%s</code> (%.1f KB) — %s", html.EscapeString(a.Name), float64(a.SizeBytes)/1024, html.EscapeString(a.CreatedAt)))
			}
			reply = strings.Join(lines, "\n")
		}

	default:
		reply = "Perintah tidak dikenali. Ketik /bantuan untuk daftar perintah."
	}

	if s.IsConfigured() && reply != "" {
		_ = s.SendMessage(ctx, reply, showMenu)
	}
	return reply, true, nil
}

// ReportServerError sends sanitized HTTP 500 error alerts with 5-minute fingerprint cooldown (PRD 7.3).
func (s *TelegramBackupBotService) ReportServerError(ctx context.Context, method, path, actorName, actorRole, errType, errMsg string) {
	if !s.CanReportErrors() {
		return
	}

	fpRaw := fmt.Sprintf("%s|%s|%s", errType, method, path)
	sum := md5.Sum([]byte(fpRaw))
	fp := hex.EncodeToString(sum[:])

	now := models.NowWIB(ctx)
	s.cooldownMu.Lock()
	for k, ts := range s.cooldowns {
		if now.Sub(ts) >= 5*time.Minute {
			delete(s.cooldowns, k)
		}
	}
	if last, ok := s.cooldowns[fp]; ok && now.Sub(last) < 5*time.Minute {
		s.cooldownMu.Unlock()
		return
	}
	s.cooldowns[fp] = now
	s.cooldownMu.Unlock()

	if len([]rune(errMsg)) > 220 {
		errMsg = models.TruncateRunes(errMsg, 220) + "..."
	}
	msg := fmt.Sprintf(
		"<b>[ALERT HTTP 500] MBG DataReader</b>\nWaktu: %s\nRute: <code>%s %s</code>\nAktor: %s (%s)\nTipe: <code>%s</code>\nPesan: %s",
		html.EscapeString(now.Format("02/01/2006 15:04:05 WIB")),
		html.EscapeString(method),
		html.EscapeString(path),
		html.EscapeString(nonEmptyOrDash(actorName)),
		html.EscapeString(nonEmptyOrDash(actorRole)),
		html.EscapeString(errType),
		html.EscapeString(errMsg),
	)
	_ = s.SendMessage(ctx, msg, false)
}

func nonEmptyOrDash(s string) string {
	if strings.TrimSpace(s) == "" {
		return "-"
	}
	return s
}
