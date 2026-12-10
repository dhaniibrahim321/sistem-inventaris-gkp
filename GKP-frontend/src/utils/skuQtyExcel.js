import * as XLSX from 'xlsx'
import {
  ekstrakMatrixSheet,
  hitungHashFile,
  nilaiTeksSel,
  normalisasiHeader,
  rapikanSpasi,
} from './excelImport.js'
import {
  downloadStyledReportExcel,
  downloadStyledTemplateExcel,
} from './styledExcel'

const SKU_ALIASES = [
  'sku',
  'nomor sku',
  'no sku',
  'scan sku',
  'kode barang',
  'kode produk',
  'kode item',
  'kode',
  'barcode',
  'plu',
]

const NAMA_ALIASES = [
  'judul produk',
  'nama produk',
  'nama barang',
  'product',
  'produk',
  'barang',
  'nama',
  'item',
]

const BRAND_ALIASES = ['brand', 'nama brand', 'merk', 'merek']

const VARIAN_ALIASES = ['varian', 'variant', 'nama varian', 'variasi', 'shade', 'warna', 'ukuran']

const QTY_CABANG_TOP_ALIASES = [
  'qty fisik cab',
  'qty fisik cabang',
  'fisik cab',
  'fisik cabang',
  'qty cabang',
  'scan cabang',
  'cek cabang',
  'qty diterima',
]

const QTY_PRIORITY_ALIASES = [
  'qty fisik',
  'qty pindah',
  'qty transfer',
  'qty retur',
  'qty keluar',
  'jumlah pindah',
  'jumlah transfer',
  'jumlah retur',
  'jumlah keluar',
]

const QTY_FALLBACK_ALIASES = ['qty', 'quantity', 'jumlah', 'kuantitas', 'jml', 'qty trf', 'stok', 'stock', 'fisik']

const PUSAT_ONLY_HEADER_MARKERS = ['stok pusat', 'scan sku pusat']

const FOOTER_MARKERS = ['subtotal', 'grand total', 'dibuat oleh', 'disetujui', 'diperiksa oleh']

function scoreHeader(norm, aliases) {
  if (aliases.includes(norm)) return 3
  for (const a of aliases) {
    if (a.length >= 4 && norm.includes(a)) return 1
  }
  return 0
}

function splitHeaderBlocks(cells) {
  const blocks = []
  let start = -1
  for (let c = 0; c < cells.length; c += 1) {
    const text = normalisasiHeader(nilaiTeksSel(cells[c]))
    if (text) {
      if (start === -1) start = c
    } else if (start !== -1) {
      blocks.push([start, c - 1])
      start = -1
    }
  }
  if (start !== -1) blocks.push([start, cells.length - 1])
  return blocks
}

function scoreHeaderRange(cells, startCol, endCol) {
  const used = new Set()
  const map = { sku: -1, nama: -1, brand: -1, varian: -1, qty: -1 }
  let total = 0

  const specs = [
    ['sku', SKU_ALIASES, 2],
    ['qty', [...QTY_CABANG_TOP_ALIASES, ...QTY_PRIORITY_ALIASES, ...QTY_FALLBACK_ALIASES], 2],
    ['nama', NAMA_ALIASES, 1],
    ['brand', BRAND_ALIASES, 1],
    ['varian', VARIAN_ALIASES, 1],
  ]

  for (const [field, aliases, bonus] of specs) {
    let bestCol = -1
    let bestColScore = 0
    for (let c = startCol; c <= endCol; c += 1) {
      if (used.has(c)) continue
      const norm = normalisasiHeader(nilaiTeksSel(cells[c]))
      if (!norm) continue
      let s = 0
      if (field === 'qty') {
        if (QTY_CABANG_TOP_ALIASES.includes(norm)) s = 12
        else if (QTY_CABANG_TOP_ALIASES.some((a) => norm.includes(a))) s = 10
        else if (QTY_PRIORITY_ALIASES.includes(norm)) s = 6
        else if (QTY_PRIORITY_ALIASES.some((a) => norm.includes(a))) s = 5
        else if (QTY_FALLBACK_ALIASES.includes(norm)) s = 3
        else {
          for (const a of QTY_FALLBACK_ALIASES) if (a.length >= 4 && norm.includes(a)) s = Math.max(s, 1)
        }
      } else {
        s = scoreHeader(norm, aliases)
      }
      if (s > bestColScore) {
        bestColScore = s
        bestCol = c
      }
    }
    if (bestCol !== -1) {
      map[field] = bestCol
      used.add(bestCol)
      total += bestColScore + bonus
    }
  }

  return { map, total }
}

function detectSheet(workbook, sheetName) {
  const sheet = workbook.Sheets[sheetName]
  const matrix = ekstrakMatrixSheet(sheet)
  if (matrix.length === 0) {
    return { sheetName, headerRow: 1, rows: [], mapping: { sku: -1, nama: -1, brand: -1, varian: -1, qty: -1 }, headerLabels: { sku: '', qty: '' }, score: 0 }
  }

  const maxScan = Math.min(matrix.length, 30)
  let bestIdx = 0
  let bestScore = -1
  let bestMap = { sku: -1, nama: -1, brand: -1, varian: -1, qty: -1 }

  for (let i = 0; i < maxScan; i += 1) {
    const cells = matrix[i].cells
    const blocks = splitHeaderBlocks(cells)
    const candidates = blocks.length > 0 ? blocks : [[0, Math.max(0, cells.length - 1)]]

    let rowBest = null
    for (const [startCol, endCol] of candidates) {
      const res = scoreHeaderRange(cells, startCol, endCol)
      const validBonus = res.map.sku >= 0 && res.map.qty >= 0 ? 10 : 0
      const effectiveScore = res.total + validBonus
      if (!rowBest || effectiveScore > rowBest.effectiveScore) {
        rowBest = { ...res, effectiveScore }
      }
    }

    if (!rowBest || (rowBest.map.sku < 0 || rowBest.map.qty < 0)) {
      const fullRes = scoreHeaderRange(cells, 0, Math.max(0, cells.length - 1))
      if (!rowBest || fullRes.total > rowBest.effectiveScore) {
        rowBest = { ...fullRes, effectiveScore: fullRes.total }
      }
    }

    if (rowBest && rowBest.effectiveScore > bestScore) {
      bestScore = rowBest.effectiveScore
      bestIdx = i
      bestMap = rowBest.map
    }
  }

  const headerCells = matrix[bestIdx]?.cells || []
  const normalizedRowHeaders = headerCells
    .map((c) => normalisasiHeader(nilaiTeksSel(c)))
    .filter(Boolean)
  const hasQtyFisikCab = normalizedRowHeaders.some(
    (h) => QTY_CABANG_TOP_ALIASES.includes(h) || QTY_CABANG_TOP_ALIASES.some((a) => h.includes(a))
  )
  const hasPusatMarker = normalizedRowHeaders.some((h) => PUSAT_ONLY_HEADER_MARKERS.includes(h))
  const isSheetScanPusat = hasPusatMarker && !hasQtyFisikCab

  const headerLabels = {
    sku: bestMap.sku >= 0 ? nilaiTeksSel(headerCells[bestMap.sku]) : '',
    qty: bestMap.qty >= 0 ? nilaiTeksSel(headerCells[bestMap.qty]) : '',
  }

  return {
    sheetName,
    headerRow: matrix[bestIdx]?.excelRow || 1,
    rows: matrix.slice(bestIdx + 1),
    mapping: bestMap,
    headerLabels,
    isSheetScanPusat,
    score: bestScore,
  }
}

function parsePositiveQty(cell) {
  if (!cell || cell.type === 'empty') return null
  if (cell.type === 'n' && Number.isFinite(cell.raw)) {
    return Number.isInteger(cell.raw) && cell.raw >= 0 ? cell.raw : null
  }
  const text = rapikanSpasi(cell.text || String(cell.raw ?? ''))
  if (!text) return null
  const normalized = text.replace(/\s*(?:pcs|pc|unit|box|btl|botol)$/i, '').replace(/[.,\s]/g, '')
  if (/^\d+$/.test(normalized)) {
    const n = Number(normalized)
    return Number.isSafeInteger(n) && n >= 0 ? n : null
  }
  return null
}

export async function parseSkuQtyExcel(file) {
  const buffer = await file.arrayBuffer()
  const hashFile = await hitungHashFile(buffer)
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false })
  const sheetNames = workbook.SheetNames || []
  if (sheetNames.length === 0) {
    throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.')
  }

  const parsedSheets = {}
  let best = null
  for (const name of sheetNames) {
    const parsed = detectSheet(workbook, name)
    parsedSheets[name] = parsed
    const parsedValid = parsed.mapping.sku >= 0 && parsed.mapping.qty >= 0
    const bestValid = best ? best.mapping.sku >= 0 && best.mapping.qty >= 0 : false
    if (
      !best ||
      (best.isSheetScanPusat && !parsed.isSheetScanPusat && parsedValid) ||
      (bestValid === parsedValid &&
        best.isSheetScanPusat === parsed.isSheetScanPusat &&
        parsed.score > best.score) ||
      (!bestValid && parsedValid)
    ) {
      best = parsed
    }
  }

  return {
    hashFile,
    sheetNames,
    activeSheetName: best.sheetName,
    sheets: parsedSheets,
  }
}

export function extractSkuQtyItems(sheetInfo) {
  const { rows, mapping, headerLabels = {}, isSheetScanPusat = false } = sheetInfo
  if (mapping.sku < 0 || mapping.qty < 0) {
    return {
      validMapping: false,
      headerLabels,
      isSheetScanPusat,
      items: [],
      invalidRows: [],
      skippedZero: 0,
    }
  }

  const merged = new Map()
  const invalidRows = []
  let skippedZero = 0

  for (const r of rows) {
    const cells = r.cells
    const semuaTeks = cells.map((c) => normalisasiHeader(nilaiTeksSel(c))).filter(Boolean)
    if (semuaTeks.length === 0) continue
    if (semuaTeks.some((t) => FOOTER_MARKERS.some((m) => t === m || t.startsWith(`${m} `)))) continue

    const sku = nilaiTeksSel(cells[mapping.sku], { untukSku: true })
    const nama = mapping.nama >= 0 ? nilaiTeksSel(cells[mapping.nama]) : ''
    const brand = mapping.brand >= 0 ? nilaiTeksSel(cells[mapping.brand]) : ''
    const varianRaw = mapping.varian >= 0 ? nilaiTeksSel(cells[mapping.varian]) : ''
    const varian = varianRaw && varianRaw !== '-' && varianRaw !== '0' ? varianRaw : ''
    const qty = parsePositiveQty(cells[mapping.qty])

    if (!sku && !nama) continue
    if (!sku) {
      invalidRows.push({ row: r.excelRow, sku: '', message: 'SKU kosong.' })
      continue
    }
    if (qty === null) {
      invalidRows.push({ row: r.excelRow, sku, message: 'Qty tidak valid (harus angka bulat).' })
      continue
    }
    if (qty === 0) {
      skippedZero += 1
      continue
    }

    const key = sku.toLowerCase()
    const prev = merged.get(key)
    if (prev) {
      prev.qty += qty
    } else {
      merged.set(key, {
        sku,
        nama_barang: nama,
        brand,
        varian,
        qty,
      })
    }
  }

  return {
    validMapping: true,
    headerLabels,
    isSheetScanPusat,
    items: [...merged.values()],
    invalidRows,
    skippedZero,
  }
}

export async function unduhTemplatePergerakanExcel() {
  await downloadStyledTemplateExcel({
    fileName: 'Template_Import_Pergerakan_Display_SIGKP.xlsx',
    sheetName: 'Pergerakan Display',
    headers: ['SKU', 'Brand', 'Varian', 'Qty'],
    colWidths: [24, 22, 24, 14],
    textCols: [0],
    numberCols: [3],
    guideTitle: 'PANDUAN PENGISIAN — TEMPLATE PERGERAKAN GUDANG KE DISPLAY',
    guideColumns: [
      { name: 'SKU', required: true, desc: 'Kode SKU / barcode produk sesuai data barang SIGKP.', example: '8992821100309' },
      { name: 'Brand', required: false, desc: 'Nama brand produk (bantu pengecekan manual).', example: 'Acnes' },
      { name: 'Varian', required: false, desc: 'Varian atau ukuran produk.', example: '100 gr' },
      { name: 'Qty', required: true, desc: 'Jumlah pcs yang dipindahkan dari Gudang ke Display (bilangan bulat > 0).', example: '6' },
    ],
    guideNotes: [
      'Isi data mulai baris ke-2 pada sheet "Pergerakan Display". Kolom SKU sudah diformat sebagai teks.',
      'Sistem otomatis memindahkan stok dari kloter gudang dengan tanggal kedaluwarsa terdekat (FIFO).',
    ],
    exampleRows: [
      ['8992821100309', 'Acnes', '100 gr', 6],
      ['8998866108492', 'Azzura', '01 Light beige', 4],
    ],
  })
}

export async function unduhTemplateTransferExcel() {
  await downloadStyledTemplateExcel({
    fileName: 'Template_Import_Transfer_Cabang_SIGKP.xlsx',
    sheetName: 'Transfer Cabang',
    headers: ['SKU', 'Brand', 'Varian', 'Qty'],
    colWidths: [24, 22, 24, 14],
    textCols: [0],
    numberCols: [3],
    guideTitle: 'PANDUAN PENGISIAN — TEMPLATE TRANSFER CABANG SIGKP',
    guideColumns: [
      { name: 'SKU', required: true, desc: 'Kode SKU / barcode produk sesuai data barang SIGKP.', example: '8992821100309' },
      { name: 'Brand', required: false, desc: 'Nama brand produk.', example: 'Acnes' },
      { name: 'Varian', required: false, desc: 'Varian atau ukuran produk.', example: '100 gr' },
      { name: 'Qty', required: true, desc: 'Jumlah qty fisik yang diterima cabang (bilangan bulat > 0).', example: '5' },
    ],
    guideNotes: [
      'Anda juga dapat langsung meng-upload file Excel mentah Scan Cabang dari GKP tanpa harus menyalin ke template ini.',
      'Sistem otomatis mendahulukan pemotongan stok Gudang secara FIFO, lalu Display jika Gudang kurang.',
    ],
    exampleRows: [
      ['8992821100309', 'Acnes', '100 gr', 5],
      ['8998866108492', 'Azzura', '01 Light beige', 3],
    ],
  })
}

export async function unduhTemplateReturExcel() {
  await downloadStyledTemplateExcel({
    fileName: 'Template_Import_Retur_Barang_Rusak_SIGKP.xlsx',
    sheetName: 'Retur & Barang Rusak',
    headers: ['SKU', 'Nama Produk', 'Varian', 'Qty'],
    colWidths: [24, 34, 22, 14],
    textCols: [0],
    numberCols: [3],
    guideTitle: 'PANDUAN PENGISIAN — TEMPLATE RETUR & BARANG RUSAK SIGKP',
    guideColumns: [
      { name: 'SKU', required: true, desc: 'Kode SKU / barcode produk sesuai data barang SIGKP.', example: '8992821100309' },
      { name: 'Nama Produk', required: false, desc: 'Nama produk (bantu pengecekan manual).', example: 'Acnes Creamy Wash' },
      { name: 'Varian', required: false, desc: 'Varian atau ukuran produk.', example: '100 gr' },
      { name: 'Qty', required: true, desc: 'Jumlah pcs barang retur/rusak yang dikeluarkan (bilangan bulat > 0).', example: '3' },
    ],
    guideNotes: [
      'Anda juga dapat langsung meng-upload file CSV mentah stok keluar dari GKP (kolom product, variant, sku, qty) tanpa perlu Text to Columns.',
      'Pilih Kategori (Retur ke Supplier / Barang Rusak) dan Sumber Stok (Gudang / Display) pada form sebelum klik Proses Import.',
    ],
    exampleRows: [
      ['8992821100309', 'Acnes Creamy Wash', '100 gr', 3],
      ['8998866108492', 'Azzura Loose Powder Fresh Look', '01 Light beige', 2],
    ],
  })
}

export async function unduhDaftarSkuKurangExcel(rows, namaFilePrefix = 'Daftar_SKU_Stok_Kurang') {
  const headers = ['No', 'SKU', 'Nama Produk', 'Varian', 'Qty Diminta', 'Stok Tersedia', 'Keterangan']
  const body = (rows || []).map((r, idx) => [
    idx + 1,
    r.sku || '-',
    r.nama_barang || '-',
    r.varian || '-',
    Number(r.qty ?? r.butuh ?? 0),
    Number(r.stok_tersedia ?? r.stok_gudang_tersedia ?? r.tersedia ?? 0),
    r.alasan || 'Stok tidak mencukupi',
  ])

  await downloadStyledReportExcel({
    fileName: `${namaFilePrefix}.xlsx`,
    sheetName: 'Stok Kurang',
    title: 'DAFTAR SKU DENGAN STOK TIDAK MENCUKUPI',
    subtitle: `Total ${body.length.toLocaleString('id-ID')} SKU dilewati • Diunduh ${new Date().toLocaleString('id-ID')}`,
    headers,
    rows: body,
    colWidths: [6, 20, 34, 20, 14, 15, 38],
    alignments: ['center', 'left', 'left', 'left', 'right', 'right', 'left'],
    numberCols: [0, 4, 5],
    textCols: [1],
    boldCols: [4],
  })
}
