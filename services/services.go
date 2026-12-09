package services

import (
	"context"
	"os"
	"path/filepath"
	"strings"

	laravel "go.laravel.com"
	"go.laravel.com/config"
)

type MBGConfig struct {
	AppEnv                string
	AppURL                string
	TelegramBotToken      string
	TelegramChatID        string
	TelegramWebhookSecret string
	TelegramNotifyErrors  bool
	BackupZipPassword     string
	BackupRetentionDays   int
	DeveloperEmail        string
	DeveloperPassword     string
	PrivateStorageDir     string
}

type Services struct {
	Config      MBGConfig
	Maintenance *MaintenanceModeService
	Backup      *DatabaseBackupService
	Telegram    *TelegramBackupBotService
}

func New(env *config.Env, app *laravel.App) Services {
	storageDir := ResolveProjectPath(filepath.Join("storage", "app", "private"))
	if env.String("APP_ENV", "") == "testing" {
		tmpDir, err := os.MkdirTemp("", "mbg-test-storage-*")
		if err == nil {
			storageDir = tmpDir
		}
	}

	cfg := MBGConfig{
		AppEnv:                env.String("APP_ENV", "production"),
		AppURL:                env.String("APP_URL", "http://localhost:8000"),
		TelegramBotToken:      env.String("TELEGRAM_BACKUP_BOT_TOKEN", ""),
		TelegramChatID:        env.String("TELEGRAM_BACKUP_CHAT_ID", ""),
		TelegramWebhookSecret: env.String("TELEGRAM_BACKUP_WEBHOOK_SECRET", ""),
		TelegramNotifyErrors:  env.Bool("TELEGRAM_NOTIFY_ERRORS", true),
		BackupZipPassword:     env.String("BACKUP_ZIP_PASSWORD", ""),
		BackupRetentionDays:   env.Int("BACKUP_RETENTION_DAYS", 30),
		DeveloperEmail:        env.String("DEVELOPER_EMAIL", ""),
		DeveloperPassword:     env.String("DEVELOPER_PASSWORD", ""),
		PrivateStorageDir:     storageDir,
	}

	maint := NewMaintenanceModeService(filepath.Join(storageDir, "maintenance-mode.json"))
	backup := NewDatabaseBackupService(storageDir, cfg.BackupZipPassword, cfg.BackupRetentionDays)
	telegram := NewTelegramBackupBotService(cfg, maint, backup)

	return Services{
		Config:      cfg,
		Maintenance: maint,
		Backup:      backup,
		Telegram:    telegram,
	}
}

func From(ctx context.Context) *Services {
	return laravel.ServicesOf[*Services](ctx)
}

func ResolveProjectPath(rel string) string {
	if base := strings.TrimSpace(os.Getenv("APP_BASE_PATH")); base != "" {
		joined := filepath.Join(base, rel)
		if abs, err := filepath.Abs(joined); err == nil {
			return abs
		}
		return joined
	}
	candidates := []string{
		rel,
		filepath.Join("..", rel),
		filepath.Join("..", "..", rel),
		filepath.Join("..", "..", "..", rel),
	}
	for _, c := range candidates {
		if _, err := os.Stat(c); err == nil {
			abs, err := filepath.Abs(c)
			if err == nil {
				return abs
			}
			return c
		}
	}
	for _, root := range []string{".", "..", filepath.Join("..", "..")} {
		if _, err := os.Stat(filepath.Join(root, "go.mod")); err == nil {
			abs, err := filepath.Abs(filepath.Join(root, rel))
			if err == nil {
				return abs
			}
			return filepath.Join(root, rel)
		}
	}
	if abs, err := filepath.Abs(rel); err == nil {
		return abs
	}
	return rel
}
