package services

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"app/models"
)

const DefaultMaintenanceMessage = "Aplikasi Posyandu Desa Alastengah sedang menjalani pembaruan singkat agar layanan makin stabil."

type MaintenanceState struct {
	Enabled   bool   `json:"enabled"`
	Message   string `json:"message"`
	ETA       string `json:"eta"`
	EnabledAt string `json:"enabled_at"`
	EnabledBy string `json:"enabled_by"`
}

type MaintenanceModeService struct {
	mu            sync.RWMutex
	path          string
	cachedState   MaintenanceState
	cachedModTime time.Time
	cachedSize    int64
	cachedLoaded  bool
	cachedMissing bool
}

func NewMaintenanceModeService(path string) *MaintenanceModeService {
	return &MaintenanceModeService{path: path}
}

func defaultMaintenanceState() MaintenanceState {
	return MaintenanceState{
		Enabled: false,
		Message: DefaultMaintenanceMessage,
	}
}

func (s *MaintenanceModeService) State() MaintenanceState {
	fi, statErr := os.Stat(s.path)

	s.mu.RLock()
	if statErr != nil {
		if s.cachedLoaded && s.cachedMissing {
			st := s.cachedState
			s.mu.RUnlock()
			return st
		}
	} else if s.cachedLoaded && !s.cachedMissing && fi.ModTime().Equal(s.cachedModTime) && fi.Size() == s.cachedSize {
		st := s.cachedState
		s.mu.RUnlock()
		return st
	}
	s.mu.RUnlock()

	s.mu.Lock()
	defer s.mu.Unlock()

	fi, statErr = os.Stat(s.path)
	if statErr != nil {
		st := defaultMaintenanceState()
		s.cachedState = st
		s.cachedMissing = true
		s.cachedLoaded = true
		return st
	}
	if s.cachedLoaded && !s.cachedMissing && fi.ModTime().Equal(s.cachedModTime) && fi.Size() == s.cachedSize {
		return s.cachedState
	}

	raw, err := os.ReadFile(s.path)
	if err != nil {
		return defaultMaintenanceState()
	}

	var st MaintenanceState
	if err := json.Unmarshal(raw, &st); err != nil {
		return defaultMaintenanceState()
	}
	if strings.TrimSpace(st.Message) == "" {
		st.Message = DefaultMaintenanceMessage
	}

	s.cachedState = st
	s.cachedModTime = fi.ModTime()
	s.cachedSize = fi.Size()
	s.cachedMissing = false
	s.cachedLoaded = true
	return st
}

func (s *MaintenanceModeService) IsEnabled() bool {
	return s.State().Enabled
}

func (s *MaintenanceModeService) Enable(ctx context.Context, message, eta, enabledBy string) (MaintenanceState, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	msg := strings.TrimSpace(message)
	if msg == "" {
		msg = DefaultMaintenanceMessage
	}
	eta = strings.TrimSpace(eta)
	by := strings.TrimSpace(enabledBy)
	if by == "" {
		by = "Developer Sistem"
	}

	now := models.NowWIB(ctx)
	st := MaintenanceState{
		Enabled:   true,
		Message:   msg,
		ETA:       eta,
		EnabledAt: now.Format("02/01/2006 15:04 WIB"),
		EnabledBy: by,
	}

	if err := s.writeLocked(st); err != nil {
		return st, err
	}
	return st, nil
}

func (s *MaintenanceModeService) Disable() (MaintenanceState, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	st := defaultMaintenanceState()
	if err := s.writeLocked(st); err != nil {
		return st, err
	}
	return st, nil
}

func (s *MaintenanceModeService) writeLocked(st MaintenanceState) error {
	dir := filepath.Dir(s.path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(st, "", "  ")
	if err != nil {
		return err
	}

	tmpFile, err := os.CreateTemp(dir, ".maintenance-*.tmp")
	if err != nil {
		return err
	}
	tmpPath := tmpFile.Name()
	if _, err := tmpFile.Write(data); err != nil {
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
	if err := os.Rename(tmpPath, s.path); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}

	if fi, err := os.Stat(s.path); err == nil {
		s.cachedState = st
		s.cachedModTime = fi.ModTime()
		s.cachedSize = fi.Size()
		s.cachedMissing = false
		s.cachedLoaded = true
	} else {
		s.cachedLoaded = false
	}
	return nil
}
