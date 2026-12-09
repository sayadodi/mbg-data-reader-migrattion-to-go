package commands

import (
	"context"

	"go.laravel.com/schedule"
)

func Schedule(ctx context.Context, s *schedule.Schedule) {
	s.Call("mbg:backup-tick", func(ctx context.Context) error {
		_, _, err := runBackupTick(ctx)
		return err
	}).EveryFiveMinutes().WithoutOverlapping()
}
