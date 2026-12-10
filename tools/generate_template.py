#!/usr/bin/env python3
"""Generate template Excel / Google Sheet untuk Absensi Arisan Bayangkari Polsek Boltime."""
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.page import PageMargins

OUT = "/home/user/Absensi_Arisan_Bayangkari_Polsek_Boltime.xlsx"
JUMLAH_ANGGOTA = 148
BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni",
         "Juli", "Agustus", "September", "Oktober", "November", "Desember"]

NAVY = "12305A"
BLUE = "1F4E8C"
GOLD = "D4AF37"
LIGHT = "EAF0F8"
LIGHT2 = "F6F9FD"
WHITE = "FFFFFF"
GREY = "5B6472"

thin = Side(style="thin", color="C9D5E5")
border = Border(left=thin, right=thin, top=thin, bottom=thin)


def title_block(ws, title, subtitle, last_col):
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=last_col)
    c = ws.cell(1, 1, title)
    c.font = Font(name="Calibri", size=15, bold=True, color=WHITE)
    c.fill = PatternFill("solid", fgColor=NAVY)
    c.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 30
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=last_col)
    c = ws.cell(2, 1, subtitle)
    c.font = Font(name="Calibri", size=10, italic=True, color=NAVY)
    c.fill = PatternFill("solid", fgColor=LIGHT)
    c.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[2].height = 22
    ws.row_dimensions[3].height = 8


def header_row(ws, row, headers):
    for i, h in enumerate(headers, 1):
        c = ws.cell(row, i, h)
        c.font = Font(name="Calibri", size=10, bold=True, color=WHITE)
        c.fill = PatternFill("solid", fgColor=BLUE)
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = border
    ws.row_dimensions[row].height = 34


def body_cell(ws, row, col, value=None, center=False, fill=None, fmt=None):
    c = ws.cell(row, col, value)
    c.font = Font(name="Calibri", size=10, color=NAVY)
    c.border = border
    c.alignment = Alignment(horizontal="center" if center else "left", vertical="center", wrap_text=False)
    if fill:
        c.fill = PatternFill("solid", fgColor=fill)
    if fmt:
        c.number_format = fmt
    return c


wb = Workbook()

# ---------------------------------------------------------------- PANDUAN
ws = wb.active
ws.title = "PANDUAN"
ws.sheet_view.showGridLines = False
ws.column_dimensions["A"].width = 4
ws.column_dimensions["B"].width = 30
ws.column_dimensions["C"].width = 78
title_block(ws, "ABSENSI ARISAN ANGGOTA BAYANGKARI", "POLSEK BOLTIME  •  148 ANGGOTA  •  PERTEMUAN SETIAP TANGGAL 20", 3)

info = [
    ("Nama kegiatan", "Arisan Anggota Bayangkari Polsek Boltime"),
    ("Jumlah anggota", "148 orang (Nomor anggota 1 s.d. 148)"),
    ("Jadwal pertemuan", "Setiap tanggal 20, tiap bulan"),
    ("Status kehadiran", "H = Hadir   |   I = Izin   |   S = Sakit   |   TK = Tanpa Keterangan"),
    ("Kolom data diri", "No. Anggota, Nama Lengkap, Pangkat/Gol., NRP/NIP, Jabatan/Unit, No. HP/WA, Alamat"),
    ("Iuran", "Dicatat per anggota per pertemuan; total terkumpul dirangkum di sheet IURAN & UNDIAN"),
    ("Undian arisan", "Satu penerima dicatat tiap bulan; gunakan sheet IURAN & UNDIAN"),
]
r = 4
for k, v in info:
    a = ws.cell(r, 2, k)
    a.font = Font(bold=True, color=WHITE, size=10)
    a.fill = PatternFill("solid", fgColor=BLUE)
    a.alignment = Alignment(vertical="center", indent=1)
    a.border = border
    b = ws.cell(r, 3, v)
    b.font = Font(color=NAVY, size=10)
    b.fill = PatternFill("solid", fgColor=LIGHT2)
    b.alignment = Alignment(vertical="center", indent=1)
    b.border = border
    ws.row_dimensions[r].height = 24
    r += 1

r += 1
ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=3)
c = ws.cell(r, 2, "CARA PAKAI")
c.font = Font(bold=True, size=12, color=WHITE)
c.fill = PatternFill("solid", fgColor=NAVY)
c.alignment = Alignment(horizontal="center", vertical="center")
ws.row_dimensions[r].height = 26
r += 1
steps = [
    "1. Bagikan file Google Sheet ini ke anggota (akses 'Editor' / siapa pun dengan link boleh mengedit).",
    "2. Anggota mengisi data diri pada sheet DATA ANGGOTA sesuai nomor anggotanya, atau lewat sheet ABSENSI MANDIRI.",
    "3. Setiap tanggal 20, isi status kehadiran pada sheet ABSENSI <TAHUN> dengan kode H / I / S / TK.",
    "4. Catat iuran dan penerima undian arisan pada sheet IURAN & UNDIAN.",
    "5. Aplikasi web pendamping: isi absensi lebih cepat, tanda tangan digital, rekap otomatis, lalu ekspor CSV untuk diimpor ke sheet ini sebagai backup.",
    "6. Gunakan menu File > Download > Microsoft Excel (.xlsx) bila ingin arsip cetak.",
]
for s in steps:
    ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=3)
    c = ws.cell(r, 2, s)
    c.font = Font(size=10, color=NAVY)
    c.alignment = Alignment(vertical="center", wrap_text=True, indent=1)
    c.fill = PatternFill("solid", fgColor=LIGHT2 if r % 2 else WHITE)
    ws.row_dimensions[r].height = 30
    r += 1

r += 1
ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=3)
c = ws.cell(r, 2, "KETERANGAN SHEET")
c.font = Font(bold=True, size=12, color=WHITE)
c.fill = PatternFill("solid", fgColor=GOLD)
c.alignment = Alignment(horizontal="center", vertical="center")
r += 1
sheets_desc = [
    ("DATA ANGGOTA", "148 baris data diri anggota (diisi sendiri oleh anggota)."),
    ("ABSENSI MANDIRI", "Form baris-demi-baris: anggota isi data diri + absen + iuran sekaligus."),
    ("ABSENSI 2026 / 2027", "Matriks kehadiran 148 anggota x 12 bulan."),
    ("IURAN & UNDIAN", "Rekap iuran bulanan dan nama penerima arisan."),
]
for k, v in sheets_desc:
    a = ws.cell(r, 2, k)
    a.font = Font(bold=True, size=10, color=NAVY)
    a.fill = PatternFill("solid", fgColor=LIGHT)
    a.border = border
    b = ws.cell(r, 3, v)
    b.font = Font(size=10, color=NAVY)
    b.fill = PatternFill("solid", fgColor=LIGHT2)
    b.border = border
    ws.row_dimensions[r].height = 24
    r += 1
ws.freeze_panes = "A4"
ws.page_setup.orientation = "portrait"
ws.page_setup.fitToWidth = 1
ws.sheet_properties.pageSetUpPr.fitToPage = True

# ------------------------------------------------------------ DATA ANGGOTA
ws = wb.create_sheet("DATA ANGGOTA")
ws.sheet_view.showGridLines = False
headers = ["NO.", "NAMA LENGKAP", "PANGKAT / GOL.", "NRP / NIP", "JABATAN / UNIT", "NO. HP / WA", "ALAMAT", "KETERANGAN"]
widths = [7, 32, 18, 18, 24, 18, 38, 22]
for i, w in enumerate(widths, 1):
    ws.column_dimensions[get_column_letter(i)].width = w
title_block(ws, "DATA DIRI ANGGOTA BAYANGKARI POLSEK BOLTIME", "Isi sendiri oleh anggota  •  148 anggota  •  Arisan setiap tanggal 20", len(headers))
header_row(ws, 4, headers)
for n in range(1, JUMLAH_ANGGOTA + 1):
    row = 4 + n
    fill = WHITE if n % 2 else LIGHT2
    body_cell(ws, row, 1, n, center=True, fill=LIGHT)
    for col in range(2, len(headers) + 1):
        body_cell(ws, row, col, fill=fill)
    ws.row_dimensions[row].height = 20
ws.freeze_panes = "C5"
ws.auto_filter.ref = f"A4:H{4 + JUMLAH_ANGGOTA}"
ws.print_title_rows = "1:4"
ws.page_setup.orientation = "landscape"
ws.page_setup.fitToWidth = 1
ws.sheet_properties.pageSetUpPr.fitToPage = True

# ---------------------------------------------------------- ABSENSI MANDIRI
ws = wb.create_sheet("ABSENSI MANDIRI")
ws.sheet_view.showGridLines = False
headers = ["NO.", "TANGGAL ISI", "NAMA LENGKAP", "PANGKAT / GOL.", "NRP / NIP", "JABATAN / UNIT",
           "NO. HP / WA", "ALAMAT", "BULAN / TAHUN", "STATUS\n(H/I/S/TK)", "IURAN (Rp)",
           "LUNAS\n(Y/T)", "TANDA TANGAN / NAMA TERTULIS", "KETERANGAN"]
widths = [7, 15, 30, 17, 17, 22, 17, 34, 17, 13, 15, 10, 30, 24]
for i, w in enumerate(widths, 1):
    ws.column_dimensions[get_column_letter(i)].width = w
title_block(ws, "FORM ISI MANDIRI — DATA DIRI + ABSENSI + IURAN", "Satu baris untuk satu anggota pada satu pertemuan tanggal 20  •  Status: H / I / S / TK", len(headers))
header_row(ws, 4, headers)
for n in range(1, JUMLAH_ANGGOTA + 1):
    row = 4 + n
    fill = WHITE if n % 2 else LIGHT2
    body_cell(ws, row, 1, n, center=True, fill=LIGHT)
    for col in range(2, len(headers) + 1):
        body_cell(ws, row, col, fill=fill)
    body_cell(ws, row, 11, fill=fill, fmt='#,##0')
    ws.row_dimensions[row].height = 20
dv_status = DataValidation(type="list", formula1='"H,I,S,TK"', allow_blank=True)
dv_lunas = DataValidation(type="list", formula1='"Y,T"', allow_blank=True)
ws.add_data_validation(dv_status)
ws.add_data_validation(dv_lunas)
dv_status.add(f"J5:J{4 + JUMLAH_ANGGOTA}")
dv_lunas.add(f"L5:L{4 + JUMLAH_ANGGOTA}")
ws.freeze_panes = "C5"
ws.auto_filter.ref = f"A4:N{4 + JUMLAH_ANGGOTA}"
ws.print_title_rows = "1:4"
ws.page_setup.orientation = "landscape"
ws.page_setup.fitToWidth = 1
ws.sheet_properties.pageSetUpPr.fitToPage = True

# ------------------------------------------------------------- ABSENSI TAHUN
for tahun in (2026, 2027):
    ws = wb.create_sheet(f"ABSENSI {tahun}")
    ws.sheet_view.showGridLines = False
    headers = ["NO.", "NAMA LENGKAP"] + [f"{b[:3].upper()}\n20/{i:02d}" for i, b in enumerate(BULAN, 1)] + ["JML HADIR", "% HADIR"]
    widths = [7, 32] + [8] * 12 + [12, 11]
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    title_block(ws, f"ABSENSI ARISAN BAYANGKARI POLSEK BOLTIME — TAHUN {tahun}",
                "Pertemuan setiap tanggal 20  •  Kode: H = Hadir, I = Izin, S = Sakit, TK = Tanpa Keterangan", len(headers))
    header_row(ws, 4, headers)
    for n in range(1, JUMLAH_ANGGOTA + 1):
        row = 4 + n
        fill = WHITE if n % 2 else LIGHT2
        body_cell(ws, row, 1, n, center=True, fill=LIGHT)
        for col in range(2, len(headers) + 1):
            body_cell(ws, row, col, fill=fill)
        body_cell(ws, row, 15, f'=COUNTIF(C{row}:N{row},"H")', center=True, fill=LIGHT)
        body_cell(ws, row, 16, f'=O{row}/12', center=True, fill=LIGHT, fmt='0%')
        ws.row_dimensions[row].height = 20
    dv = DataValidation(type="list", formula1='"H,I,S,TK"', allow_blank=True)
    ws.add_data_validation(dv)
    dv.add(f"C5:N{4 + JUMLAH_ANGGOTA}")
    ws.freeze_panes = "C5"
    ws.auto_filter.ref = f"A4:P{4 + JUMLAH_ANGGOTA}"
    ws.print_title_rows = "1:4"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.sheet_properties.pageSetUpPr.fitToPage = True

# ---------------------------------------------------------- IURAN & UNDIAN
ws = wb.create_sheet("IURAN & UNDIAN")
ws.sheet_view.showGridLines = False
headers = ["TAHUN", "BULAN", "TGL PERTEMUAN", "JML HADIR", "IURAN / ANGGOTA (Rp)",
           "TOTAL TERKUMPUL (Rp)", "PENERIMA ARISAN", "NO. ANGGOTA", "KETERANGAN"]
widths = [10, 16, 18, 13, 24, 26, 32, 15, 34]
for i, w in enumerate(widths, 1):
    ws.column_dimensions[get_column_letter(i)].width = w
title_block(ws, "REKAP IURAN & PENERIMA UNDIAN ARISAN", "Satu baris untuk satu pertemuan tanggal 20  •  Catat penerima arisan tiap bulan", len(headers))
header_row(ws, 4, headers)
row = 5
for tahun in (2026, 2027):
    for i, b in enumerate(BULAN, 1):
        fill = WHITE if row % 2 else LIGHT2
        body_cell(ws, row, 1, tahun, center=True, fill=LIGHT)
        body_cell(ws, row, 2, b, fill=fill)
        body_cell(ws, row, 3, f"20/{i:02d}/{tahun}", center=True, fill=fill)
        for col in (4, 5, 6):
            body_cell(ws, row, col, fill=fill, fmt='#,##0' if col > 4 else None)
        body_cell(ws, row, 6, f'=D{row}*E{row}', center=False, fill=LIGHT, fmt='#,##0')
        for col in (7, 8, 9):
            body_cell(ws, row, col, fill=fill)
        ws.row_dimensions[row].height = 21
        row += 1
ws.freeze_panes = "A5"
ws.auto_filter.ref = f"A4:I{row - 1}"
ws.print_title_rows = "1:4"
ws.page_setup.orientation = "landscape"
ws.page_setup.fitToWidth = 1
ws.sheet_properties.pageSetUpPr.fitToPage = True

# ------------------------------------------------------------------ SIGN OFF
ws = wb.create_sheet("TANDA TANGAN")
ws.sheet_view.showGridLines = False
for col in "ABCDEFGH":
    ws.column_dimensions[col].width = 18
title_block(ws, "LEMBAR PENGESAHAN ABSENSI", "Ditandatangani pada setiap pertemuan tanggal 20", 8)
ws.merge_cells("A4:D4")
ws["A4"] = "Mengetahui,\nKetua Bayangkari Polsek Boltime"
ws.merge_cells("E4:H4")
ws["E4"] = "Surakarta / Boltime, ....................\nSekretaris / Bendahara"
for cell in ("A4", "E4"):
    ws[cell].font = Font(size=11, bold=True, color=NAVY)
    ws[cell].alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws[cell].fill = PatternFill("solid", fgColor=LIGHT)
ws.row_dimensions[4].height = 46
for r in range(5, 9):
    for c in range(1, 9):
        ws.cell(r, c).border = border
    ws.row_dimensions[r].height = 24
for cell in ("A10", "E10"):
    ws[cell] = "( ........................................ )"
    ws[cell].font = Font(size=10, color=GREY)
ws.merge_cells("A10:D10")
ws.merge_cells("E10:H10")
for cell in ("A10", "E10"):
    ws[cell].alignment = Alignment(horizontal="center")
ws.page_setup.orientation = "landscape"
ws.sheet_properties.pageSetUpPr.fitToPage = True

for sheet in wb.worksheets:
    sheet.sheet_properties.tabColor = NAVY
    sheet.page_margins = PageMargins(left=0.3, right=0.3, top=0.5, bottom=0.5, header=0.2, footer=0.2)
    sheet.oddFooter.center.text = "Absensi Arisan Bayangkari Polsek Boltime • Halaman &P dari &N"
    sheet.oddFooter.center.size = 8

wb.active = 0
wb.save(OUT)
print("Tersimpan:", OUT)
