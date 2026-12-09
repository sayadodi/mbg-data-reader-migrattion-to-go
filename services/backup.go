package services

import (
	"bufio"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	yzip "github.com/yeka/zip"
	"go.laravel.com/db"

	"app/models"
)

type BackupSchedule struct {
	Enabled         bool   `json:"enabled"`
	Frequency       string `json:"frequency"` // "daily" | "weekly"
	Time            string `json:"time"`      // "HH:MM" WIB
	DayOfWeek       int    `json:"day_of_week"`
	LastAutoRunDate string `json:"last_auto_run_date"`
	LastTickAt      string `json:"last_tick_at"`
}

type BackupArchiveInfo struct {
	Name      string `json:"name"`
	Path      string `json:"path"`
	SizeBytes int64  `json:"size_bytes"`
	CreatedAt string `json:"created_at"`
	Encrypted bool   `json:"encrypted"`
}

type DatabaseBackupService struct {
	mu            sync.Mutex
	backupsDir    string
	schedulePath  string
	zipPassword   string
	retentionDays int
}

func NewDatabaseBackupService(privateDir, zipPassword string, retentionDays int) *DatabaseBackupService {
	if retentionDays <= 0 {
		retentionDays = 30
	}
	return &DatabaseBackupService{
		backupsDir:    filepath.Join(privateDir, "backups"),
		schedulePath:  filepath.Join(privateDir, "backup-schedule.json"),
		zipPassword:   zipPassword,
		retentionDays: retentionDays,
	}
}

func (s *DatabaseBackupService) LoadSchedule() BackupSchedule {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.loadScheduleLocked()
}

func (s *DatabaseBackupService) loadScheduleLocked() BackupSchedule {
	def := BackupSchedule{
		Enabled:   false,
		Frequency: "daily",
		Time:      "02:00",
		DayOfWeek: 0,
	}
	raw, err := os.ReadFile(s.schedulePath)
	if err != nil {
		return def
	}
	var st BackupSchedule
	if err := json.Unmarshal(raw, &st); err != nil {
		return def
	}
	if st.Frequency != "daily" && st.Frequency != "weekly" {
		st.Frequency = "daily"
	}
	if strings.TrimSpace(st.Time) == "" {
		st.Time = "02:00"
	}
	return st
}

func (s *DatabaseBackupService) SaveSchedule(st BackupSchedule) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.saveScheduleLocked(st)
}

func (s *DatabaseBackupService) saveScheduleLocked(st BackupSchedule) error {
	dir := filepath.Dir(s.schedulePath)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	raw, err := json.MarshalIndent(st, "", "  ")
	if err != nil {
		return err
	}
	tmpFile, err := os.CreateTemp(dir, ".schedule-*.tmp")
	if err != nil {
		return err
	}
	tmpPath := tmpFile.Name()
	if _, err := tmpFile.Write(raw); err != nil {
		_ = tmpFile.Close()
		_ = os.Remove(tmpPath)
		return err
	}
	if err := tmpFile.Chmod(0o600); err != nil {
		_ = tmpFile.Close()
		_ = os.Remove(tmpPath)
		return err
	}
	if err := tmpFile.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	if err := os.Rename(tmpPath, s.schedulePath); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	return nil
}

func (s *DatabaseBackupService) RecordTick(ctx context.Context) (BackupSchedule, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	st := s.loadScheduleLocked()
	st.LastTickAt = models.NowWIB(ctx).Format("02/01/2006 15:04 WIB")
	if err := s.saveScheduleLocked(st); err != nil {
		return st, err
	}
	return st, nil
}

func (s *DatabaseBackupService) TickAndRunIfDue(ctx context.Context) (*BackupArchiveInfo, bool, error) {
	now := models.NowWIB(ctx)
	st, err := s.RecordTick(ctx)
	if err != nil {
		return nil, false, err
	}
	if !st.Enabled {
		return nil, false, nil
	}

	todayStr := now.Format("2006-01-02")
	if st.LastAutoRunDate == todayStr {
		return nil, false, nil
	}
	if st.Frequency == "weekly" && int(now.Weekday()) != st.DayOfWeek {
		return nil, false, nil
	}

	curHHMM := now.Format("15:04")
	if curHHMM < st.Time {
		return nil, false, nil
	}

	info, err := s.RunBackup(ctx)
	if err != nil {
		return nil, false, err
	}

	s.mu.Lock()
	latest := s.loadScheduleLocked()
	latest.LastAutoRunDate = todayStr
	_ = s.saveScheduleLocked(latest)
	s.mu.Unlock()
	return &info, true, nil
}

func (s *DatabaseBackupService) ListArchives() ([]BackupArchiveInfo, int64) {
	entries, err := os.ReadDir(s.backupsDir)
	if err != nil {
		return nil, 0
	}

	out := make([]BackupArchiveInfo, 0, len(entries))
	var totalBytes int64
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(strings.ToLower(entry.Name()), ".zip") {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		totalBytes += info.Size()
		t := info.ModTime()
		out = append(out, BackupArchiveInfo{
			Name:      entry.Name(),
			Path:      filepath.Join(s.backupsDir, entry.Name()),
			SizeBytes: info.Size(),
			CreatedAt: t.In(models.WIBLocation()).Format("02/01/2006 15:04 WIB"),
			Encrypted: s.zipPassword != "",
		})
	}

	slices.SortFunc(out, func(a, b BackupArchiveInfo) int {
		return strings.Compare(b.Name, a.Name)
	})
	return out, totalBytes
}

func (s *DatabaseBackupService) RunBackup(ctx context.Context) (BackupArchiveInfo, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if err := os.MkdirAll(s.backupsDir, 0o755); err != nil {
		return BackupArchiveInfo{}, err
	}

	now := models.NowWIB(ctx)
	stamp := now.Format("2006-01-02_150405")
	baseName := fmt.Sprintf("mbg_alastengah_%s", stamp)
	zipName := baseName + ".zip"
	zipPath := filepath.Join(s.backupsDir, zipName)
	for seq := 1; ; seq++ {
		if _, err := os.Stat(zipPath); os.IsNotExist(err) {
			break
		}
		baseName = fmt.Sprintf("mbg_alastengah_%s_%d", stamp, seq)
		zipName = baseName + ".zip"
		zipPath = filepath.Join(s.backupsDir, zipName)
	}
	sqlName := baseName + ".sql"

	tmpFile, err := os.CreateTemp(s.backupsDir, ".backup-*.tmp")
	if err != nil {
		return BackupArchiveInfo{}, err
	}
	tmpPath := tmpFile.Name()
	cleanupTmp := func() {
		_ = tmpFile.Close()
		_ = os.Remove(tmpPath)
	}

	zw := yzip.NewWriter(tmpFile)
	var entryWriter io.Writer
	if s.zipPassword != "" {
		entryWriter, err = zw.Encrypt(sqlName, s.zipPassword, yzip.AES256Encryption)
	} else {
		entryWriter, err = zw.Create(sqlName)
	}
	if err != nil {
		_ = zw.Close()
		cleanupTmp()
		return BackupArchiveInfo{}, err
	}

	bw := bufio.NewWriterSize(entryWriter, 64*1024)
	if err := streamDatabaseSQL(ctx, now, bw); err != nil {
		_ = zw.Close()
		cleanupTmp()
		return BackupArchiveInfo{}, fmt.Errorf("backup: sql dump failed: %w", err)
	}
	if err := bw.Flush(); err != nil {
		_ = zw.Close()
		cleanupTmp()
		return BackupArchiveInfo{}, err
	}
	if err := zw.Close(); err != nil {
		cleanupTmp()
		return BackupArchiveInfo{}, err
	}
	if err := tmpFile.Chmod(0o600); err != nil {
		cleanupTmp()
		return BackupArchiveInfo{}, err
	}
	if err := tmpFile.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return BackupArchiveInfo{}, err
	}
	if err := os.Rename(tmpPath, zipPath); err != nil {
		_ = os.Remove(tmpPath)
		return BackupArchiveInfo{}, err
	}

	s.pruneOldBackupsLocked(now)

	fi, _ := os.Stat(zipPath)
	var size int64
	if fi != nil {
		size = fi.Size()
	}

	return BackupArchiveInfo{
		Name:      zipName,
		Path:      zipPath,
		SizeBytes: size,
		CreatedAt: now.Format("02/01/2006 15:04 WIB"),
		Encrypted: s.zipPassword != "",
	}, nil
}

func (s *DatabaseBackupService) pruneOldBackupsLocked(now time.Time) {
	cutoff := now.AddDate(0, 0, -s.retentionDays)
	entries, err := os.ReadDir(s.backupsDir)
	if err != nil {
		return
	}
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(strings.ToLower(entry.Name()), ".zip") {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		if info.ModTime().Before(cutoff) {
			_ = os.Remove(filepath.Join(s.backupsDir, entry.Name()))
		}
	}
}

func streamDatabaseSQL(ctx context.Context, now time.Time, w io.Writer) error {
	conn := db.From(ctx)
	dialect := conn.Dialect()

	writeStr := func(s string) error {
		_, err := io.WriteString(w, s)
		return err
	}

	if err := writeStr("-- MBG DataReader Posyandu Desa Alastengah SQL Backup\n"); err != nil {
		return err
	}
	if err := writeStr(fmt.Sprintf("-- Generated: %s\n", now.Format("2006-01-02 15:04:05 WIB"))); err != nil {
		return err
	}
	if err := writeStr(fmt.Sprintf("-- Dialect: %s\n\n", dialect)); err != nil {
		return err
	}

	tables := []string{
		"dusun",
		"kategori_penerima",
		"users",
		"penerima",
		"master_ibu",
		"kolom_dinamis",
		"nilai_kolom_dinamis",
		"activity_logs",
	}

	if dialect == db.MySQL || dialect == db.MariaDB {
		if err := writeStr("SET FOREIGN_KEY_CHECKS=0;\n\n"); err != nil {
			return err
		}
	}

	for _, tbl := range tables {
		if ddl, err := fetchTableDDL(ctx, conn, dialect, tbl); err == nil && ddl != "" {
			if err := writeStr(ddl); err != nil {
				return err
			}
			if !strings.HasSuffix(strings.TrimSpace(ddl), ";") {
				if err := writeStr(";"); err != nil {
					return err
				}
			}
			if err := writeStr("\n\n"); err != nil {
				return err
			}
		}

		rows, err := conn.QueryContext(ctx, fmt.Sprintf("SELECT * FROM %s", quoteIdent(dialect, tbl)))
		if err != nil {
			return fmt.Errorf("table %s query: %w", tbl, err)
		}
		cols, err := rows.Columns()
		if err != nil {
			rows.Close()
			return fmt.Errorf("table %s columns: %w", tbl, err)
		}

		quotedCols := make([]string, len(cols))
		for i, c := range cols {
			quotedCols[i] = quoteIdent(dialect, c)
		}
		colList := strings.Join(quotedCols, ", ")

		batch := make([]string, 0, 100)
		flushBatch := func() error {
			if len(batch) == 0 {
				return nil
			}
			err := writeStr(fmt.Sprintf("INSERT INTO %s (%s) VALUES\n  %s;\n",
				quoteIdent(dialect, tbl), colList, strings.Join(batch, ",\n  ")))
			batch = batch[:0]
			return err
		}

		rawVals := make([]any, len(cols))
		ptrs := make([]any, len(cols))
		for i := range rawVals {
			ptrs[i] = &rawVals[i]
		}

		for rows.Next() {
			if err := rows.Scan(ptrs...); err != nil {
				rows.Close()
				return fmt.Errorf("table %s scan: %w", tbl, err)
			}
			formatted := make([]string, len(cols))
			for i, v := range rawVals {
				formatted[i] = sqlLiteral(dialect, v)
			}
			batch = append(batch, "("+strings.Join(formatted, ", ")+")")
			if len(batch) >= 100 {
				if err := flushBatch(); err != nil {
					rows.Close()
					return err
				}
			}
		}
		if err := rows.Err(); err != nil {
			rows.Close()
			return fmt.Errorf("table %s rows: %w", tbl, err)
		}
		rows.Close()
		if err := flushBatch(); err != nil {
			return err
		}
		if err := writeStr("\n"); err != nil {
			return err
		}
	}

	if dialect == db.MySQL || dialect == db.MariaDB {
		if err := writeStr("SET FOREIGN_KEY_CHECKS=1;\n"); err != nil {
			return err
		}
	}

	return nil
}

func fetchTableDDL(ctx context.Context, conn *db.DB, dialect db.Dialect, tbl string) (string, error) {
	switch dialect {
	case db.MySQL, db.MariaDB:
		var name, ddl string
		if err := conn.QueryRowContext(ctx, fmt.Sprintf("SHOW CREATE TABLE `%s`", tbl)).Scan(&name, &ddl); err != nil {
			return "", err
		}
		return ddl, nil
	case db.SQLite:
		var ddl sql.NullString
		if err := conn.QueryRowContext(ctx, "SELECT sql FROM sqlite_master WHERE type='table' AND name=?", tbl).Scan(&ddl); err != nil {
			return "", err
		}
		return ddl.String, nil
	default:
		return "", nil
	}
}

func quoteIdent(dialect db.Dialect, name string) string {
	if dialect == db.MySQL || dialect == db.MariaDB {
		return "`" + name + "`"
	}
	return `"` + name + `"`
}

func sqlLiteral(dialect db.Dialect, v any) string {
	if v == nil {
		return "NULL"
	}
	switch x := v.(type) {
	case []byte:
		return "'" + escapeSQLString(dialect, string(x)) + "'"
	case string:
		return "'" + escapeSQLString(dialect, x) + "'"
	case time.Time:
		return "'" + x.UTC().Format("2006-01-02 15:04:05") + "'"
	case bool:
		if x {
			return "1"
		}
		return "0"
	case int64, int32, int, uint64, float64, float32:
		return fmt.Sprintf("%v", x)
	default:
		return "'" + escapeSQLString(dialect, fmt.Sprintf("%v", x)) + "'"
	}
}

func escapeSQLString(dialect db.Dialect, s string) string {
	if dialect == db.MySQL || dialect == db.MariaDB {
		s = strings.ReplaceAll(s, `\`, `\\`)
		s = strings.ReplaceAll(s, `'`, `''`)
		s = strings.ReplaceAll(s, "\n", `\n`)
		s = strings.ReplaceAll(s, "\r", `\r`)
		s = strings.ReplaceAll(s, "\x00", `\0`)
		return s
	}
	return strings.ReplaceAll(s, `'`, `''`)
}
