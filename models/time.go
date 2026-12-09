package models

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode"

	"go.laravel.com/date"
)

var wibLoc = mustLoadWIB()

func mustLoadWIB() *time.Location {
	loc, err := time.LoadLocation("Asia/Jakarta")
	if err != nil {
		return time.FixedZone("WIB", 7*60*60)
	}
	return loc
}

func WIBLocation() *time.Location {
	return wibLoc
}

func NowWIB(ctx context.Context) time.Time {
	return date.Now(ctx).In(wibLoc)
}

func TodayWIB(ctx context.Context) date.Date {
	return date.TodayIn(ctx, wibLoc)
}

func FormatTimestampISO(t *time.Time) string {
	if t == nil || t.IsZero() {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

func FormatWIB(t *time.Time) string {
	if t == nil || t.IsZero() {
		return "-"
	}
	return t.In(wibLoc).Format("02/01/2006 15:04 WIB")
}

func FormatDateIndo(d date.Date) string {
	if d.IsZero() {
		return "-"
	}
	months := [...]string{
		"", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
		"Juli", "Agustus", "September", "Oktober", "November", "Desember",
	}
	return fmt.Sprintf("%02d %s %04d", d.Day, months[d.Month], d.Year)
}

func DigitsOnly(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	for _, r := range s {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func IsDigits16(s string) bool {
	if len(s) != 16 {
		return false
	}
	for i := 0; i < 16; i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

func ExpectedDobSegmentFrom(dob date.Date, gender string) string {
	if dob.IsZero() {
		return ""
	}
	day := dob.Day
	if strings.ToUpper(strings.TrimSpace(gender)) == "P" {
		day += 40
	}
	return fmt.Sprintf("%02d%02d%02d", day, int(dob.Month), dob.Year%100)
}

func GenderFromNIK(nik string) string {
	if !IsDigits16(nik) {
		return ""
	}
	dd := int(nik[6]-'0')*10 + int(nik[7]-'0')
	if dd > 40 {
		return "P"
	}
	return "L"
}

func MaskName(name string) string {
	parts := strings.Fields(strings.TrimSpace(name))
	if len(parts) == 0 {
		return "***"
	}
	masked := make([]string, 0, len(parts))
	for _, word := range parts {
		runes := []rune(word)
		if len(runes) <= 1 {
			masked = append(masked, "*")
			continue
		}
		stars := max(2, len(runes)-1)
		masked = append(masked, string(unicode.ToUpper(runes[0]))+strings.Repeat("*", stars))
	}
	return strings.Join(masked, " ")
}

func MaskNIK(nik string) string {
	clean := DigitsOnly(nik)
	if len(clean) < 8 {
		return "••••••••••••••••"
	}
	return clean[:4] + "••••••••" + clean[len(clean)-4:]
}

func AgeMonths(dob, today date.Date) int {
	if dob.IsZero() || today.IsZero() {
		return 0
	}
	months := (today.Year-dob.Year)*12 + int(today.Month-dob.Month)
	if today.Day < dob.Day {
		months--
	}
	return months
}
