let excelJsPromise = null

async function getExcelJS() {
  if (!excelJsPromise) {
    excelJsPromise = import('exceljs').then((mod) => mod.default || mod)
  }
  return excelJsPromise
}

const COLOR = {
  primaryDark: 'FF5B528D',
  primaryHeader: 'FF6D62A8',
  primarySoft: 'FFEDEAFF',
  primaryText: 'FF3B3466',
  zebraRow: 'FFF8F7FC',
  white: 'FFFFFFFF',
  textDark: 'FF1E293B',
  textMuted: 'FF475569',
  borderLight: 'FFE2E8F0',
  borderHeader: 'FF4A4178',
  borderInput: 'FFCBD5E1',
  successBg: 'FFDCFCE7',
  successText: 'FF166534',
  warningBg: 'FFFEF3C7',
  warningText: 'FF92400E',
  dangerBg: 'FFFFE4E6',
  dangerText: 'FF9F1239',
  infoBg: 'FFE0F2FE',
  infoText: 'FF075985',
}

const BORDER_THIN = {
  top: { style: 'thin', color: { argb: COLOR.borderLight } },
  left: { style: 'thin', color: { argb: COLOR.borderLight } },
  bottom: { style: 'thin', color: { argb: COLOR.borderLight } },
  right: { style: 'thin', color: { argb: COLOR.borderLight } },
}

const BORDER_HEADER = {
  top: { style: 'thin', color: { argb: COLOR.borderHeader } },
  left: { style: 'thin', color: { argb: COLOR.borderHeader } },
  bottom: { style: 'medium', color: { argb: COLOR.borderHeader } },
  right: { style: 'thin', color: { argb: COLOR.borderHeader } },
}

const BORDER_INPUT = {
  top: { style: 'thin', color: { argb: COLOR.borderInput } },
  left: { style: 'thin', color: { argb: COLOR.borderInput } },
  bottom: { style: 'thin', color: { argb: COLOR.borderInput } },
  right: { style: 'thin', color: { argb: COLOR.borderInput } },
}

const FILL_WHITE = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.white } }
const FILL_ZEBRA = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.zebraRow } }
const FILL_HEADER = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.primaryHeader } }
const FILL_TITLE = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.primaryDark } }
const FILL_SUBTITLE = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.primarySoft } }

const FONT_TITLE = { name: 'Calibri', size: 14, bold: true, color: { argb: COLOR.white } }
const FONT_SUBTITLE = { name: 'Calibri', size: 10, italic: true, color: { argb: COLOR.primaryText } }
const FONT_HEADER = { name: 'Calibri', size: 11, bold: true, color: { argb: COLOR.white } }
const FONT_BODY = { name: 'Calibri', size: 10, color: { argb: COLOR.textDark } }
const FONT_BODY_BOLD = { name: 'Calibri', size: 10, bold: true, color: { argb: COLOR.textDark } }

const STATUS_STYLE_MAP = {
  tersedia: {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.successBg } },
    font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLOR.successText } },
  },
  sesuai: {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.successBg } },
    font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLOR.successText } },
  },
  menipis: {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.warningBg } },
    font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLOR.warningText } },
  },
  lebih: {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.warningBg } },
    font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLOR.warningText } },
  },
  habis: {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.dangerBg } },
    font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLOR.dangerText } },
  },
  kurang: {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.dangerBg } },
    font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLOR.dangerText } },
  },
  expired: {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.dangerBg } },
    font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLOR.dangerText } },
  },
}

const ALIGN_MAP = {
  left: { vertical: 'middle', horizontal: 'left' },
  center: { vertical: 'middle', horizontal: 'center' },
  right: { vertical: 'middle', horizontal: 'right' },
}

export function amanNilaiSelExcel(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  if (value === null || value === undefined || value === '') return '-'
  const str = String(value)
  const trimmed = str.trim()
  if (
    trimmed !== '-' &&
    /^[=+\-@\t\r]/.test(str) &&
    !/^[+-]?\d+(\.\d+)?$/.test(trimmed)
  ) {
    return `'${str}`
  }
  return str
}

function triggerDownloadBuffer(buffer, fileName) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export async function downloadStyledReportExcel({
  fileName,
  sheetName = 'Laporan',
  title,
  subtitle = '',
  headers = [],
  rows = [],
  colWidths = [],
  alignments = [],
  numberCols = [],
  signedCols = [],
  textCols = [],
  boldCols = [],
  statusColIndex = -1,
}) {
  const ExcelJS = await getExcelJS()
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'SIGKP'
  workbook.created = new Date()

  const safeSheetName = String(sheetName || 'Laporan').slice(0, 31)
  const ws = workbook.addWorksheet(safeSheetName, {
    properties: { defaultRowHeight: 20 },
  })

  const colCount = headers.length
  const numberSet = new Set(numberCols)
  const signedSet = new Set(signedCols)
  const textSet = new Set(textCols)
  const boldSet = new Set(boldCols)

  ws.columns = headers.map((_, idx) => ({
    width: colWidths[idx] || 18,
  }))

  let currentRow = 1

  if (title) {
    const titleRow = ws.addRow([title])
    ws.mergeCells(currentRow, 1, currentRow, colCount)
    titleRow.height = 30
    const cell = titleRow.getCell(1)
    cell.font = FONT_TITLE
    cell.fill = FILL_TITLE
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
    currentRow += 1
  }

  if (subtitle) {
    const subRow = ws.addRow([subtitle])
    ws.mergeCells(currentRow, 1, currentRow, colCount)
    subRow.height = 22
    const cell = subRow.getCell(1)
    cell.font = FONT_SUBTITLE
    cell.fill = FILL_SUBTITLE
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
    currentRow += 1
  }

  if (title || subtitle) {
    const spacer = ws.addRow([])
    spacer.height = 8
    currentRow += 1
  }

  const headerRowNum = currentRow
  const headerRow = ws.addRow(headers)
  headerRow.height = 26
  headerRow.eachCell((cell, colNumber) => {
    const idx = colNumber - 1
    cell.font = FONT_HEADER
    cell.fill = FILL_HEADER
    cell.border = BORDER_HEADER
    cell.alignment = {
      ...(ALIGN_MAP[alignments[idx]] || ALIGN_MAP.left),
      wrapText: true,
    }
  })

  for (let i = 0; i < rows.length; i += 1) {
    const rawRow = rows[i]
    const safeRow = rawRow.map((val, idx) =>
      numberSet.has(idx) || signedSet.has(idx)
        ? typeof val === 'number' && Number.isFinite(val)
          ? val
          : amanNilaiSelExcel(val)
        : amanNilaiSelExcel(val)
    )
    const row = ws.addRow(safeRow)
    row.height = 21
    const baseFill = i % 2 === 1 ? FILL_ZEBRA : FILL_WHITE

    for (let c = 0; c < colCount; c += 1) {
      const cell = row.getCell(c + 1)
      cell.border = BORDER_THIN
      cell.alignment = ALIGN_MAP[alignments[c]] || ALIGN_MAP.left

      if (c === statusColIndex) {
        const key = String(rawRow[c] ?? '').trim().toLowerCase()
        const st = STATUS_STYLE_MAP[key]
        if (st) {
          cell.fill = st.fill
          cell.font = st.font
          cell.alignment = ALIGN_MAP.center
        } else {
          cell.fill = baseFill
          cell.font = FONT_BODY
        }
      } else {
        cell.fill = baseFill
        cell.font = boldSet.has(c) ? FONT_BODY_BOLD : FONT_BODY
      }

      if (signedSet.has(c) && typeof safeRow[c] === 'number') {
        cell.numFmt = '+#,##0;-#,##0;0'
      } else if (numberSet.has(c) && typeof safeRow[c] === 'number') {
        cell.numFmt = '#,##0'
      } else if (textSet.has(c)) {
        cell.numFmt = '@'
      }
    }
  }

  ws.views = [{ state: 'frozen', ySplit: headerRowNum }]
  if (colCount > 0) {
    ws.autoFilter = {
      from: { row: headerRowNum, column: 1 },
      to: { row: headerRowNum, column: colCount },
    }
  }

  const buffer = await workbook.xlsx.writeBuffer()
  triggerDownloadBuffer(buffer, fileName)
  return { count: rows.length, fileName }
}

export async function downloadStyledTemplateExcel({
  fileName,
  sheetName = 'Template',
  headers = [],
  colWidths = [],
  textCols = [],
  numberCols = [],
  inputRowCount = 30,
  guideTitle = 'PANDUAN PENGISIAN TEMPLATE',
  guideColumns = [],
  guideNotes = [],
  exampleRows = [],
}) {
  const ExcelJS = await getExcelJS()
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'SIGKP'
  workbook.created = new Date()

  const ws = workbook.addWorksheet(String(sheetName).slice(0, 31), {
    properties: { defaultRowHeight: 21 },
  })

  const textSet = new Set(textCols)
  const numberSet = new Set(numberCols)

  ws.columns = headers.map((_, idx) => ({
    width: colWidths[idx] || 20,
  }))

  const headerRow = ws.addRow(headers)
  headerRow.height = 28
  headerRow.eachCell((cell, colNumber) => {
    const idx = colNumber - 1
    cell.font = FONT_HEADER
    cell.fill = FILL_TITLE
    cell.border = BORDER_HEADER
    cell.alignment = {
      vertical: 'middle',
      horizontal: numberSet.has(idx) ? 'right' : 'left',
      wrapText: true,
    }
  })

  for (let r = 0; r < inputRowCount; r += 1) {
    const emptyRow = ws.addRow(headers.map(() => ''))
    emptyRow.height = 21
    const fill = r % 2 === 1 ? FILL_ZEBRA : FILL_WHITE
    for (let c = 0; c < headers.length; c += 1) {
      const cell = emptyRow.getCell(c + 1)
      cell.font = FONT_BODY
      cell.fill = fill
      cell.border = BORDER_INPUT
      cell.alignment = numberSet.has(c) ? ALIGN_MAP.right : ALIGN_MAP.left
      if (textSet.has(c)) {
        cell.numFmt = '@'
      } else if (numberSet.has(c)) {
        cell.numFmt = '#,##0'
      }
    }
  }

  ws.views = [{ state: 'frozen', ySplit: 1 }]
  if (headers.length > 0) {
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: headers.length },
    }
  }

  if (guideColumns.length > 0 || guideNotes.length > 0 || exampleRows.length > 0) {
    const guide = workbook.addWorksheet('Panduan Pengisian')
    const guideColCount = Math.max(4, headers.length)
    guide.columns = Array.from({ length: guideColCount }, (_, idx) => ({
      width: idx === 0 ? 24 : idx === 1 ? 14 : idx === 2 ? 42 : 24,
    }))

    const titleRow = guide.addRow([guideTitle])
    guide.mergeCells(1, 1, 1, guideColCount)
    titleRow.height = 30
    titleRow.getCell(1).font = FONT_TITLE
    titleRow.getCell(1).fill = FILL_TITLE
    titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

    const infoRow = guide.addRow([
      'Isi data pada sheet pertama sesuai kolom header. Jangan mengubah nama kolom wajib.',
    ])
    guide.mergeCells(2, 1, 2, guideColCount)
    infoRow.height = 22
    infoRow.getCell(1).font = FONT_SUBTITLE
    infoRow.getCell(1).fill = FILL_SUBTITLE
    infoRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

    guide.addRow([]).height = 10

    if (guideColumns.length > 0) {
      const gHead = guide.addRow(['Nama Kolom', 'Sifat', 'Keterangan', 'Contoh Isi'])
      gHead.height = 24
      gHead.eachCell((cell) => {
        cell.font = FONT_HEADER
        cell.fill = FILL_HEADER
        cell.border = BORDER_HEADER
        cell.alignment = ALIGN_MAP.left
      })

      guideColumns.forEach((col, idx) => {
        const row = guide.addRow([col.name, col.required ? 'Wajib' : 'Opsional', col.desc, col.example])
        row.height = 22
        const fill = idx % 2 === 1 ? FILL_ZEBRA : FILL_WHITE
        for (let c = 1; c <= 4; c += 1) {
          const cell = row.getCell(c)
          cell.border = BORDER_THIN
          cell.fill = fill
          cell.font = c === 1 ? FONT_BODY_BOLD : FONT_BODY
          cell.alignment = c === 2 ? ALIGN_MAP.center : ALIGN_MAP.left
        }
        if (col.required) {
          row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.infoBg } }
          row.getCell(2).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLOR.infoText } }
        }
      })
    }

    if (guideNotes.length > 0) {
      guide.addRow([]).height = 10
      const noteHead = guide.addRow(['Catatan Penting'])
      guide.mergeCells(noteHead.number, 1, noteHead.number, guideColCount)
      noteHead.height = 24
      noteHead.getCell(1).font = FONT_HEADER
      noteHead.getCell(1).fill = FILL_HEADER
      noteHead.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

      guideNotes.forEach((note, idx) => {
        const nr = guide.addRow([`${idx + 1}. ${note}`])
        guide.mergeCells(nr.number, 1, nr.number, guideColCount)
        nr.height = 21
        nr.getCell(1).font = FONT_BODY
        nr.getCell(1).fill = idx % 2 === 1 ? FILL_ZEBRA : FILL_WHITE
        nr.getCell(1).border = BORDER_THIN
        nr.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
      })
    }

    if (exampleRows.length > 0) {
      guide.addRow([]).height = 10
      const exTitle = guide.addRow(['Contoh Data Siap Upload (Referensi)'])
      guide.mergeCells(exTitle.number, 1, exTitle.number, headers.length)
      exTitle.height = 24
      exTitle.getCell(1).font = FONT_HEADER
      exTitle.getCell(1).fill = FILL_TITLE
      exTitle.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

      const exHead = guide.addRow(headers)
      exHead.height = 24
      exHead.eachCell((cell) => {
        cell.font = FONT_HEADER
        cell.fill = FILL_HEADER
        cell.border = BORDER_HEADER
        cell.alignment = ALIGN_MAP.left
      })

      exampleRows.forEach((ex, idx) => {
        const er = guide.addRow(ex)
        er.height = 21
        const fill = idx % 2 === 1 ? FILL_ZEBRA : FILL_WHITE
        for (let c = 1; c <= headers.length; c += 1) {
          const cell = er.getCell(c)
          cell.font = FONT_BODY
          cell.fill = fill
          cell.border = BORDER_THIN
          cell.alignment = numberSet.has(c - 1) ? ALIGN_MAP.right : ALIGN_MAP.left
          if (textSet.has(c - 1)) cell.numFmt = '@'
        }
      })
    }
  }

  const buffer = await workbook.xlsx.writeBuffer()
  triggerDownloadBuffer(buffer, fileName)
}
