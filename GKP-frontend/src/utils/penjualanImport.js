import * as XLSX from 'xlsx'
import { downloadStyledTemplateExcel } from './styledExcel'
import {
  ekstrakMatrixSheet,
  hitungHashFile,
  nilaiTeksSel,
  normalisasiHeader,
  parseTanggalExcel,
  rapikanSpasi,
} from './excelImport.js'

const SALES_ALIASES = {
  orderNo: [
    'order no',
    'order number',
    'no order',
    'nomor order',
    'no transaksi',
    'nomor transaksi',
    'no struk',
    'no invoice',
    'invoice',
    'receipt no',
  ],
  orderTime: [
    'order time',
    'order date',
    'tanggal order',
    'waktu order',
    'tanggal transaksi',
    'tgl transaksi',
    'tanggal',
    'date',
  ],
  brand: [
    'brand',
    'merek',
    'merk',
    'brand name',
  ],
  nama: [
    'item name',
    'product name',
    'nama produk',
    'nama barang',
    'nama item',
    'product',
    'produk',
    'item',
  ],
  sku: [
    'item sku',
    'sku',
    'nomor sku',
    'no sku',
    'kode barang',
    'kode produk',
    'kode item',
    'barcode',
    'item code',
  ],
  qty: [
    'qty',
    'quantity',
    'jumlah',
    'jumlah terjual',
    'qty terjual',
    'kuantitas',
    'jml',
  ],
}

const WAREHOUSE_MARKERS = [
  'cek gudang',
  'fisik datang',
  'qty po',
  'jumlah po',
  'stok awal',
  'stock',
  'stok',
  'kedaluwarsa',
  'kadaluarsa',
  'expired',
  'exp date',
]

const NON_JUAL_BRAND_KEYWORDS = [
  'plastik',
  'nj (non jual)',
  'non jual',
  'paperbag',
  'paper bag',
  'packaging',
  'perlengkapan',
]

const NON_JUAL_NAME_KEYWORDS = [
  'kantong plastik',
  'paperbag',
  'paper bag',
  'kartu reseller',
]

export async function unduhTemplateImportPenjualan() {
  await downloadStyledTemplateExcel({
    fileName: 'Template_Import_Penjualan_SIGKP.xlsx',
    sheetName: 'Rekap Penjualan',
    headers: ['order no', 'order time', 'brand', 'item name', 'item sku', 'qty'],
    colWidths: [24, 22, 18, 36, 22, 12],
    textCols: [0, 1, 4],
    numberCols: [5],
    guideTitle: 'PANDUAN PENGISIAN — TEMPLATE IMPORT PENJUALAN (OLSERA)',
    guideColumns: [
      { name: 'order no', required: true, desc: 'Nomor nota / transaksi penjualan (dipakai mencegah duplikasi import).', example: 'ORD-20261209-001' },
      { name: 'order time', required: true, desc: 'Tanggal & waktu transaksi penjualan.', example: '2026-12-09 14:30' },
      { name: 'brand', required: false, desc: 'Nama brand produk.', example: 'Wardah' },
      { name: 'item name', required: false, desc: 'Nama produk yang terjual.', example: 'Wardah Lightening Face Wash 50ml' },
      { name: 'item sku', required: true, desc: 'Kode SKU / barcode produk sesuai sistem SIGKP.', example: '8993137691234' },
      { name: 'qty', required: true, desc: 'Jumlah pcs terjual (mengurangi Stok Display secara FIFO).', example: '2' },
    ],
    guideNotes: [
      'Anda dapat langsung meng-upload file rekap penjualan asli dari Olsera tanpa harus memindahkan ke template ini.',
      'Pemotongan stok otomatis dilakukan pada Stok Display mengikuti urutan kloter kedaluwarsa terdekat (FIFO).',
    ],
    exampleRows: [
      ['ORD-20261209-001', '2026-12-09 10:15', 'Acnes', 'Acnes Creamy Wash 100 gr', '8992821100309', 2],
      ['ORD-20261209-002', '2026-12-09 11:05', 'Azzura', 'Azzura Loose Powder 01 Light beige', '8998866108492', 1],
    ],
  })
}

function cocokFieldPenjualan(headerNorm, field) {
  const aliases = SALES_ALIASES[field] || []
  if (aliases.includes(headerNorm)) return 3
  for (const alias of aliases) {
    if (alias.length >= 4 && headerNorm.includes(alias)) return 1
  }
  return 0
}

function deteksiHeaderPenjualan(matrix) {
  const maxScan = Math.min(matrix.length, 20)
  let bestIndex = 0
  let bestScore = -1
  let bestMapping = {}

  for (let i = 0; i < maxScan; i += 1) {
    const cells = matrix[i].cells
    const mapping = {}
    const usedCols = new Set()
    let score = 0

    const fields = ['orderNo', 'sku', 'qty', 'orderTime', 'nama', 'brand']
    for (const field of fields) {
      let bestCol = -1
      let bestColScore = 0
      for (let c = 0; c < cells.length; c += 1) {
        if (usedCols.has(c)) continue
        const hNorm = normalisasiHeader(nilaiTeksSel(cells[c]))
        if (!hNorm) continue
        const s = cocokFieldPenjualan(hNorm, field)
        if (s > bestColScore) {
          bestColScore = s
          bestCol = c
        }
      }
      if (bestCol !== -1) {
        mapping[field] = bestCol
        usedCols.add(bestCol)
        score += bestColScore + (field === 'orderNo' || field === 'sku' || field === 'qty' ? 3 : 0)
      }
    }

    if (score > bestScore) {
      bestScore = score
      bestIndex = i
      bestMapping = mapping
    }
  }

  const headerRow = matrix[bestIndex] || { excelRow: 1, cells: [] }
  const headers = headerRow.cells.map((cell, idx) => {
    const label = nilaiTeksSel(cell)
    return {
      index: idx,
      label: label || `Kolom ${XLSX.utils.encode_col(idx)}`,
      normalized: normalisasiHeader(label),
    }
  })

  const punyaPenandaGudang = headers.some((h) =>
    WAREHOUSE_MARKERS.some((marker) => h.normalized === marker)
  )
  const peringatanFileGudang = bestMapping.orderNo === undefined && punyaPenandaGudang

  return {
    headerIndex: bestIndex,
    headerExcelRow: headerRow.excelRow,
    headers,
    mapping: {
      orderNo: bestMapping.orderNo ?? -1,
      orderTime: bestMapping.orderTime ?? -1,
      brand: bestMapping.brand ?? -1,
      nama: bestMapping.nama ?? -1,
      sku: bestMapping.sku ?? -1,
      qty: bestMapping.qty ?? -1,
    },
    score: bestScore,
    peringatanFileGudang,
  }
}

export function ekstrakDataSheetPenjualan(workbook, sheetName) {
  const sheet = workbook.Sheets[sheetName]
  const matrix = ekstrakMatrixSheet(sheet)
  if (matrix.length === 0) {
    return {
      sheetName,
      headers: [],
      rows: [],
      mapping: {
        orderNo: -1,
        orderTime: -1,
        brand: -1,
        nama: -1,
        sku: -1,
        qty: -1,
      },
      headerExcelRow: 1,
      peringatanFileGudang: false,
      score: 0,
    }
  }

  const detected = deteksiHeaderPenjualan(matrix)
  const dataRows = matrix.slice(detected.headerIndex + 1)

  return {
    sheetName,
    headers: detected.headers,
    rows: dataRows,
    mapping: detected.mapping,
    headerExcelRow: detected.headerExcelRow,
    peringatanFileGudang: detected.peringatanFileGudang,
    score: detected.score,
  }
}

export async function bacaWorkbookPenjualan(file) {
  const buffer = await file.arrayBuffer()
  const hashFile = await hitungHashFile(buffer)
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false })
  const sheetNames = workbook.SheetNames || []

  if (sheetNames.length === 0) {
    throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.')
  }

  let bestSheet = null
  for (const name of sheetNames) {
    const parsed = ekstrakDataSheetPenjualan(workbook, name)
    if (!bestSheet || parsed.score > bestSheet.score) {
      bestSheet = parsed
    }
  }

  return {
    workbook,
    hashFile,
    sheetNames,
    activeSheet: bestSheet,
  }
}

function parseQtyPenjualan(cell) {
  if (!cell || cell.type === 'empty') {
    return { valid: false, value: null, isNonPositive: false, rawText: '' }
  }
  if (cell.type === 'n' && Number.isFinite(cell.raw)) {
    if (Number.isInteger(cell.raw)) {
      return {
        valid: cell.raw > 0,
        value: cell.raw,
        isNonPositive: cell.raw <= 0,
        rawText: String(cell.raw),
      }
    }
    return { valid: false, value: null, isNonPositive: false, rawText: String(cell.raw) }
  }

  const text = rapikanSpasi(cell.text || String(cell.raw ?? ''))
  if (!text) return { valid: false, value: null, isNonPositive: false, rawText: '' }
  const cleaned = text.replace(/\s*(?:pcs|pc|unit|box|btl|botol)$/i, '').replace(/[.,\s]/g, '')
  if (/^-?\d+$/.test(cleaned)) {
    const n = Number(cleaned)
    if (Number.isSafeInteger(n)) {
      return {
        valid: n > 0,
        value: n,
        isNonPositive: n <= 0,
        rawText: text,
      }
    }
  }
  return { valid: false, value: null, isNonPositive: false, rawText: text }
}

function parseWaktuOrder(cell, fallbackDate) {
  if (!cell || cell.type === 'empty') {
    return { tanggal: fallbackDate, waktuOrder: null, rawText: '' }
  }

  if (cell.type === 'n' && Number.isFinite(cell.raw) && cell.raw > 20000 && cell.raw < 90000) {
    const parsed = XLSX.SSF.parse_date_code(cell.raw)
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const tanggal = `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`
      const hh = String(parsed.H || 0).padStart(2, '0')
      const mm = String(parsed.M || 0).padStart(2, '0')
      const ss = String(Math.floor(parsed.S || 0)).padStart(2, '0')
      return { tanggal, waktuOrder: `${tanggal} ${hh}:${mm}:${ss}`, rawText: cell.text || tanggal }
    }
  }

  const rawText = rapikanSpasi(cell.text || String(cell.raw ?? ''))
  if (!rawText) return { tanggal: fallbackDate, waktuOrder: null, rawText: '' }

  const dtMatch = rawText.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/)
  if (dtMatch) {
    const yyyy = dtMatch[1]
    const mo = String(Number(dtMatch[2])).padStart(2, '0')
    const dd = String(Number(dtMatch[3])).padStart(2, '0')
    const hh = String(Number(dtMatch[4])).padStart(2, '0')
    const mi = String(Number(dtMatch[5])).padStart(2, '0')
    const ss = String(Number(dtMatch[6] || 0)).padStart(2, '0')
    const tanggal = `${yyyy}-${mo}-${dd}`
    return { tanggal, waktuOrder: `${tanggal} ${hh}:${mi}:${ss}`, rawText }
  }

  const parsedDate = parseTanggalExcel(cell)
  if (parsedDate.valid && parsedDate.iso) {
    return { tanggal: parsedDate.iso, waktuOrder: null, rawText }
  }

  return { tanggal: fallbackDate, waktuOrder: null, rawText }
}

function apakahItemNonJual(brand, nama) {
  const bNorm = normalisasiHeader(brand)
  const nNorm = normalisasiHeader(nama)

  if (bNorm) {
    if (bNorm === 'nj') return true
    if (NON_JUAL_BRAND_KEYWORDS.some((kw) => bNorm === kw || bNorm.includes(kw))) {
      return true
    }
  }
  if (nNorm) {
    if (nNorm.startsWith('nj ')) return true
    if (NON_JUAL_NAME_KEYWORDS.some((kw) => nNorm.includes(kw))) {
      return true
    }
  }
  return false
}

export function ekstrakBarisMentahPenjualan(sheetData, fallbackDate) {
  if (!sheetData) return { rawRows: [], uniqueOrderNos: [], uniqueSkus: [] }
  const { rows = [], mapping } = sheetData
  const rawRows = []
  const orderSet = new Set()
  const skuSet = new Set()

  for (const rowObj of rows) {
    const cells = rowObj.cells || []
    const getCell = (colIdx) => (colIdx >= 0 && colIdx < cells.length ? cells[colIdx] : null)

    const orderNo = nilaiTeksSel(getCell(mapping.orderNo), { untukSku: true })
    const sku = nilaiTeksSel(getCell(mapping.sku), { untukSku: true })
    const nama = nilaiTeksSel(getCell(mapping.nama))
    const brand = nilaiTeksSel(getCell(mapping.brand))

    if (!orderNo && !sku && !nama) continue

    const qtyParsed = parseQtyPenjualan(getCell(mapping.qty))
    const waktuParsed = parseWaktuOrder(getCell(mapping.orderTime), fallbackDate)

    if (orderNo) orderSet.add(orderNo)
    if (sku) skuSet.add(sku)

    rawRows.push({
      rowNumber: rowObj.excelRow,
      orderNo,
      sku,
      nama,
      brand,
      qty: qtyParsed.value,
      qtyValid: qtyParsed.valid,
      isNonPositive: qtyParsed.isNonPositive,
      qtyRaw: qtyParsed.rawText,
      tanggalPenjualan: waktuParsed.tanggal,
      waktuOrder: waktuParsed.waktuOrder,
    })
  }

  return {
    rawRows,
    uniqueOrderNos: [...orderSet],
    uniqueSkus: [...skuSet],
  }
}

export function bangunPreviewPenjualan({
  rawRows = [],
  stockBySku = {},
  existingOrderSkus = [],
}) {
  const existingSet = new Set(
    existingOrderSkus.map((k) => String(k).trim().toLowerCase())
  )

  const skippedRows = []
  const groupedBySku = new Map()

  let jumlahDuplikat = 0
  let jumlahNonJual = 0
  let jumlahTidakTerdaftar = 0
  let jumlahPerluCek = 0

  for (const row of rawRows) {
    if (!row.orderNo || !row.sku) {
      jumlahPerluCek += 1
      skippedRows.push({
        ...row,
        kategori: 'perlu_cek',
        alasan: !row.orderNo ? 'Order no kosong' : 'SKU kosong',
      })
      continue
    }

    if (!row.qtyValid) {
      jumlahPerluCek += 1
      skippedRows.push({
        ...row,
        kategori: 'perlu_cek',
        alasan: row.isNonPositive
          ? `Retur / Qty ≤ 0 (${row.qtyRaw}) — cek manual`
          : `Qty tidak valid (${row.qtyRaw || 'kosong'})`,
      })
      continue
    }

    const orderKey = row.orderNo.toLowerCase()
    const skuKey = row.sku.toLowerCase()
    const pairKey = `${orderKey}||${skuKey}`

    if (existingSet.has(pairKey)) {
      jumlahDuplikat += 1
      skippedRows.push({
        ...row,
        kategori: 'duplikat',
        alasan: 'Nota & SKU sudah pernah di-import',
      })
      continue
    }

    const stockInfo = stockBySku[skuKey]
    if (!stockInfo) {
      const nonJual = apakahItemNonJual(row.brand, row.nama)
      if (nonJual) {
        jumlahNonJual += 1
        skippedRows.push({
          ...row,
          kategori: 'non_jual',
          alasan: 'Item non-jual / perlengkapan toko',
        })
      } else {
        jumlahTidakTerdaftar += 1
        skippedRows.push({
          ...row,
          kategori: 'tidak_terdaftar',
          alasan: 'SKU belum terdaftar di Kelola Data Barang',
        })
      }
      continue
    }

    if (!groupedBySku.has(skuKey)) {
      groupedBySku.set(skuKey, {
        skuKey,
        idBarang: stockInfo.id_barang,
        sku: stockInfo.sku,
        nama: stockInfo.nama_barang,
        varian: stockInfo.varian || '',
        brand: stockInfo.brand || '',
        stokDisplay: Number(stockInfo.stok_display || 0),
        stokGudang: Number(stockInfo.stok_gudang || 0),
        totalQty: 0,
        orderLinesMap: new Map(),
      })
    }

    const group = groupedBySku.get(skuKey)
    group.totalQty += row.qty
    const existingLine = group.orderLinesMap.get(pairKey)
    if (existingLine) {
      existingLine.qty += row.qty
    } else {
      group.orderLinesMap.set(pairKey, {
        row_number: row.rowNumber,
        order_no: row.orderNo,
        sku: stockInfo.sku,
        qty: row.qty,
        tanggal_penjualan: row.tanggalPenjualan,
        waktu_order: row.waktuOrder,
      })
    }
  }

  const skuRows = []
  const eligibleItems = []
  let skuSiap = 0
  let skuStokKurang = 0
  let transaksiSiap = 0
  let totalQtySiap = 0
  let totalQtyStokKurang = 0

  for (const group of groupedBySku.values()) {
    const orderLines = [...group.orderLinesMap.values()]
    const sisaDisplay = group.stokDisplay - group.totalQty
    const cukup = group.stokDisplay >= group.totalQty

    let keterangan = 'Siap dipotong secara FIFO'
    if (cukup) {
      skuSiap += 1
      transaksiSiap += orderLines.length
      totalQtySiap += group.totalQty
      for (const ln of orderLines) {
        eligibleItems.push(ln)
      }
    } else {
      skuStokKurang += 1
      totalQtyStokKurang += group.totalQty
      const kurang = group.totalQty - group.stokDisplay
      if (group.stokDisplay + group.stokGudang >= group.totalQty) {
        keterangan = `Display kurang ${kurang} pcs. Stok gudang masih ada ${group.stokGudang} pcs — pindahkan ke display dulu.`
      } else {
        keterangan = `Display kurang ${kurang} pcs (stok gudang hanya ${group.stokGudang} pcs) — periksa Stock Opname.`
      }
    }

    skuRows.push({
      id: group.skuKey,
      idBarang: group.idBarang,
      sku: group.sku,
      nama: group.nama,
      varian: group.varian,
      brand: group.brand,
      jumlahTransaksi: orderLines.length,
      totalQty: group.totalQty,
      stokDisplay: group.stokDisplay,
      stokGudang: group.stokGudang,
      sisaDisplay,
      status: cukup ? 'siap' : 'stok_kurang',
      keterangan,
    })
  }

  skuRows.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'stok_kurang' ? -1 : 1
    }
    return b.totalQty - a.totalQty
  })

  return {
    skuRows,
    skippedRows,
    eligibleItems,
    summary: {
      totalBarisFile: rawRows.length,
      totalSkuTerdaftar: skuRows.length,
      skuSiap,
      skuStokKurang,
      transaksiSiap,
      totalQtySiap,
      totalQtyStokKurang,
      jumlahDuplikat,
      jumlahNonJual,
      jumlahTidakTerdaftar,
      jumlahPerluCek,
      totalDilewati: skippedRows.length,
    },
  }
}
