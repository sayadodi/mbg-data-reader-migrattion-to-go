package mbg

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"os"
	"strings"
	"sync"

	"go.laravel.com/config"
	"go.laravel.com/web"

	"app/models"
)

// RoutePaths holds deterministically randomized, opaque URL paths for all
// authentication and operational panel routes, derived via HMAC-SHA256 from
// APP_KEY (+ optional APP_ROUTE_SALT). Public portal routes stay human-friendly.
type RoutePaths struct {
	Prefix string

	Login     string
	Logout    string
	KeepAlive string

	Dashboard string

	PenerimaBase   string
	KategoriSlugs  map[string]string
	SlugToKategori map[string]string

	MasterIbu       string
	MasterIbuFilter string
	MasterIbuSearch string
	MasterIbuSync   string

	Import           string
	ImportFilter     string
	ImportTemplate04 string

	Export       string
	ExportFilter string
	ExportExcel  string
	ExportPDF    string

	Dusun string
	Kolom string

	Pengaturan         string
	PengaturanProfil   string
	PengaturanPassword string
	PengaturanUsers    string

	DevMonitor      string
	DevToggleAccess string
	DevMaintenance  string
	DevBackup       string
	DevOptimize     string
	DevTestAlert    string
	DevClearLogs    string
}

var routeCache sync.Map // map[string]RoutePaths

func Paths(cfg *config.Config) RoutePaths {
	appKey := ""
	if cfg != nil {
		appKey = strings.TrimSpace(cfg.App.Key)
	}
	salt := strings.TrimSpace(os.Getenv("APP_ROUTE_SALT"))
	secret := appKey + "|" + salt
	if secret == "|" {
		secret = "mbg-default-route-seed"
	}

	if cached, ok := routeCache.Load(secret); ok {
		return cached.(RoutePaths)
	}

	prefix := "/" + opaqueToken(secret, "root-prefix", 4)
	seg := func(name string) string {
		return prefix + "/" + opaqueToken(secret, "route:"+name, 8)
	}

	penerimaBase := seg("penerima")
	katSlugs := map[string]string{
		models.KategoriBumil:  opaqueToken(secret, "kat:"+models.KategoriBumil, 8),
		models.KategoriBusui:  opaqueToken(secret, "kat:"+models.KategoriBusui, 8),
		models.KategoriBatita: opaqueToken(secret, "kat:"+models.KategoriBatita, 8),
		models.KategoriBalita: opaqueToken(secret, "kat:"+models.KategoriBalita, 8),
	}
	slugToKat := make(map[string]string, len(katSlugs))
	for k, s := range katSlugs {
		slugToKat[s] = k
	}

	masterIbu := seg("master-ibu")
	imp := seg("import")
	exp := seg("export")
	pengaturan := seg("pengaturan")
	devMon := seg("dev-monitor")

	p := RoutePaths{
		Prefix: prefix,

		Login:     seg("login"),
		Logout:    seg("logout"),
		KeepAlive: seg("keep-alive"),

		Dashboard: seg("dashboard"),

		PenerimaBase:   penerimaBase,
		KategoriSlugs:  katSlugs,
		SlugToKategori: slugToKat,

		MasterIbu:       masterIbu,
		MasterIbuFilter: masterIbu + "/q",
		MasterIbuSearch: masterIbu + "/s",
		MasterIbuSync:   masterIbu + "/y",

		Import:           imp,
		ImportFilter:     imp + "/q",
		ImportTemplate04: imp + "/t",

		Export:       exp,
		ExportFilter: exp + "/q",
		ExportExcel:  exp + "/x",
		ExportPDF:    exp + "/p",

		Dusun: seg("dusun"),
		Kolom: seg("kolom"),

		Pengaturan:         pengaturan,
		PengaturanProfil:   pengaturan + "/p",
		PengaturanPassword: pengaturan + "/k",
		PengaturanUsers:    pengaturan + "/u",

		DevMonitor:      devMon,
		DevToggleAccess: devMon + "/a",
		DevMaintenance:  devMon + "/m",
		DevBackup:       devMon + "/b",
		DevOptimize:     devMon + "/o",
		DevTestAlert:    devMon + "/t",
		DevClearLogs:    devMon + "/c",
	}

	routeCache.Store(secret, p)
	return p
}

func PathsFrom(r *web.Request) RoutePaths {
	if r == nil {
		return Paths(nil)
	}
	return Paths(config.From(r))
}

func (p RoutePaths) PenerimaURL(kode string) string {
	slug, ok := p.KategoriSlugs[kode]
	if !ok {
		return p.Dashboard
	}
	return p.PenerimaBase + "/" + slug
}

func (p RoutePaths) PenerimaFilterURL(kode string) string {
	return p.PenerimaURL(kode) + "/q"
}

func (p RoutePaths) PenerimaTemplateURL(kode string) string {
	return p.PenerimaURL(kode) + "/t"
}

func (p RoutePaths) PenerimaImportURL(kode string) string {
	return p.PenerimaURL(kode) + "/i"
}

func (p RoutePaths) ResolveKategori(raw string) (string, bool) {
	kode, ok := p.SlugToKategori[strings.TrimSpace(raw)]
	return kode, ok
}

// ClientRoutes returns the minimal route map safe to expose to the frontend.
// Guests only receive the login entry URL; developer monitor routes are only
// included for authenticated developer accounts.
func (p RoutePaths) ClientRoutes(user *models.User) map[string]any {
	if user == nil {
		return map[string]any{
			"login": p.Login,
		}
	}

	penerimaMap := map[string]string{
		models.KategoriBumil:  p.PenerimaURL(models.KategoriBumil),
		models.KategoriBusui:  p.PenerimaURL(models.KategoriBusui),
		models.KategoriBatita: p.PenerimaURL(models.KategoriBatita),
		models.KategoriBalita: p.PenerimaURL(models.KategoriBalita),
	}
	penerimaFilterMap := map[string]string{
		models.KategoriBumil:  p.PenerimaFilterURL(models.KategoriBumil),
		models.KategoriBusui:  p.PenerimaFilterURL(models.KategoriBusui),
		models.KategoriBatita: p.PenerimaFilterURL(models.KategoriBatita),
		models.KategoriBalita: p.PenerimaFilterURL(models.KategoriBalita),
	}
	penerimaTemplateMap := map[string]string{
		models.KategoriBumil:  p.PenerimaTemplateURL(models.KategoriBumil),
		models.KategoriBusui:  p.PenerimaTemplateURL(models.KategoriBusui),
		models.KategoriBatita: p.PenerimaTemplateURL(models.KategoriBatita),
		models.KategoriBalita: p.PenerimaTemplateURL(models.KategoriBalita),
	}

	out := map[string]any{
		"login":              p.Login,
		"logout":             p.Logout,
		"keepAlive":          p.KeepAlive,
		"dashboard":          p.Dashboard,
		"penerima":           penerimaMap,
		"penerimaFilter":     penerimaFilterMap,
		"penerimaTemplate":   penerimaTemplateMap,
		"masterIbu":          p.MasterIbu,
		"masterIbuFilter":    p.MasterIbuFilter,
		"masterIbuSearch":    p.MasterIbuSearch,
		"masterIbuSync":      p.MasterIbuSync,
		"import":             p.Import,
		"importFilter":       p.ImportFilter,
		"importTemplate04":   p.ImportTemplate04,
		"export":             p.Export,
		"exportFilter":       p.ExportFilter,
		"exportExcel":        p.ExportExcel,
		"exportPdf":          p.ExportPDF,
		"dusun":              p.Dusun,
		"kolom":              p.Kolom,
		"pengaturan":         p.Pengaturan,
		"pengaturanProfil":   p.PengaturanProfil,
		"pengaturanPassword": p.PengaturanPassword,
		"pengaturanUsers":    p.PengaturanUsers,
	}

	if user.IsDeveloper() {
		out["devMonitor"] = p.DevMonitor
		out["devToggleAccess"] = p.DevToggleAccess
		out["devMaintenance"] = p.DevMaintenance
		out["devBackup"] = p.DevBackup
		out["devOptimize"] = p.DevOptimize
		out["devTestAlert"] = p.DevTestAlert
		out["devClearLogs"] = p.DevClearLogs
	}

	return out
}

func opaqueToken(secret, label string, length int) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(label))
	sum := hex.EncodeToString(mac.Sum(nil))
	if length > len(sum) {
		length = len(sum)
	}
	return sum[:length]
}
