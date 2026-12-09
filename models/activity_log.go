package models

import (
	"context"
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
)

type ActivityLog struct {
	ID        int64      `json:"id"`
	UserID    *int64     `json:"user_id"`
	UserName  string     `json:"user_name"`
	UserRole  string     `json:"user_role"`
	DusunID   *int64     `json:"dusun_id"`
	DusunNama *string    `json:"dusun_nama"`
	Action    string     `json:"action"`
	Summary   string     `json:"summary"`
	CreatedAt *time.Time `json:"created_at"`
}

func (ActivityLog) TableName() string {
	return "activity_logs"
}

func RecordActivity(ctx context.Context, user *User, dusunID *int64, dusunNama *string, action, summary string) {
	action = TruncateRunes(strings.TrimSpace(action), 50)
	summary = TruncateRunes(strings.TrimSpace(summary), 255)

	now := date.Now(ctx).UTC()
	entry := ActivityLog{
		UserName:  "Sistem",
		UserRole:  "system",
		DusunID:   dusunID,
		DusunNama: dusunNama,
		Action:    action,
		Summary:   summary,
		CreatedAt: &now,
	}
	if user != nil {
		uid := user.ID
		entry.UserID = &uid
		entry.UserName = TruncateRunes(user.Name, 120)
		entry.UserRole = user.Role
		if entry.DusunID == nil && user.DusunID != nil {
			did := *user.DusunID
			entry.DusunID = &did
		}
		if entry.DusunNama == nil && user.Dusun != nil {
			dn := user.Dusun.Nama
			entry.DusunNama = &dn
		}
	}

	if err := model.Create(ctx, &entry); err != nil {
		return
	}

	// Prune periodically (every 50 writes) using O(1) offset lookup instead of COUNT(*) on every write.
	if entry.ID%50 != 0 {
		return
	}
	cutoffs, err := db.Select[int64](ctx, "select id from activity_logs order by id desc limit 1 offset 499")
	if err != nil || len(cutoffs) == 0 {
		return
	}
	_, _ = db.Exec(ctx, "delete from activity_logs where id < ?", cutoffs[0])
}
