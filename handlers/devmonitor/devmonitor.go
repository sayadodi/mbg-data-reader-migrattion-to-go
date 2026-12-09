package devmonitor

import (
	"bytes"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/cache"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/mbg"
	"app/models"
	"app/services"
)

func Index(r *web.Request) *web.Response {
	svc := services.From(r)

	// DB ping + latency (uses ctx connection so it works inside transactions too)
	start := time.Now()
	_, dbErr := db.SelectOne[int](r, "select 1")
	latencyMs := float64(time.Since(start).Microseconds()) / 1000.0
	dbStatus := "Terhubung"
	if dbErr != nil {
		dbStatus = "Gagal: " + dbErr.Error()
	}

	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)

	archives, totalBackupBytes := svc.Backup.ListArchives()
	schedule := svc.Backup.LoadSchedule()
	maint := svc.Maintenance.State()

	// Latest 100 activity logs (zero citizen PII)
	logs, err := model.Query[models.ActivityLog]().OrderByDesc("id").Limit(100).Get(r)
	if err != nil {
		return web.Fail(err)
	}
	activityRows := make([]map[string]any, 0, len(logs))
	for _, l := range logs {
		activityRows = append(activityRows, map[string]any{
			"id":         l.ID,
			"user_name":  l.UserName,
			"user_role":  l.UserRole,
			"dusun_nama": l.DusunNama,
			"action":     l.Action,
			"summary":    l.Summary,
			"created_at": models.FormatWIB(l.CreatedAt),
		})
	}

	logFileName, logTail := readLatestLogTail(256 * 1024)

	return inertia.Render("Dev/Monitor", inertia.Props{
		"health": map[string]any{
			"db_status":           dbStatus,
			"db_ok":               dbErr == nil,
			"db_dialect":          db.From(r).Dialect().String(),
			"db_latency_ms":       fmt.Sprintf("%.2f", latencyMs),
			"go_version":          runtime.Version(),
			"laravel_version":     laravel.Version,
			"heap_mb":             fmt.Sprintf("%.1f", float64(mem.Alloc)/1024/1024),
			"sys_mb":              fmt.Sprintf("%.1f", float64(mem.Sys)/1024/1024),
			"goroutines":          runtime.NumGoroutine(),
			"telegram_configured": svc.Telegram.IsConfigured(),
			"backup_count":        len(archives),
			"backup_total_kb":     fmt.Sprintf("%.1f", float64(totalBackupBytes)/1024),
			"backup_encrypted":    svc.Config.BackupZipPassword != "",
			"server_time_wib":     models.NowWIB(r).Format("02/01/2006 15:04:05 WIB"),
		},
		"maintenanceState": maint,
		"backupSchedule":   schedule,
		"backupArchives":   archives,
		"devFullAccess":    mbg.IsDevFullAccess(r),
		"activities":       activityRows,
		"logViewer": map[string]any{
			"file":    logFileName,
			"content": logTail,
		},
	})
}

func Optimize(r *web.Request) *web.Response {
	actions.InvalidatePortalCache(r)
	_ = cache.Flush(r)
	models.RecordActivity(r, models.CurrentUser(r), nil, nil, "dev.optimize", "Membersihkan cache aplikasi")
	return web.Back().With("success", "Cache aplikasi dan statistik portal berhasil disegarkan.")
}

func TestAlert(r *web.Request) *web.Response {
	svc := services.From(r)
	if !svc.Telegram.IsConfigured() {
		return web.Back().With("warning", "Bot Telegram belum dikonfigurasi pada variabel lingkungan .env.")
	}
	msg := fmt.Sprintf("<b>[TES ALERT] MBG DataReader (Go)</b>\nWaktu: %s\nStatus: Koneksi Bot Telegram Admin berjalan normal.", models.NowWIB(r).Format("02/01/2006 15:04:05 WIB"))
	if err := svc.Telegram.SendMessage(r, msg, false); err != nil {
		return web.Back().With("error", "Gagal mengirim tes alert Telegram: "+err.Error())
	}
	models.RecordActivity(r, models.CurrentUser(r), nil, nil, "dev.test_alert", "Mengirim pesan uji alert ke Telegram")
	return web.Back().With("success", "Pesan uji berhasil dikirim ke Bot Telegram Admin.")
}

func ClearLogs(r *web.Request) *web.Response {
	logsDir := services.ResolveProjectPath(filepath.Join("storage", "logs"))
	entries, err := os.ReadDir(logsDir)
	cleared := 0
	if err == nil {
		for _, e := range entries {
			if e.IsDir() || !strings.HasSuffix(strings.ToLower(e.Name()), ".log") {
				continue
			}
			p := filepath.Join(logsDir, e.Name())
			if err := os.Truncate(p, 0); err == nil {
				cleared++
			}
		}
	}
	models.RecordActivity(r, models.CurrentUser(r), nil, nil, "dev.clear_logs", fmt.Sprintf("Membersihkan %d file log", cleared))
	return web.Back().With("success", fmt.Sprintf("Log aplikasi dibersihkan (%d file).", cleared))
}

func readLatestLogTail(maxBytes int64) (string, string) {
	logsDir := services.ResolveProjectPath(filepath.Join("storage", "logs"))
	entries, err := os.ReadDir(logsDir)
	if err != nil {
		return "-", "Belum ada file log."
	}

	type logEntry struct {
		name    string
		modTime time.Time
	}
	var logFiles []logEntry
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(strings.ToLower(e.Name()), ".log") {
			if info, err := e.Info(); err == nil {
				logFiles = append(logFiles, logEntry{name: e.Name(), modTime: info.ModTime()})
			}
		}
	}
	if len(logFiles) == 0 {
		return "-", "Belum ada file log (.log) di storage/logs."
	}
	slices.SortFunc(logFiles, func(a, b logEntry) int {
		if c := a.modTime.Compare(b.modTime); c != 0 {
			return c
		}
		return strings.Compare(a.name, b.name)
	})
	latest := logFiles[len(logFiles)-1].name
	fullPath := filepath.Join(logsDir, latest)

	f, err := os.Open(fullPath)
	if err != nil {
		return latest, "Gagal membuka log: " + err.Error()
	}
	defer f.Close()

	fi, err := f.Stat()
	if err != nil {
		return latest, ""
	}
	truncated := false
	if fi.Size() > maxBytes {
		_, _ = f.Seek(fi.Size()-maxBytes, io.SeekStart)
		truncated = true
	}
	raw, _ := io.ReadAll(f)
	if truncated {
		if nl := bytes.IndexByte(raw, '\n'); nl >= 0 && nl+1 < len(raw) {
			raw = raw[nl+1:]
		}
	}
	if len(raw) == 0 {
		return latest, "(File log kosong)"
	}
	return latest, string(raw)
}
