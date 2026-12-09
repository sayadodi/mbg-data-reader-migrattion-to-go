package services

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/xml"
	"fmt"
	"io"
	"math"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/xuri/excelize/v2"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/actions"
	"app/models"
)

type Template04Row struct {
	Penerima     models.Penerima
	KategoriKode string
	HPHTFallback *date.Date
}

type LaporanRow struct {
	Penerima     models.Penerima
	KategoriKode string
	KategoriNama string
	DusunNama    string
	NilaiKolom   map[int64]string
}

type ImportSummary struct {
	Format            string   `json:"format"`
	Created           int      `json:"created"`
	Updated           int      `json:"updated"`
	Skipped           int      `json:"skipped"`
	SkippedOtherDusun int      `json:"skipped_other_dusun"`
	UnknownColumns    []string `json:"unknown_columns,omitempty"`
	NeedsConfirm      bool     `json:"needs_confirm"`
	Errors            []string `json:"errors,omitempty"`
}

func ExcelSerialDate(d date.Date) int {
	if d.IsZero() {
		return 0
	}
	epoch := time.Date(1899, 12, 30, 0, 0, 0, 0, time.UTC)
	target := time.Date(d.Year, d.Month, d.Day, 0, 0, 0, 0, time.UTC)
	return int(math.Round(target.Sub(epoch).Hours() / 24))
}

func ParseFlexibleDate(raw string) (date.Date, bool) {
	s := strings.TrimSpace(raw)
	s = strings.TrimPrefix(s, "'")
	s = strings.TrimSpace(s)
	if s == "" {
		return date.Date{}, false
	}

	// Numeric Excel serial date (e.g. 44800 or 44800.0)
	if f, err := strconv.ParseFloat(s, 64); err == nil && f > 1000 && f < 100000 {
		epoch := time.Date(1899, 12, 30, 0, 0, 0, 0, time.UTC)
		t := epoch.AddDate(0, 0, int(math.Floor(f)))
		return date.Of(t), true
	}

	// ISO YYYY-MM-DD (or ISO timestamp prefix YYYY-MM-DDT... / YYYY-MM-DD ...)
	if len(s) == 10 || (len(s) > 10 && (s[10] == 'T' || s[10] == ' ')) {
		if d, err := date.Parse(s[:10]); err == nil {
			return d, true
		}
	}

	layouts := []string{
		"02/01/2006",
		"2/1/2006",
		"02-01-2006",
		"2-1-2006",
		"2006/01/02",
		"01/02/2006",
	}
	for _, layout := range layouts {
		if t, err := time.Parse(layout, s); err == nil {
			return date.Of(t), true
		}
	}
	return date.Date{}, false
}

// SanitizeFormulaCell prevents CSV/Excel Formula Injection (CWE-1236).
func SanitizeFormulaCell(v string) string {
	if v == "" {
		return ""
	}
	switch v[0] {
	case '=', '+', '-', '@', '\t', '\r':
		return "'" + v
	}
	return v
}

func xmlEscape(s string) string {
	var buf bytes.Buffer
	_ = xml.EscapeText(&buf, []byte(s))
	return buf.String()
}

func inlineStrCell(ref string, style int, val string) string {
	if val == "" {
		return ""
	}
	return fmt.Sprintf(`<c r="%s" s="%d" t="inlineStr"><is><t>%s</t></is></c>`, ref, style, xmlEscape(val))
}

func numCell(ref string, style int, val int) string {
	if val == 0 {
		return ""
	}
	return fmt.Sprintf(`<c r="%s" s="%d"><v>%d</v></c>`, ref, style, val)
}

func ExportTemplate04XLSX(rows []Template04Row) ([]byte, error) {
	tplPath := ResolveProjectPath("docs/template-import-penerima-manfaat-posyandu.xlsx")
	zr, err := zip.OpenReader(tplPath)
	if err != nil {
		return nil, fmt.Errorf("excel: failed to open template-04 at %s: %w", tplPath, err)
	}
	defer zr.Close()

	var out bytes.Buffer
	zw := zip.NewWriter(&out)

	for _, f := range zr.File {
		if f.Name == "xl/worksheets/sheet1.xml" {
			rc, err := f.Open()
			if err != nil {
				return nil, err
			}
			rawBytes, err := io.ReadAll(rc)
			rc.Close()
			if err != nil {
				return nil, err
			}

			patched, err := patchTemplate04Sheet1(string(rawBytes), rows)
			if err != nil {
				return nil, err
			}

			hdr := f.FileHeader
			hdr.Method = zip.Deflate
			w, err := zw.CreateHeader(&hdr)
			if err != nil {
				return nil, err
			}
			if _, err := io.WriteString(w, patched); err != nil {
				return nil, err
			}
			continue
		}

		// Raw copy all other 14 entries untouched
		if err := zw.Copy(f); err != nil {
			return nil, fmt.Errorf("excel: raw copy %s: %w", f.Name, err)
		}
	}

	if err := zw.Close(); err != nil {
		return nil, err
	}
	return out.Bytes(), nil
}

func patchTemplate04Sheet1(sheetXML string, rows []Template04Row) (string, error) {
	row2Start := strings.Index(sheetXML, `<row r="2"`)
	if row2Start < 0 {
		return "", fmt.Errorf("excel: template-04 missing row 2")
	}
	relEnd := strings.Index(sheetXML[row2Start:], "</row>")
	if relEnd < 0 {
		return "", fmt.Errorf("excel: template-04 malformed row 2")
	}
	row2End := row2Start + relEnd + len("</row>")

	sheetDataEnd := strings.Index(sheetXML, "</sheetData>")
	if sheetDataEnd < 0 || sheetDataEnd < row2End {
		return "", fmt.Errorf("excel: template-04 missing </sheetData>")
	}

	var b strings.Builder
	b.Grow(len(sheetXML) + len(rows)*512)
	b.WriteString(sheetXML[:row2End])

	endRow := max(10000, len(rows)+2)
	if len(rows) == 0 {
		// Preserve row 3 dynamic array formulas even on empty export
		b.WriteString(`<row r="3" spans="1:26" ht="15.75">`)
		b.WriteString(fmt.Sprintf(`<c r="I3" s="7" t="str" cm="1"><f t="array" ref="I3:I%d">IF(B3:B%d="", "", "'"&amp;TEXT(B3:B%d, "DD/MM/YYYY"))</f><v></v></c>`, endRow, endRow, endRow))
		b.WriteString(fmt.Sprintf(`<c r="J3" s="7" t="str" cm="1"><f t="array" ref="J3:J%d">IF(H3:H%d="", "", INDEX(subcategory!$A:$A, MATCH(H3:H%d, subcategory!$D:$D, 0)))</f><v></v></c>`, endRow, endRow, endRow))
		b.WriteString(fmt.Sprintf(`<c r="K3" s="7" t="str" cm="1"><f t="array" ref="K3:K%d">IF(A3:A%d="", "", UPPER(A3:A%d))</f><v></v></c>`, endRow, endRow, endRow))
		b.WriteString(`</row>`)
	} else {
		for idx, item := range rows {
			r := idx + 3
			p := item.Penerima
			kode := item.KategoriKode

			namaUpper := SanitizeFormulaCell(strings.ToUpper(strings.TrimSpace(p.Nama)))
			dobSerial := ExcelSerialDate(p.TanggalLahir)
			dobCached := ""
			if !p.TanggalLahir.IsZero() {
				dobCached = "'" + p.TanggalLahir.Format("02/01/2006")
			}
			subKat := models.Template04SubKategori(kode)
			subCode := models.Template04SubcategoryCode(kode)

			b.WriteString(fmt.Sprintf(`<row r="%d" spans="1:26" ht="15.75">`, r))
			b.WriteString(inlineStrCell(fmt.Sprintf("A%d", r), 4, namaUpper))
			b.WriteString(numCell(fmt.Sprintf("B%d", r), 9, dobSerial))
			b.WriteString(inlineStrCell(fmt.Sprintf("C%d", r), 5, strings.ToUpper(strings.TrimSpace(p.JenisKelamin))))
			// D (nik) intentionally omitted (hidden legacy column)
			b.WriteString(inlineStrCell(fmt.Sprintf("E%d", r), 6, "nik"))
			b.WriteString(inlineStrCell(fmt.Sprintf("F%d", r), 6, p.NIK))
			b.WriteString(inlineStrCell(fmt.Sprintf("G%d", r), 5, "POS"))
			b.WriteString(inlineStrCell(fmt.Sprintf("H%d", r), 5, subKat))

			if r == 3 {
				b.WriteString(fmt.Sprintf(`<c r="I3" s="7" t="str" cm="1"><f t="array" ref="I3:I%d">IF(B3:B%d="", "", "'"&amp;TEXT(B3:B%d, "DD/MM/YYYY"))</f><v>%s</v></c>`, endRow, endRow, endRow, xmlEscape(dobCached)))
				b.WriteString(fmt.Sprintf(`<c r="J3" s="7" t="str" cm="1"><f t="array" ref="J3:J%d">IF(H3:H%d="", "", INDEX(subcategory!$A:$A, MATCH(H3:H%d, subcategory!$D:$D, 0)))</f><v>%s</v></c>`, endRow, endRow, endRow, xmlEscape(subCode)))
				b.WriteString(fmt.Sprintf(`<c r="K3" s="7" t="str" cm="1"><f t="array" ref="K3:K%d">IF(A3:A%d="", "", UPPER(A3:A%d))</f><v>%s</v></c>`, endRow, endRow, endRow, xmlEscape(namaUpper)))
			} else {
				b.WriteString(fmt.Sprintf(`<c r="I%d" s="7" t="str"><v>%s</v></c>`, r, xmlEscape(dobCached)))
				b.WriteString(fmt.Sprintf(`<c r="J%d" s="7" t="str"><v>%s</v></c>`, r, xmlEscape(subCode)))
				b.WriteString(fmt.Sprintf(`<c r="K%d" s="7" t="str"><v>%s</v></c>`, r, xmlEscape(namaUpper)))
			}

			switch kode {
			case models.KategoriBumil:
				hpht := p.HPHT
				if (hpht == nil || hpht.IsZero()) && item.HPHTFallback != nil && !item.HPHTFallback.IsZero() {
					hpht = item.HPHTFallback
				}
				if hpht != nil && !hpht.IsZero() {
					b.WriteString(numCell(fmt.Sprintf("L%d", r), 9, ExcelSerialDate(*hpht)))
				}

			case models.KategoriBusui:
				namaAnak := ptrStrUpper(p.NamaAnak)
				nikAnak := ptrStrTrim(p.NIKAnak)
				if namaAnak != "" {
					b.WriteString(inlineStrCell(fmt.Sprintf("M%d", r), 4, SanitizeFormulaCell(namaAnak)))
				}
				if namaAnak != "" || nikAnak != "" {
					b.WriteString(inlineStrCell(fmt.Sprintf("N%d", r), 6, "nik"))
				}
				if nikAnak != "" {
					b.WriteString(inlineStrCell(fmt.Sprintf("O%d", r), 6, nikAnak))
				}
				if p.TanggalLahirAnak != nil && !p.TanggalLahirAnak.IsZero() {
					b.WriteString(numCell(fmt.Sprintf("P%d", r), 9, ExcelSerialDate(*p.TanggalLahirAnak)))
				}

			case models.KategoriBatita, models.KategoriBalita:
				namaIbu := ptrStrUpper(p.NamaIbu)
				nikIbu := ptrStrTrim(p.NIKIbu)
				if namaIbu != "" {
					b.WriteString(inlineStrCell(fmt.Sprintf("Q%d", r), 4, SanitizeFormulaCell(namaIbu)))
				}
				if namaIbu != "" || nikIbu != "" {
					b.WriteString(inlineStrCell(fmt.Sprintf("R%d", r), 6, "nik"))
				}
				if nikIbu != "" {
					b.WriteString(inlineStrCell(fmt.Sprintf("S%d", r), 6, nikIbu))
				}
			}

			b.WriteString(`</row>`)
		}
	}

	b.WriteString(sheetXML[sheetDataEnd:])
	return b.String(), nil
}

func ExportLaporanXLSX(
	dusunLabel string,
	filterKatKode string,
	items []LaporanRow,
	kolomsByKat map[string][]models.KolomDinamis,
	printedAt string,
) ([]byte, error) {
	f := excelize.NewFile()
	defer func() { _ = f.Close() }()

	titleStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Size: 12, Color: "#0F172A"},
	})
	subStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Italic: true, Size: 9, Color: "#475569"},
	})
	hdrStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Size: 10, Color: "#1E293B"},
		Fill: excelize.Fill{Type: "pattern", Color: []string{"#E2E8F0"}, Pattern: 1},
		Border: []excelize.Border{
			{Type: "left", Color: "#CBD5E1", Style: 1},
			{Type: "right", Color: "#CBD5E1", Style: 1},
			{Type: "top", Color: "#CBD5E1", Style: 1},
			{Type: "bottom", Color: "#CBD5E1", Style: 1},
		},
	})
	cellStyle, _ := f.NewStyle(&excelize.Style{
		Border: []excelize.Border{
			{Type: "left", Color: "#CBD5E1", Style: 1},
			{Type: "right", Color: "#CBD5E1", Style: 1},
			{Type: "top", Color: "#CBD5E1", Style: 1},
			{Type: "bottom", Color: "#CBD5E1", Style: 1},
		},
	})
	footerStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Size: 10, Color: "#0F172A"},
	})

	writeSheet := func(sheetName string, title string, headers []string, dataRows [][]any) {
		_, _ = f.NewSheet(sheetName)
		lastCol, _ := excelize.ColumnNumberToName(len(headers))
		_ = f.MergeCell(sheetName, "A1", lastCol+"1")
		_ = f.SetCellValue(sheetName, "A1", title)
		_ = f.SetCellStyle(sheetName, "A1", lastCol+"1", titleStyle)

		_ = f.MergeCell(sheetName, "A2", lastCol+"2")
		_ = f.SetCellValue(sheetName, "A2", "Dicetak: "+printedAt)
		_ = f.SetCellStyle(sheetName, "A2", lastCol+"2", subStyle)

		colNames := make([]string, len(headers))
		for c, h := range headers {
			col, _ := excelize.ColumnNumberToName(c + 1)
			colNames[c] = col
			_ = f.SetCellValue(sheetName, col+"4", h)
		}
		_ = f.SetCellStyle(sheetName, "A4", lastCol+"4", hdrStyle)

		for rIdx, rowVals := range dataRows {
			excelRow := rIdx + 5
			rowStr := strconv.Itoa(excelRow)
			for c, v := range rowVals {
				cell := colNames[c] + rowStr
				if s, ok := v.(string); ok {
					_ = f.SetCellStr(sheetName, cell, SanitizeFormulaCell(s))
				} else {
					_ = f.SetCellValue(sheetName, cell, v)
				}
			}
		}
		if len(dataRows) > 0 {
			_ = f.SetCellStyle(sheetName, "A5", fmt.Sprintf("%s%d", lastCol, len(dataRows)+4), cellStyle)
		}

		footRow := len(dataRows) + 6
		_ = f.SetCellValue(sheetName, fmt.Sprintf("A%d", footRow), fmt.Sprintf("Total Penerima: %d", len(dataRows)))
		_ = f.SetCellStyle(sheetName, fmt.Sprintf("A%d", footRow), fmt.Sprintf("C%d", footRow), footerStyle)

		for c, col := range colNames {
			width := 18.0
			if c == 0 {
				width = 6
			} else if c == 1 {
				width = 20
			} else if c == 2 {
				width = 28
			}
			_ = f.SetColWidth(sheetName, col, col, width)
		}
	}

	if filterKatKode == "" {
		masterHeaders := []string{"No", "NISN/NIK", "Nama Penerima", "Tanggal Lahir", "Jenis Kelamin", "Jenis Penerima", "Dusun", "HPHT", "LILA"}
		masterRows := make([][]any, 0, len(items))
		for i, item := range items {
			hphtStr := ""
			if item.Penerima.HPHT != nil && !item.Penerima.HPHT.IsZero() {
				hphtStr = item.Penerima.HPHT.String()
			}
			masterRows = append(masterRows, []any{
				i + 1,
				item.Penerima.NIK,
				item.Penerima.Nama,
				item.Penerima.TanggalLahir.String(),
				item.Penerima.JenisKelamin,
				item.KategoriNama,
				item.DusunNama,
				hphtStr,
				ptrStrTrim(item.Penerima.Lila),
			})
		}
		writeSheet("Master", "Laporan Penerima MBG Posyandu Desa Alastengah — "+dusunLabel, masterHeaders, masterRows)
	}

	sheetDefs := []struct {
		kode  string
		sheet string
		title string
	}{
		{models.KategoriBumil, "Bumil", "Ibu Hamil"},
		{models.KategoriBusui, "Busui", "Ibu Menyusui"},
		{models.KategoriBatita, "Batita", "Batita"},
		{models.KategoriBalita, "Balita", "Balita"},
	}

	for _, def := range sheetDefs {
		if filterKatKode != "" && filterKatKode != def.kode {
			continue
		}
		koloms := kolomsByKat[def.kode]
		headers := []string{"No", "NISN/NIK", "Nama Penerima", "Tanggal Lahir", "Jenis Kelamin", "Dusun"}
		if def.kode == models.KategoriBumil {
			headers = append(headers, "HPHT")
		}
		headers = append(headers, "LILA")
		if def.kode == models.KategoriBusui {
			headers = append(headers, "Nama Anak", "NIK Anak", "Tgl Lahir Anak", "LILA Anak")
		}
		if def.kode == models.KategoriBatita || def.kode == models.KategoriBalita {
			headers = append(headers, "Nama Ibu", "NIK Ibu")
		}
		for _, k := range koloms {
			headers = append(headers, k.NamaKolom)
		}

		sheetRows := make([][]any, 0)
		num := 0
		for _, item := range items {
			if item.KategoriKode != def.kode {
				continue
			}
			num++
			row := []any{
				num,
				item.Penerima.NIK,
				item.Penerima.Nama,
				item.Penerima.TanggalLahir.String(),
				item.Penerima.JenisKelamin,
				item.DusunNama,
			}
			if def.kode == models.KategoriBumil {
				hphtStr := ""
				if item.Penerima.HPHT != nil && !item.Penerima.HPHT.IsZero() {
					hphtStr = item.Penerima.HPHT.String()
				}
				row = append(row, hphtStr)
			}
			row = append(row, ptrStrTrim(item.Penerima.Lila))
			if def.kode == models.KategoriBusui {
				dobAnak := ""
				if item.Penerima.TanggalLahirAnak != nil && !item.Penerima.TanggalLahirAnak.IsZero() {
					dobAnak = item.Penerima.TanggalLahirAnak.String()
				}
				row = append(row, ptrStrTrim(item.Penerima.NamaAnak), ptrStrTrim(item.Penerima.NIKAnak), dobAnak, ptrStrTrim(item.Penerima.LilaAnak))
			}
			if def.kode == models.KategoriBatita || def.kode == models.KategoriBalita {
				row = append(row, ptrStrTrim(item.Penerima.NamaIbu), ptrStrTrim(item.Penerima.NIKIbu))
			}
			for _, k := range koloms {
				row = append(row, item.NilaiKolom[k.ID])
			}
			sheetRows = append(sheetRows, row)
		}

		writeSheet(def.sheet, fmt.Sprintf("Laporan %s — %s", def.title, dusunLabel), headers, sheetRows)
	}

	_ = f.DeleteSheet("Sheet1")
	f.SetActiveSheet(0)

	var buf bytes.Buffer
	if err := f.Write(&buf); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func ExportImportTemplateXLSX(kat models.KategoriPenerima, koloms []models.KolomDinamis) ([]byte, error) {
	f := excelize.NewFile()
	defer func() { _ = f.Close() }()

	sheetName := kat.Nama
	_ = f.SetSheetName("Sheet1", sheetName)

	hdrStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Size: 10, Color: "#FFFFFF"},
		Fill: excelize.Fill{Type: "pattern", Color: []string{"#059669"}, Pattern: 1},
	})

	headers := []string{"No", "NISN/NIK", "Nama Penerima", "Tanggal Lahir", "Jenis Kelamin ID"}
	sample := []any{1, "3513125205950001", "CONTOH SITI RAHAYU", "1995-05-12", "P"}

	if kat.Kode == models.KategoriBumil {
		headers = append(headers, "HPHT")
		sample = append(sample, "2026-08-01")
	}
	headers = append(headers, "LILA")
	sample = append(sample, "24.5")

	if kat.Kode == models.KategoriBusui {
		headers = append(headers, "Nama Anak", "NIK Anak", "Tanggal Lahir Anak")
		sample = append(sample, "CONTOH BAYI", "3513121506250002", "2025-06-15")
	}
	if kat.Kode == models.KategoriBatita || kat.Kode == models.KategoriBalita {
		sample[1] = "3513121506240003"
		sample[2] = "CONTOH ANAK"
		sample[3] = "2024-06-15"
		sample[4] = "L"
		headers = append(headers, "Nama Ibu", "NIK Ibu")
		sample = append(sample, "CONTOH SITI RAHAYU", "3513125205950001")
	}

	for _, k := range koloms {
		headers = append(headers, k.NamaKolom)
		switch k.TipeData {
		case "number":
			sample = append(sample, "10")
		case "date":
			sample = append(sample, "2026-01-15")
		case "select":
			opts := k.Options()
			if len(opts) > 0 {
				sample = append(sample, opts[0])
			} else {
				sample = append(sample, "")
			}
		default:
			sample = append(sample, "-")
		}
	}

	for c, h := range headers {
		col, _ := excelize.ColumnNumberToName(c + 1)
		_ = f.SetCellValue(sheetName, col+"1", h)
		_ = f.SetCellStyle(sheetName, col+"1", col+"1", hdrStyle)
		_ = f.SetColWidth(sheetName, col, col, 20)
	}
	for c, v := range sample {
		col, _ := excelize.ColumnNumberToName(c + 1)
		if s, ok := v.(string); ok {
			_ = f.SetCellStr(sheetName, col+"2", s)
		} else {
			_ = f.SetCellValue(sheetName, col+"2", v)
		}
	}

	var buf bytes.Buffer
	if err := f.Write(&buf); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func ImportExcelBytes(
	ctx context.Context,
	data []byte,
	defaultKatKode string,
	targetDusunID int64,
	restrictCrossDusun bool,
	autoCreateKolom bool,
	canCreateKolom bool,
) (ImportSummary, error) {
	f, err := excelize.OpenReader(bytes.NewReader(data))
	if err != nil {
		return ImportSummary{}, fmt.Errorf("file Excel tidak valid atau rusak: %w", err)
	}
	defer func() { _ = f.Close() }()

	kategoris, err := model.Query[models.KategoriPenerima]().Get(ctx)
	if err != nil {
		return ImportSummary{}, err
	}
	katByKode := make(map[string]models.KategoriPenerima, len(kategoris))
	for _, k := range kategoris {
		katByKode[k.Kode] = k
	}

	// Detect template-04
	sheetList := f.GetSheetList()
	if len(sheetList) == 0 {
		return ImportSummary{}, fmt.Errorf("file Excel tidak memiliki sheet")
	}

	tplSheet := sheetList[0]
	for _, s := range sheetList {
		if strings.EqualFold(strings.TrimSpace(s), "template") {
			tplSheet = s
			break
		}
	}

	z1, _ := f.GetCellValue(tplSheet, "Z1")
	tplRows, err := f.GetRows(tplSheet, excelize.Options{RawCellValue: true})
	if err != nil {
		return ImportSummary{}, err
	}

	if isTemplate04Sheet(z1, tplRows) {
		return importTemplate04(ctx, tplRows, katByKode, targetDusunID, restrictCrossDusun)
	}

	return importLegacyMultiSheet(ctx, f, sheetList, defaultKatKode, katByKode, targetDusunID, restrictCrossDusun, autoCreateKolom, canCreateKolom)
}

func isTemplate04Sheet(z1 string, rows [][]string) bool {
	if strings.EqualFold(strings.TrimSpace(z1), "template-04") {
		return true
	}
	if len(rows) == 0 {
		return false
	}
	hdr := buildHeaderMap(rows[0])
	_, hasNama := hdr["nama_lengkap"]
	_, hasIDCode := hdr["identity_code"]
	_, hasSubKat := hdr["sub_kategori"]
	return hasNama && hasIDCode && hasSubKat
}

func buildHeaderMap(row []string) map[string]int {
	m := make(map[string]int, len(row))
	for i, cell := range row {
		key := strings.ToLower(strings.TrimSpace(cell))
		if key != "" {
			m[key] = i
		}
	}
	return m
}

func cellAt(row []string, idx int) string {
	if idx < 0 || idx >= len(row) {
		return ""
	}
	return strings.TrimSpace(row[idx])
}

func cellByKeys(row []string, hdr map[string]int, keys ...string) string {
	for _, k := range keys {
		if idx, ok := hdr[k]; ok {
			if v := cellAt(row, idx); v != "" {
				return v
			}
		}
	}
	return ""
}

func importTemplate04(
	ctx context.Context,
	rows [][]string,
	katByKode map[string]models.KategoriPenerima,
	targetDusunID int64,
	restrictCrossDusun bool,
) (ImportSummary, error) {
	summary := ImportSummary{Format: "template-04"}
	if len(rows) < 2 {
		return summary, nil
	}

	hdr := buildHeaderMap(rows[0])
	today := models.TodayWIB(ctx)

	type preparedRow struct {
		kode string
		p    models.Penerima
	}
	prepared := make([]preparedRow, 0, len(rows)-1)

	for rIdx := 1; rIdx < len(rows); rIdx++ {
		row := rows[rIdx]
		nama := cellByKeys(row, hdr, "nama_lengkap", "fullname")
		if nama == "" {
			continue
		}
		if strings.HasPrefix(strings.ToLower(nama), "tuliskan ") {
			continue
		}

		nik := models.DigitsOnly(cellByKeys(row, hdr, "identity_code", "nik"))
		if !models.IsDigits16(nik) {
			summary.Skipped++
			continue
		}

		dobRaw := cellByKeys(row, hdr, "tanggal_lahir", "date_of_birth")
		dob, ok := ParseFlexibleDate(dobRaw)
		if !ok {
			summary.Skipped++
			continue
		}

		subKat := strings.ToLower(cellByKeys(row, hdr, "sub_kategori", "subcategory"))
		var kode string
		switch {
		case strings.Contains(subKat, "hamil"):
			kode = models.KategoriBumil
		case strings.Contains(subKat, "menyusui"):
			kode = models.KategoriBusui
		default:
			if models.AgeMonths(dob, today) < 36 {
				kode = models.KategoriBatita
			} else {
				kode = models.KategoriBalita
			}
		}

		kat, ok := katByKode[kode]
		if !ok {
			summary.Skipped++
			continue
		}

		jk := strings.ToUpper(cellByKeys(row, hdr, "gender"))
		if kode == models.KategoriBumil || kode == models.KategoriBusui {
			jk = "P"
		} else if jk != "L" && jk != "P" {
			jk = models.GenderFromNIK(nik)
			if jk == "" {
				jk = "L"
			}
		}

		var hphtPtr *date.Date
		if kode == models.KategoriBumil {
			if d, ok := ParseFlexibleDate(cellByKeys(row, hdr, "hpht")); ok {
				hphtPtr = &d
			}
		}

		var namaAnakPtr, nikAnakPtr *string
		var dobAnakPtr *date.Date
		if kode == models.KategoriBusui {
			if na := models.TruncateRunes(strings.ToUpper(cellByKeys(row, hdr, "nama_anak")), 255); na != "" {
				namaAnakPtr = &na
			}
			if nika := models.DigitsOnly(cellByKeys(row, hdr, "identity_code_anak", "nik_anak")); models.IsDigits16(nika) && nika != nik {
				nikAnakPtr = &nika
			}
			if da, ok := ParseFlexibleDate(cellByKeys(row, hdr, "tanggal_lahir_anak")); ok {
				dobAnakPtr = &da
			}
		}

		var namaIbuPtr, nikIbuPtr *string
		if kode == models.KategoriBatita || kode == models.KategoriBalita {
			if ni := models.TruncateRunes(strings.ToUpper(cellByKeys(row, hdr, "nama_ibu")), 255); ni != "" {
				namaIbuPtr = &ni
			}
			if niki := models.DigitsOnly(cellByKeys(row, hdr, "identity_code_ibu", "nik_ibu")); models.IsDigits16(niki) && niki != nik {
				nikIbuPtr = &niki
			}
		}

		prepared = append(prepared, preparedRow{
			kode: kode,
			p: models.Penerima{
				DusunID:          targetDusunID,
				KategoriID:       kat.ID,
				NIK:              nik,
				Nama:             models.TruncateRunes(strings.ToUpper(nama), 255),
				TanggalLahir:     dob,
				JenisKelamin:     jk,
				HPHT:             hphtPtr,
				NamaAnak:         namaAnakPtr,
				NIKAnak:          nikAnakPtr,
				TanggalLahirAnak: dobAnakPtr,
				NamaIbu:          namaIbuPtr,
				NIKIbu:           nikIbuPtr,
			},
		})
	}

	const chunkSize = 500
	for start := 0; start < len(prepared); start += chunkSize {
		chunk := prepared[start:min(len(prepared), start+chunkSize)]
		chunkCreated, chunkUpdated, chunkSkippedOther := 0, 0, 0

		err := db.Transaction(ctx, func(tx context.Context) error {
			nikSet := make(map[string]struct{}, len(chunk))
			chunkNiks := make([]string, 0, len(chunk))
			for _, item := range chunk {
				if _, seen := nikSet[item.p.NIK]; !seen {
					nikSet[item.p.NIK] = struct{}{}
					chunkNiks = append(chunkNiks, item.p.NIK)
				}
			}

			existingList, err := model.Query[models.Penerima]().WhereIn("nik", chunkNiks).Get(tx)
			if err != nil {
				return err
			}
			existingByNIK := make(map[string]*models.Penerima, len(existingList))
			for i := range existingList {
				existingByNIK[existingList[i].NIK] = &existingList[i]
			}

			for _, item := range chunk {
				p := item.p
				if existing, isExisting := existingByNIK[p.NIK]; isExisting {
					if restrictCrossDusun && existing.DusunID != targetDusunID {
						chunkSkippedOther++
						continue
					}
					p.ID = existing.ID
					p.CreatedAt = existing.CreatedAt
					p.Lila = existing.Lila
					p.LilaAnak = existing.LilaAnak
					p.TanggalLahirIbu = existing.TanggalLahirIbu
					if err := model.Save(tx, &p); err != nil {
						return err
					}
					chunkUpdated++
				} else {
					if err := model.Create(tx, &p); err != nil {
						return err
					}
					chunkCreated++
				}
				pCopy := p
				existingByNIK[p.NIK] = &pCopy

				if err := actions.SyncPenerimaMasterIbu(tx, &p, item.kode, restrictCrossDusun); err != nil {
					return err
				}
			}
			return nil
		})
		if err != nil {
			return summary, err
		}

		summary.Created += chunkCreated
		summary.Updated += chunkUpdated
		summary.SkippedOtherDusun += chunkSkippedOther
	}

	return summary, nil
}

func importLegacyMultiSheet(
	ctx context.Context,
	f *excelize.File,
	sheetList []string,
	defaultKatKode string,
	katByKode map[string]models.KategoriPenerima,
	targetDusunID int64,
	restrictCrossDusun bool,
	autoCreateKolom bool,
	canCreateKolom bool,
) (ImportSummary, error) {
	summary := ImportSummary{Format: "laporan-multisheet"}

	standardHeaders := map[string]bool{
		"no": true, "nisn/nik": true, "nik": true, "nama penerima": true, "nama": true,
		"tanggal lahir": true, "jenis kelamin": true, "jenis kelamin id": true, "jk": true,
		"jenis penerima": true, "dusun": true, "hpht": true, "lila": true,
		"nama anak": true, "nik anak": true, "tgl lahir anak": true, "tanggal lahir anak": true, "lila anak": true,
		"nama ibu": true, "nik ibu": true, "tgl lahir ibu": true, "tanggal lahir ibu": true,
	}

	type sheetJob struct {
		name string
		kode string
	}
	jobs := make([]sheetJob, 0)
	for _, s := range sheetList {
		low := strings.ToLower(strings.TrimSpace(s))
		if low == "master" {
			continue
		}
		switch {
		case strings.Contains(low, "bumil") || strings.Contains(low, "hamil"):
			jobs = append(jobs, sheetJob{s, models.KategoriBumil})
		case strings.Contains(low, "busui") || strings.Contains(low, "menyusui"):
			jobs = append(jobs, sheetJob{s, models.KategoriBusui})
		case strings.Contains(low, "batita"):
			jobs = append(jobs, sheetJob{s, models.KategoriBatita})
		case strings.Contains(low, "balita"):
			jobs = append(jobs, sheetJob{s, models.KategoriBalita})
		default:
			if len(sheetList) == 1 && models.ValidKategoriKode(defaultKatKode) {
				jobs = append(jobs, sheetJob{s, defaultKatKode})
			}
		}
	}
	if len(jobs) == 0 && models.ValidKategoriKode(defaultKatKode) {
		jobs = append(jobs, sheetJob{sheetList[0], defaultKatKode})
	}

	type parsedSheet struct {
		job      sheetJob
		kat      models.KategoriPenerima
		rows     [][]string
		hdrIdx   int
		koloms   []models.KolomDinamis
		knownDyn map[string]models.KolomDinamis
	}

	// Pass 1: Read each sheet ONCE and detect unknown dynamic columns
	parsedSheets := make([]parsedSheet, 0, len(jobs))
	unknownSet := map[string]bool{}
	for _, job := range jobs {
		kat, ok := katByKode[job.kode]
		if !ok {
			continue
		}
		rows, err := f.GetRows(job.name, excelize.Options{RawCellValue: true})
		if err != nil || len(rows) == 0 {
			continue
		}
		hdrIdx := findLegacyHeaderRow(rows)
		if hdrIdx < 0 {
			continue
		}
		koloms, err := actions.ActiveKolomForKategori(ctx, kat.ID)
		if err != nil {
			return summary, err
		}
		knownDyn := make(map[string]models.KolomDinamis, len(koloms))
		for _, k := range koloms {
			knownDyn[strings.ToLower(strings.TrimSpace(k.NamaKolom))] = k
		}

		for _, rawCol := range rows[hdrIdx] {
			trimmed := strings.TrimSpace(rawCol)
			low := strings.ToLower(trimmed)
			if low == "" || standardHeaders[low] {
				continue
			}
			if _, exists := knownDyn[low]; !exists {
				unknownSet[trimmed] = true
			}
		}

		parsedSheets = append(parsedSheets, parsedSheet{
			job:      job,
			kat:      kat,
			rows:     rows,
			hdrIdx:   hdrIdx,
			koloms:   koloms,
			knownDyn: knownDyn,
		})
	}

	if len(unknownSet) > 0 && !autoCreateKolom {
		for col := range unknownSet {
			summary.UnknownColumns = append(summary.UnknownColumns, col)
		}
		slices.Sort(summary.UnknownColumns)
		summary.NeedsConfirm = true
		return summary, nil
	}

	// Pass 2: Process cached sheets in 500-row transactions
	const chunkSize = 500
	for sIdx := range parsedSheets {
		ps := &parsedSheets[sIdx]

		// Auto-create unknown columns if Super Admin confirmed
		if autoCreateKolom && canCreateKolom {
			for _, rawCol := range ps.rows[ps.hdrIdx] {
				trimmed := models.TruncateRunes(strings.TrimSpace(rawCol), 100)
				low := strings.ToLower(trimmed)
				if low == "" || standardHeaders[low] {
					continue
				}
				if _, exists := ps.knownDyn[low]; !exists {
					kid := ps.kat.ID
					newK := models.KolomDinamis{
						KategoriID: &kid,
						NamaKolom:  trimmed,
						TipeData:   "text",
						Wajib:      false,
						Urutan:     len(ps.koloms) + 1,
					}
					if err := model.Create(ctx, &newK); err != nil {
						return summary, err
					}
					ps.koloms = append(ps.koloms, newK)
					ps.knownDyn[low] = newK
				}
			}
		}

		hdr := buildHeaderMap(ps.rows[ps.hdrIdx])
		_, hasDobIbuCol := hdr["tanggal lahir ibu"]
		if !hasDobIbuCol {
			_, hasDobIbuCol = hdr["tgl lahir ibu"]
		}
		_, hasLilaCol := hdr["lila"]
		_, hasLilaAnakCol := hdr["lila anak"]

		presentKoloms := make([]models.KolomDinamis, 0, len(ps.koloms))
		presentColIdx := make(map[int64]int, len(ps.koloms))
		for _, k := range ps.koloms {
			low := strings.ToLower(strings.TrimSpace(k.NamaKolom))
			if idx, ok := hdr[low]; ok {
				presentKoloms = append(presentKoloms, k)
				presentColIdx[k.ID] = idx
			}
		}

		type legacyRow struct {
			p       models.Penerima
			dynVals map[string]string
		}
		prepared := make([]legacyRow, 0, max(0, len(ps.rows)-ps.hdrIdx-1))

		for rIdx := ps.hdrIdx + 1; rIdx < len(ps.rows); rIdx++ {
			row := ps.rows[rIdx]
			nama := cellByKeys(row, hdr, "nama penerima", "nama")
			if nama == "" || strings.HasPrefix(strings.ToLower(nama), "total penerima") {
				continue
			}
			nik := models.DigitsOnly(cellByKeys(row, hdr, "nisn/nik", "nik"))
			if !models.IsDigits16(nik) {
				summary.Skipped++
				continue
			}
			dob, ok := ParseFlexibleDate(cellByKeys(row, hdr, "tanggal lahir"))
			if !ok {
				summary.Skipped++
				continue
			}

			jk := strings.ToUpper(cellByKeys(row, hdr, "jenis kelamin id", "jenis kelamin", "jk"))
			if ps.job.kode == models.KategoriBumil || ps.job.kode == models.KategoriBusui {
				jk = "P"
			} else if jk != "L" && jk != "P" {
				jk = models.GenderFromNIK(nik)
				if jk == "" {
					jk = "L"
				}
			}

			var hphtPtr *date.Date
			if ps.job.kode == models.KategoriBumil {
				if d, ok := ParseFlexibleDate(cellByKeys(row, hdr, "hpht")); ok {
					hphtPtr = &d
				}
			}
			var lilaPtr *string
			if l := cellByKeys(row, hdr, "lila"); l != "" {
				if norm, err := actions.NormalizeDecimalString(l); err == nil {
					lilaPtr = &norm
				}
			}

			var namaAnakPtr, nikAnakPtr, lilaAnakPtr *string
			var dobAnakPtr *date.Date
			if ps.job.kode == models.KategoriBusui {
				if v := models.TruncateRunes(strings.ToUpper(cellByKeys(row, hdr, "nama anak")), 255); v != "" {
					namaAnakPtr = &v
				}
				if v := models.DigitsOnly(cellByKeys(row, hdr, "nik anak")); models.IsDigits16(v) && v != nik {
					nikAnakPtr = &v
				}
				if d, ok := ParseFlexibleDate(cellByKeys(row, hdr, "tanggal lahir anak", "tgl lahir anak")); ok {
					dobAnakPtr = &d
				}
				if l := cellByKeys(row, hdr, "lila anak"); l != "" {
					if norm, err := actions.NormalizeDecimalString(l); err == nil {
						lilaAnakPtr = &norm
					}
				}
			}

			var namaIbuPtr, nikIbuPtr *string
			var dobIbuPtr *date.Date
			if ps.job.kode == models.KategoriBatita || ps.job.kode == models.KategoriBalita {
				if v := models.TruncateRunes(strings.ToUpper(cellByKeys(row, hdr, "nama ibu")), 255); v != "" {
					namaIbuPtr = &v
				}
				if v := models.DigitsOnly(cellByKeys(row, hdr, "nik ibu")); models.IsDigits16(v) && v != nik {
					nikIbuPtr = &v
				}
				if d, ok := ParseFlexibleDate(cellByKeys(row, hdr, "tanggal lahir ibu", "tgl lahir ibu")); ok {
					dobIbuPtr = &d
				}
			}

			dynVals := make(map[string]string, len(presentKoloms))
			for _, k := range presentKoloms {
				idx := presentColIdx[k.ID]
				dynVals[strconv.FormatInt(k.ID, 10)] = cellAt(row, idx)
			}

			prepared = append(prepared, legacyRow{
				p: models.Penerima{
					DusunID:          targetDusunID,
					KategoriID:       ps.kat.ID,
					NIK:              nik,
					Nama:             models.TruncateRunes(strings.ToUpper(nama), 255),
					TanggalLahir:     dob,
					JenisKelamin:     jk,
					HPHT:             hphtPtr,
					Lila:             lilaPtr,
					NamaAnak:         namaAnakPtr,
					NIKAnak:          nikAnakPtr,
					TanggalLahirAnak: dobAnakPtr,
					LilaAnak:         lilaAnakPtr,
					NamaIbu:          namaIbuPtr,
					NIKIbu:           nikIbuPtr,
					TanggalLahirIbu:  dobIbuPtr,
				},
				dynVals: dynVals,
			})
		}

		for start := 0; start < len(prepared); start += chunkSize {
			chunk := prepared[start:min(len(prepared), start+chunkSize)]
			chunkCreated, chunkUpdated, chunkSkippedOther := 0, 0, 0

			err := db.Transaction(ctx, func(tx context.Context) error {
				nikSet := make(map[string]struct{}, len(chunk))
				chunkNiks := make([]string, 0, len(chunk))
				for _, item := range chunk {
					if _, seen := nikSet[item.p.NIK]; !seen {
						nikSet[item.p.NIK] = struct{}{}
						chunkNiks = append(chunkNiks, item.p.NIK)
					}
				}

				existingList, err := model.Query[models.Penerima]().WhereIn("nik", chunkNiks).Get(tx)
				if err != nil {
					return err
				}
				existingByNIK := make(map[string]*models.Penerima, len(existingList))
				for i := range existingList {
					existingByNIK[existingList[i].NIK] = &existingList[i]
				}

				for _, item := range chunk {
					p := item.p
					if existing, isExisting := existingByNIK[p.NIK]; isExisting {
						if restrictCrossDusun && existing.DusunID != targetDusunID {
							chunkSkippedOther++
							continue
						}
						p.ID = existing.ID
						p.CreatedAt = existing.CreatedAt
						if !hasDobIbuCol || p.TanggalLahirIbu == nil {
							p.TanggalLahirIbu = existing.TanggalLahirIbu
						}
						if !hasLilaCol && p.Lila == nil {
							p.Lila = existing.Lila
						}
						if !hasLilaAnakCol && p.LilaAnak == nil {
							p.LilaAnak = existing.LilaAnak
						}
						if err := model.Save(tx, &p); err != nil {
							return err
						}
						chunkUpdated++
					} else {
						if err := model.Create(tx, &p); err != nil {
							return err
						}
						chunkCreated++
					}
					pCopy := p
					existingByNIK[p.NIK] = &pCopy

					if len(presentKoloms) > 0 {
						if err := actions.SyncDynamicValuesPartial(tx, &p, ps.job.kode, presentKoloms, item.dynVals); err != nil {
							return err
						}
					}
					if err := actions.SyncPenerimaMasterIbu(tx, &p, ps.job.kode, restrictCrossDusun); err != nil {
						return err
					}
				}
				return nil
			})
			if err != nil {
				return summary, err
			}

			summary.Created += chunkCreated
			summary.Updated += chunkUpdated
			summary.SkippedOtherDusun += chunkSkippedOther
		}
	}

	return summary, nil
}

func findLegacyHeaderRow(rows [][]string) int {
	limit := min(10, len(rows))
	for i := 0; i < limit; i++ {
		hdr := buildHeaderMap(rows[i])
		_, hasNik := hdr["nisn/nik"]
		_, hasNik2 := hdr["nik"]
		_, hasNama := hdr["nama penerima"]
		_, hasNama2 := hdr["nama"]
		if (hasNik || hasNik2) && (hasNama || hasNama2) {
			return i
		}
	}
	return -1
}

func ptrStrTrim(s *string) string {
	if s == nil {
		return ""
	}
	return strings.TrimSpace(*s)
}

func ptrStrUpper(s *string) string {
	return strings.ToUpper(ptrStrTrim(s))
}
