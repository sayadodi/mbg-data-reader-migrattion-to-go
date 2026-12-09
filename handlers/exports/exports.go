package exports

import (
	"bytes"
	"fmt"
	"html"
	"slices"
	"strings"

	"go.laravel.com/date"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/mbg"
	"app/models"
	"app/services"
)

type ExportQuery struct {
	DusunID    int64  `json:"dusun_id"`
	KategoriID int64  `json:"kategori_id"`
	Format     string `json:"format"`
}

const exportFilterSessionKey = "mbg_flt_export"

func Filter(r *web.Request) *web.Response {
	q, err := r.Bind[ExportQuery]()
	if err != nil {
		return web.Fail(err)
	}
	if r.HasSession() {
		r.Session().Put(exportFilterSessionKey, q)
	}
	return web.Redirect(mbg.PathsFrom(r).Export)
}

func resolveExportParams(r *web.Request) ExportQuery {
	q, _ := r.Bind[ExportQuery]()
	if q.DusunID <= 0 && r.HasSession() {
		if saved, ok := r.Session().Value[ExportQuery](exportFilterSessionKey); ok {
			if q.DusunID <= 0 {
				q.DusunID = saved.DusunID
			}
			if q.KategoriID <= 0 {
				q.KategoriID = saved.KategoriID
			}
		}
	}
	return q
}

func Index(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	var q ExportQuery
	if r.HasSession() {
		if saved, ok := r.Session().Value[ExportQuery](exportFilterSessionKey); ok {
			q = saved
		}
	}

	dusunScope := user.EffectiveDusunID()
	dusuns, err := actions.ScopedDusuns(r, dusunScope)
	if err != nil {
		return web.Fail(err)
	}

	selectedDusun := q.DusunID
	if dusunScope != nil {
		selectedDusun = *dusunScope
	} else if selectedDusun <= 0 && len(dusuns) > 0 {
		selectedDusun = dusuns[0].ID
	}

	kategoris, summaries, totals, err := actions.DusunValidationSummary(r, selectedDusun)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Export/Index", inertia.Props{
		"dusuns":         dusuns,
		"kategoris":      kategoris,
		"selectedDusun":  selectedDusun,
		"selectedKatID":  q.KategoriID,
		"validationRows": summaries,
		"totals":         totals,
	})
}

func Excel(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	q := resolveExportParams(r)

	dusunID := q.DusunID
	if scope := user.EffectiveDusunID(); scope != nil {
		dusunID = *scope
	}
	if dusunID <= 0 {
		return web.Back().With("error", "Pilih 1 wilayah dusun sebelum mengekspor data.")
	}

	dusun, err := model.Find[models.Dusun](r, dusunID)
	if err != nil {
		return web.Fail(err)
	}

	kategoris, _, err := actions.KategoriMaps(r)
	if err != nil {
		return web.Fail(err)
	}
	katByID := make(map[int64]models.KategoriPenerima, len(kategoris))
	for _, k := range kategoris {
		katByID[k.ID] = k
	}

	filterKatKode := ""
	if q.KategoriID > 0 {
		k, ok := katByID[q.KategoriID]
		if !ok {
			return web.Back().With("error", "Kategori ekspor tidak ditemukan.")
		}
		filterKatKode = k.Kode
	}

	pq := model.Query[models.Penerima]().WhereEq("dusun_id", dusun.ID)
	if q.KategoriID > 0 {
		pq = pq.WhereEq("kategori_id", q.KategoriID)
	}
	recs, err := pq.OrderBy("kategori_id").OrderBy("nama").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	allKoloms, err := model.Query[models.KolomDinamis]().OrderBy("urutan").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	today := models.TodayWIB(r)
	tanggalIndo := models.FormatDateIndo(today)
	printedAt := models.NowWIB(r).Format("02/01/2006 15:04 WIB")
	fileName := fmt.Sprintf("Laporan Penerima MBG Posyandu Desa Alastengah - %s - %s.xlsx", dusun.Nama, tanggalIndo)

	format := strings.ToLower(strings.TrimSpace(q.Format))
	if format == "laporan" {
		kolomsByKat := make(map[string][]models.KolomDinamis, len(kategoris))
		for _, k := range kategoris {
			for _, col := range allKoloms {
				if col.KategoriID == nil || *col.KategoriID == k.ID {
					kolomsByKat[k.Kode] = append(kolomsByKat[k.Kode], col)
				}
			}
		}

		// Batch-load nilai_kolom in chunks of 500 IDs (safe for SQLite/MySQL placeholder limits).
		nilaiByPenerima := make(map[int64]map[int64]string, len(recs))
		if len(allKoloms) > 0 && len(recs) > 0 {
			ids := make([]int64, len(recs))
			for i := range recs {
				ids[i] = recs[i].ID
			}
			for chunk := range slices.Chunk(ids, 500) {
				nvs, err := model.Query[models.NilaiKolomDinamis]().WhereIn("penerima_id", chunk).Get(r)
				if err != nil {
					return web.Fail(err)
				}
				for _, nv := range nvs {
					if nv.Nilai == nil {
						continue
					}
					mm := nilaiByPenerima[nv.PenerimaID]
					if mm == nil {
						mm = make(map[int64]string)
						nilaiByPenerima[nv.PenerimaID] = mm
					}
					mm[nv.KolomID] = *nv.Nilai
				}
			}
		}

		lRows := make([]services.LaporanRow, 0, len(recs))
		for _, p := range recs {
			kat := katByID[p.KategoriID]
			nvMap := nilaiByPenerima[p.ID]
			if nvMap == nil {
				nvMap = map[int64]string{}
			}
			lRows = append(lRows, services.LaporanRow{
				Penerima:     p,
				KategoriKode: kat.Kode,
				KategoriNama: kat.Nama,
				DusunNama:    dusun.Nama,
				NilaiKolom:   nvMap,
			})
		}

		data, err := services.ExportLaporanXLSX(dusun.Nama, filterKatKode, lRows, kolomsByKat, printedAt)
		if err != nil {
			return web.Fail(err)
		}

		models.RecordActivity(r, user, &dusun.ID, &dusun.Nama, "export.excel_laporan", fmt.Sprintf("Ekspor Excel Laporan %s (%d baris)", dusun.Nama, len(recs)))
		return web.Attachment(fileName, bytes.NewReader(data)).
			WithHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	}

	// Default: Excel Utama template-04 XML binary patch — load dynamic HPHT ONLY for bumil rows missing HPHT.
	hphtKolomIDs := make([]int64, 0, 2)
	for _, k := range allKoloms {
		if k.IsHPHT() {
			hphtKolomIDs = append(hphtKolomIDs, k.ID)
		}
	}

	hphtFallbackByPenerima := make(map[int64]*date.Date)
	if len(hphtKolomIDs) > 0 {
		needIDs := make([]int64, 0)
		for i := range recs {
			p := &recs[i]
			if katByID[p.KategoriID].Kode == models.KategoriBumil && (p.HPHT == nil || p.HPHT.IsZero()) {
				needIDs = append(needIDs, p.ID)
			}
		}
		for chunk := range slices.Chunk(needIDs, 500) {
			nvs, err := model.Query[models.NilaiKolomDinamis]().
				WhereIn("penerima_id", chunk).
				WhereIn("kolom_id", hphtKolomIDs).
				Get(r)
			if err != nil {
				return web.Fail(err)
			}
			for _, nv := range nvs {
				if nv.Nilai == nil || hphtFallbackByPenerima[nv.PenerimaID] != nil {
					continue
				}
				if d, ok := services.ParseFlexibleDate(*nv.Nilai); ok {
					dd := d
					hphtFallbackByPenerima[nv.PenerimaID] = &dd
				}
			}
		}
	}

	tRows := make([]services.Template04Row, 0, len(recs))
	for _, p := range recs {
		kode := katByID[p.KategoriID].Kode
		tRows = append(tRows, services.Template04Row{
			Penerima:     p,
			KategoriKode: kode,
			HPHTFallback: hphtFallbackByPenerima[p.ID],
		})
	}

	data, err := services.ExportTemplate04XLSX(tRows)
	if err != nil {
		return web.Fail(err)
	}

	models.RecordActivity(r, user, &dusun.ID, &dusun.Nama, "export.excel_template04", fmt.Sprintf("Ekspor Excel template-04 %s (%d baris)", dusun.Nama, len(recs)))
	return web.Attachment(fileName, bytes.NewReader(data)).
		WithHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
}

func PDF(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	q := resolveExportParams(r)

	dusunID := q.DusunID
	if scope := user.EffectiveDusunID(); scope != nil {
		dusunID = *scope
	}
	if dusunID <= 0 {
		return web.Back().With("error", "Pilih 1 wilayah dusun sebelum mencetak PDF.")
	}

	dusun, err := model.Find[models.Dusun](r, dusunID)
	if err != nil {
		return web.Fail(err)
	}

	_, katKodeByID, err := actions.KategoriMaps(r)
	if err != nil {
		return web.Fail(err)
	}

	pq := model.Query[models.Penerima]().WhereEq("dusun_id", dusun.ID)
	if q.KategoriID > 0 {
		pq = pq.WhereEq("kategori_id", q.KategoriID)
	}
	recs, err := pq.OrderBy("kategori_id").OrderBy("nama").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	grouped := map[string][]models.Penerima{
		models.KategoriBumil:  {},
		models.KategoriBusui:  {},
		models.KategoriBatita: {},
		models.KategoriBalita: {},
	}
	for _, p := range recs {
		if kode := katKodeByID[p.KategoriID]; kode != "" {
			grouped[kode] = append(grouped[kode], p)
		}
	}

	today := models.TodayWIB(r)
	tanggalIndo := models.FormatDateIndo(today)
	printedAt := models.NowWIB(r).Format("02/01/2006 15:04 WIB")

	doc := renderPrintPDFHTML(dusun.Nama, user.Name, tanggalIndo, printedAt, grouped, len(recs))
	models.RecordActivity(r, user, &dusun.ID, &dusun.Nama, "export.pdf", fmt.Sprintf("Cetak PDF %s (%d baris)", dusun.Nama, len(recs)))

	return web.HTML(doc)
}

func renderPrintPDFHTML(dusunNama, officerName, tanggalIndo, printedAt string, grouped map[string][]models.Penerima, total int) string {
	var b strings.Builder
	b.WriteString(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">`)
	b.WriteString(fmt.Sprintf(`<title>Laporan Penerima MBG Posyandu Desa Alastengah - %s - %s</title>`, html.EscapeString(dusunNama), html.EscapeString(tanggalIndo)))
	b.WriteString(`<style>
@page { size: A4 landscape; margin: 14mm 12mm; }
body { font-family: 'Inter', Arial, sans-serif; color: #111; background: #fff; font-size: 11px; line-height: 1.4; margin: 0; padding: 16px; }
.toolbar { display: flex; justify-content: space-between; align-items: center; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; margin-bottom: 16px; }
.toolbar button { background: #059669; color: #fff; border: 0; border-radius: 6px; padding: 7px 14px; font-weight: 700; cursor: pointer; font-size: 12px; }
.kop { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 14px; }
.kop img { width: 56px; height: 56px; filter: grayscale(100%); }
.kop h1 { margin: 0; font-size: 15px; text-transform: uppercase; letter-spacing: 0.03em; }
.kop p { margin: 2px 0 0; font-size: 11px; color: #444; }
.summary-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 14px; }
.summary-box { border: 1px solid #333; padding: 6px 8px; text-align: center; }
.summary-box .lbl { font-size: 9.5px; text-transform: uppercase; color: #444; }
.summary-box .val { font-size: 15px; font-weight: 700; }
h2.sec { font-size: 12px; margin: 14px 0 6px; padding: 4px 8px; background: #e5e7eb; border-left: 3px solid #111; }
table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10px; }
th, td { border: 1px solid #444; padding: 4px 6px; text-align: left; }
th { background: #f3f4f6; font-weight: 700; }
.mono { font-family: monospace; }
.sign-wrap { display: flex; justify-content: flex-end; margin-top: 22px; page-break-inside: avoid; }
.sign-box { width: 240px; text-align: center; }
.sign-space { height: 56px; }
@media print { body { padding: 0; } .toolbar { display: none !important; } }
</style></head><body>`)

	b.WriteString(`<div class="toolbar"><span><strong>Pratinjau Cetak PDF A4 Landscape</strong> — Struktur template-04 Posyandu Desa Alastengah</span><button onclick="window.print()">Cetak / Simpan PDF</button></div>`)

	b.WriteString(`<div class="kop"><img src="/assets/brand/logo-emblem.png" alt="Logo Posyandu"><div>`)
	b.WriteString(`<h1>Posyandu Desa Alastengah — Laporan Penerima Manfaat MBG</h1>`)
	b.WriteString(fmt.Sprintf(`<p>Wilayah: <strong>%s</strong> &bull; Tanggal Laporan: %s &bull; Dicetak: %s</p>`,
		html.EscapeString(dusunNama), html.EscapeString(tanggalIndo), html.EscapeString(printedAt)))
	b.WriteString(`</div></div>`)

	b.WriteString(`<div class="summary-grid">`)
	b.WriteString(fmt.Sprintf(`<div class="summary-box"><div class="lbl">Ibu Hamil</div><div class="val">%d</div></div>`, len(grouped[models.KategoriBumil])))
	b.WriteString(fmt.Sprintf(`<div class="summary-box"><div class="lbl">Ibu Menyusui</div><div class="val">%d</div></div>`, len(grouped[models.KategoriBusui])))
	b.WriteString(fmt.Sprintf(`<div class="summary-box"><div class="lbl">Batita</div><div class="val">%d</div></div>`, len(grouped[models.KategoriBatita])))
	b.WriteString(fmt.Sprintf(`<div class="summary-box"><div class="lbl">Balita</div><div class="val">%d</div></div>`, len(grouped[models.KategoriBalita])))
	b.WriteString(fmt.Sprintf(`<div class="summary-box"><div class="lbl">Total Penerima</div><div class="val">%d</div></div>`, total))
	b.WriteString(`</div>`)

	sections := []struct {
		kode  string
		title string
	}{
		{models.KategoriBumil, "1. Ibu Hamil (POS - Ibu Hamil)"},
		{models.KategoriBusui, "2. Ibu Menyusui (POS - Ibu Menyusui)"},
		{models.KategoriBatita, "3. Batita (POS - Balita)"},
		{models.KategoriBalita, "4. Balita (POS - Balita)"},
	}

	for _, sec := range sections {
		rows := grouped[sec.kode]
		if len(rows) == 0 {
			continue
		}
		b.WriteString(fmt.Sprintf(`<h2 class="sec">%s — %d Penerima</h2>`, html.EscapeString(sec.title), len(rows)))
		b.WriteString(`<table><thead><tr><th>No</th><th>Nama Lengkap</th><th>NIK</th><th>Tgl Lahir</th><th>JK</th>`)
		switch sec.kode {
		case models.KategoriBumil:
			b.WriteString(`<th>HPHT</th><th>LILA</th>`)
		case models.KategoriBusui:
			b.WriteString(`<th>Nama Anak</th><th>NIK Anak</th><th>Tgl Lahir Anak</th>`)
		case models.KategoriBatita, models.KategoriBalita:
			b.WriteString(`<th>Nama Ibu</th><th>NIK Ibu</th>`)
		}
		b.WriteString(`</tr></thead><tbody>`)

		for i, p := range rows {
			b.WriteString(fmt.Sprintf(`<tr><td>%d</td><td>%s</td><td class="mono">%s</td><td>%s</td><td>%s</td>`,
				i+1, html.EscapeString(p.Nama), html.EscapeString(p.NIK), html.EscapeString(p.TanggalLahir.Format("02/01/2006")), html.EscapeString(p.JenisKelamin)))
			switch sec.kode {
			case models.KategoriBumil:
				hpht := "-"
				if p.HPHT != nil && !p.HPHT.IsZero() {
					hpht = p.HPHT.Format("02/01/2006")
				}
				lila := "-"
				if p.Lila != nil && *p.Lila != "" {
					lila = *p.Lila
				}
				b.WriteString(fmt.Sprintf(`<td>%s</td><td>%s</td>`, html.EscapeString(hpht), html.EscapeString(lila)))
			case models.KategoriBusui:
				na, nika, da := "-", "-", "-"
				if p.NamaAnak != nil && *p.NamaAnak != "" {
					na = *p.NamaAnak
				}
				if p.NIKAnak != nil && *p.NIKAnak != "" {
					nika = *p.NIKAnak
				}
				if p.TanggalLahirAnak != nil && !p.TanggalLahirAnak.IsZero() {
					da = p.TanggalLahirAnak.Format("02/01/2006")
				}
				b.WriteString(fmt.Sprintf(`<td>%s</td><td class="mono">%s</td><td>%s</td>`, html.EscapeString(na), html.EscapeString(nika), html.EscapeString(da)))
			case models.KategoriBatita, models.KategoriBalita:
				ni, niki := "-", "-"
				if p.NamaIbu != nil && *p.NamaIbu != "" {
					ni = *p.NamaIbu
				}
				if p.NIKIbu != nil && *p.NIKIbu != "" {
					niki = *p.NIKIbu
				}
				b.WriteString(fmt.Sprintf(`<td>%s</td><td class="mono">%s</td>`, html.EscapeString(ni), html.EscapeString(niki)))
			}
			b.WriteString(`</tr>`)
		}
		b.WriteString(`</tbody></table>`)
	}

	b.WriteString(fmt.Sprintf(`<div class="sign-wrap"><div class="sign-box"><div>Alastengah, %s</div><div>Petugas Posyandu %s</div><div class="sign-space"></div><div><strong>%s</strong></div></div></div>`,
		html.EscapeString(tanggalIndo), html.EscapeString(dusunNama), html.EscapeString(officerName)))
	b.WriteString(`</body></html>`)
	return b.String()
}
