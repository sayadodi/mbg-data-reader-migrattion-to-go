package commands

import (
	"context"
	"flag"
	"fmt"
	"strings"

	"go.laravel.com/console"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"

	"app/models"
	"app/services"
)

type BackupTick struct{}

func (*BackupTick) Name() string { return "mbg:backup-tick" }
func (*BackupTick) Description() string {
	return "Catat heartbeat cron 5 menit dan jalankan backup otomatis jika jadwal WIB jatuh tempo"
}

func runBackupTick(ctx context.Context) (*services.BackupArchiveInfo, bool, error) {
	svc := services.From(ctx)
	info, ran, err := svc.Backup.TickAndRunIfDue(ctx)
	if err != nil || !ran {
		return info, ran, err
	}
	if svc.Telegram.IsConfigured() {
		_ = svc.Telegram.SendDocument(ctx, info.Path, fmt.Sprintf("Backup Otomatis MBG Alastengah — %s", info.CreatedAt))
	}
	models.RecordActivity(ctx, nil, nil, nil, "backup.auto", fmt.Sprintf("Backup otomatis selesai: %s", info.Name))
	return info, true, nil
}

func (*BackupTick) Run(ctx context.Context, c *console.Console) error {
	info, ran, err := runBackupTick(ctx)
	if err != nil {
		return err
	}
	if !ran {
		c.Infof("Heartbeat cron tercatat (%s). Tidak ada backup jatuh tempo.", models.NowWIB(ctx).Format("15:04 WIB"))
		return nil
	}
	c.Successf("Backup otomatis berhasil: %s (%.1f KB)", info.Name, float64(info.SizeBytes)/1024)
	return nil
}

type BackupNow struct{}

func (*BackupNow) Name() string { return "mbg:backup-now" }
func (*BackupNow) Description() string {
	return "Jalankan backup database ZIP AES-256 manual dan kirim ke Telegram"
}

func (*BackupNow) Run(ctx context.Context, c *console.Console) error {
	svc := services.From(ctx)
	info, err := svc.Backup.RunBackup(ctx)
	if err != nil {
		return err
	}
	c.Successf("Backup dibuat: %s (%.1f KB, AES-256=%v)", info.Path, float64(info.SizeBytes)/1024, info.Encrypted)

	if svc.Telegram.IsConfigured() {
		if err := svc.Telegram.SendDocument(ctx, info.Path, fmt.Sprintf("Backup CLI MBG Alastengah — %s", info.CreatedAt)); err != nil {
			c.Warnf("Gagal mengirim ke Telegram: %v", err)
		} else {
			c.Infof("Arsip backup terkirim ke Telegram Admin.")
		}
	}
	models.RecordActivity(ctx, nil, nil, nil, "backup.cli", fmt.Sprintf("Backup CLI selesai: %s", info.Name))
	return nil
}

type TelegramSetup struct {
	url string
}

func (*TelegramSetup) Name() string { return "mbg:telegram-setup" }
func (*TelegramSetup) Description() string {
	return "Daftarkan webhook HTTPS, secret token, dan 10 perintah Bot Telegram Admin"
}

func (t *TelegramSetup) Flags(flags *flag.FlagSet) {
	flags.StringVar(&t.url, "url", "", "URL publik HTTPS aplikasi (contoh: https://posyandu.example.id)")
}

func (t *TelegramSetup) Run(ctx context.Context, c *console.Console) error {
	svc := services.From(ctx)
	baseURL := strings.TrimSpace(t.url)
	if baseURL == "" {
		baseURL = svc.Config.AppURL
	}
	if baseURL == "" {
		return fmt.Errorf("berikan flag --url=https://domain-anda atau isi APP_URL di .env")
	}
	if err := svc.Telegram.SetupWebhook(ctx, baseURL); err != nil {
		return err
	}
	c.Successf("Webhook dan 10 perintah Bot Telegram berhasil didaftarkan untuk %s.", baseURL)
	return nil
}

type MakeDeveloper struct {
	email    string
	password string
	name     string
}

func (*MakeDeveloper) Name() string { return "mbg:make-developer" }
func (*MakeDeveloper) Description() string {
	return "Buat atau perbarui akun dengan role = developer (minimal sandi 8 karakter)"
}

func (m *MakeDeveloper) Flags(flags *flag.FlagSet) {
	flags.StringVar(&m.email, "email", "", "Email akun developer")
	flags.StringVar(&m.password, "password", "", "Kata sandi akun developer (min. 8 karakter)")
	flags.StringVar(&m.name, "name", "Developer Sistem", "Nama tampilan developer")
}

func (m *MakeDeveloper) Run(ctx context.Context, c *console.Console) error {
	svc := services.From(ctx)
	email := strings.ToLower(strings.TrimSpace(m.email))
	if email == "" {
		email = strings.ToLower(strings.TrimSpace(svc.Config.DeveloperEmail))
	}
	password := m.password
	if password == "" {
		password = svc.Config.DeveloperPassword
	}
	name := strings.TrimSpace(m.name)
	if name == "" {
		name = "Developer Sistem"
	}

	if email == "" || !strings.Contains(email, "@") {
		return fmt.Errorf("email developer wajib diisi (--email=... atau DEVELOPER_EMAIL di .env)")
	}
	if len(password) < 8 || len(password) > 72 {
		return fmt.Errorf("kata sandi developer wajib minimal 8 karakter dan maksimal 72 karakter")
	}

	hashed, err := hash.Make(ctx, password)
	if err != nil {
		return err
	}

	existing, err := model.Query[models.User]().WhereEq("email", email).First(ctx)
	if err == nil {
		existing.Name = name
		existing.Password = hashed
		existing.Role = models.RoleDeveloper
		existing.DusunID = nil
		if err := model.Save(ctx, &existing); err != nil {
			return err
		}
		c.Successf("Akun developer %s diperbarui (ID=%d).", existing.Email, existing.ID)
		return nil
	}
	if !db.IsNotFound(err) {
		return err
	}

	u := models.User{
		Name:     name,
		Email:    email,
		Password: hashed,
		Role:     models.RoleDeveloper,
		DusunID:  nil,
	}
	if err := model.Create(ctx, &u); err != nil {
		return err
	}
	c.Successf("Akun developer %s berhasil dibuat (ID=%d).", u.Email, u.ID)
	return nil
}
