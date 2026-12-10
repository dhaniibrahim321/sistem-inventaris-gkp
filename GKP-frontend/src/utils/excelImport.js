import * as XLSX from 'xlsx'
import { downloadStyledTemplateExcel } from './styledExcel'

const HEADER_ALIASES = {
  sku: [
    'sku',
    'nomor sku',
    'no sku',
    'scan sku',
    'kode barang',
    'kode produk',
    'kode item',
    'kode',
    'barcode',
    'item code',
    'product code',
    'plu',
    'no barang',
    'code',
  ],
  nama: [
    'product',
    'judul produk',
    'judul barang',
    'nama produk',
    'nama barang',
    'nama item',
    'produk',
    'barang',
    'item',
    'nama',
    'product name',
    'item name',
    'deskripsi',
    'description',
  ],
  brand: [
    'brand',
    'merek',
    'merk',
    'nama brand',
    'manufacturer',
    'brand name',
    'tipe produk',
  ],
  group: [
    'group',
    'grup',
    'product group',
    'kategori',
    'category',
  ],
  varian: [
    'variant',
    'varian',
    'nama varian',
    'nama variant',
    'variasi',
    'shade',
    'warna',
    'ukuran',
    'size',
    'rasa',
    'type',
    'tipe',
  ],
  qtyPrioritas: [
    'fisik datang',
    'cek gudang',
    'qty fisik',
    'qty datang',
    'qty diterima',
    'jumlah datang',
    'jumlah diterima',
    'fisik diterima',
  ],
  qty: [
    'stock',
    'stok',
    'qty',
    'quantity',
    'jumlah',
    'jumlah masuk',
    'kuantitas',
    'jml',
    'total stok',
    'saldo',
    'stok awal',
    'qty masuk',
  ],
  qtyFallback: [
    'qty po',
    'jumlah po',
  ],
  kedaluwarsa: [
    'kedaluwarsa',
    'kadaluarsa',
    'expired',
    'exp',
    'exp date',
    'expired date',
    'expiry',
    'expiry date',
    'tgl ed',
    'tanggal ed',
    'ed',
    'tgl expired',
    'tgl kadaluarsa',
    'tgl kedaluwarsa',
    'tanggal kadaluarsa',
    'tanggal kedaluwarsa',
    'best before',
  ],
  bonus: [
    'bonus',
    'free',
    'gratis',
    'hadiah',
    'giveaway',
    'ket bonus',
    'keterangan bonus',
    'qty bonus',
    'barang bonus',
  ],
}

const SIGNATURE_FOOTER_MARKERS = [
  'subtotal',
  'grand total',
  'dibuat oleh',
  'disetujui',
  'diperiksa oleh',
  'tanggal terima',
  'adm gudang',
  'admin billing',
]

const SALES_HEADER_MARKERS = [
  'no transaksi',
  'nomor transaksi',
  'no. transaksi',
  'invoice',
  'no invoice',
  'no struk',
  'receipt',
  'order no',
  'order number',
  'order time',
  'order source',
  'serve by',
  'sales name',
  'sales email',
  'kasir',
  'cashier',
  'grand total',
  'total bayar',
  'metode pembayaran',
  'payment method',
]

const WAREHOUSE_ONLY_MARKERS = [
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

const MONTH_MAP = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
}

export async function unduhTemplateImportExcel() {
  await downloadStyledTemplateExcel({
    fileName: 'Template_Import_Barang_Masuk_SIGKP.xlsx',
    sheetName: 'Import Barang Masuk',
    headers: ['SKU', 'Nama Produk', 'Varian', 'Brand', 'Stok', 'Tanggal Kedaluwarsa'],
    colWidths: [22, 36, 20, 18, 12, 22],
    textCols: [0, 5],
    numberCols: [4],
    guideTitle: 'PANDUAN PENGISIAN — TEMPLATE IMPORT BARANG MASUK SIGKP',
    guideColumns: [
      { name: 'SKU', required: true, desc: 'Kode unik / barcode produk (format teks agar 13 digit tidak berubah).', example: '8992821100309' },
      { name: 'Nama Produk', required: true, desc: 'Nama lengkap produk kosmetik.', example: 'Acnes Creamy Wash' },
      { name: 'Varian', required: false, desc: 'Ukuran, shade, atau varian produk (boleh kosong).', example: '100 gr' },
      { name: 'Brand', required: false, desc: 'Nama merek / brand produk.', example: 'Acnes' },
      { name: 'Stok', required: true, desc: 'Jumlah barang masuk ke gudang (bilangan bulat, boleh 0 untuk registrasi SKU).', example: '24' },
      { name: 'Tanggal Kedaluwarsa', required: false, desc: 'Format Bulan & Tahun (misal: Jan 2027, 01/2027, atau 2027-01). Boleh kosong.', example: 'Jan 2027' },
    ],
    guideNotes: [
      'Isi data langsung mulai baris ke-2 pada sheet "Import Barang Masuk" (baris contoh ada di bawah ini hanya sebagai referensi).',
      'Jika SKU belum terdaftar di sistem, produk otomatis dibuatkan sebagai data barang baru.',
      'Jika kolom Tanggal Kedaluwarsa dikosongkan, kloter tetap masuk dengan status "ED belum diisi" dan bisa dilengkapi nanti di menu Stok Barang.',
    ],
    exampleRows: [
      ['8992821100309', 'Acnes Creamy Wash', '100 gr', 'Acnes', 24, 'Jun 2027'],
      ['8998866108492', 'Azzura Loose Powder Fresh Look', '01 Light beige', 'Azzura', 12, 'Des 2027'],
    ],
  })
}

function sha256Fallback(buffer) {
  const bytes = new Uint8Array(buffer)
  const k = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ])
  let h0 = 0x6a09e667
  let h1 = 0xbb67ae85
  let h2 = 0x3c6ef372
  let h3 = 0xa54ff53a
  let h4 = 0x510e527f
  let h5 = 0x9b05688c
  let h6 = 0x1f83d9ab
  let h7 = 0x5be0cd19

  const bitLen = bytes.length * 8
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64
  const padded = new Uint8Array(paddedLen)
  padded.set(bytes)
  padded[bytes.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false)
  view.setUint32(paddedLen - 4, bitLen >>> 0, false)

  const w = new Uint32Array(64)
  const rotr = (v, n) => (v >>> n) | (v << (32 - n))

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false)
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }

    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4
    let f = h5
    let g = h6
    let h = h7

    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (h + s1 + ch + k[i] + w[i]) >>> 0
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (s0 + maj) >>> 0

      h = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }

    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
    h5 = (h5 + f) >>> 0
    h6 = (h6 + g) >>> 0
    h7 = (h7 + h) >>> 0
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('')
}

export async function hitungHashFile(arrayBuffer) {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const hashBuf = await crypto.subtle.digest('SHA-256', arrayBuffer)
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  return sha256Fallback(arrayBuffer)
}

export function normalisasiHeader(teks) {
  return String(teks ?? '')
    .toLowerCase()
    .replace(/[._\-/():]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function rapikanSpasi(teks) {
  return String(teks ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

function cocokFieldHeader(headerNorm, field) {
  if (field === 'qty') {
    if (HEADER_ALIASES.qtyPrioritas.includes(headerNorm)) return 5
    if (HEADER_ALIASES.qty.includes(headerNorm)) return 3
    if (HEADER_ALIASES.qtyFallback.includes(headerNorm)) return 2
    for (const alias of HEADER_ALIASES.qtyPrioritas) {
      if (headerNorm.includes(alias)) return 4
    }
    for (const alias of HEADER_ALIASES.qty) {
      if (alias.length >= 4 && headerNorm.includes(alias)) return 1
    }
    return 0
  }

  const aliases = HEADER_ALIASES[field] || []
  if (aliases.includes(headerNorm)) return 3
  for (const alias of aliases) {
    if (alias.length >= 4 && headerNorm.includes(alias)) return 1
  }
  return 0
}

export function ekstrakMatrixSheet(sheet) {
  const ref = sheet['!ref']
  if (!ref) return []
  const range = XLSX.utils.decode_range(ref)
  const matrix = []

  for (let r = range.s.r; r <= range.e.r; r += 1) {
    const row = []
    let hasContent = false
    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const addr = XLSX.utils.encode_cell({ r, c })
      const cell = sheet[addr]
      if (!cell || cell.v === undefined || cell.v === null || cell.v === '') {
        row.push({ raw: '', text: '', type: 'empty' })
      } else {
        hasContent = true
        const formatted = cell.w !== undefined && cell.w !== null ? String(cell.w) : String(cell.v)
        row.push({
          raw: cell.v,
          text: formatted,
          type: cell.t,
        })
      }
    }
    if (hasContent) {
      matrix.push({ excelRow: r + 1, cells: row })
    }
  }
  return matrix
}

export function nilaiTeksSel(cell, { untukSku = false } = {}) {
  if (!cell || cell.type === 'empty') return ''
  if (cell.type === 's') return rapikanSpasi(cell.raw)
  if (cell.type === 'n') {
    if (untukSku) {
      const trimmedW = String(cell.text ?? '').trim()
      if (trimmedW && !/[eE][+-]?\d/.test(trimmedW) && !trimmedW.includes(',')) {
        return rapikanSpasi(trimmedW)
      }
      if (Number.isFinite(cell.raw)) {
        return Number.isInteger(cell.raw) ? String(cell.raw) : String(Math.round(cell.raw))
      }
    }
    return rapikanSpasi(cell.text || String(cell.raw))
  }
  return rapikanSpasi(cell.text || String(cell.raw))
}

function bersihkanVarian(teks) {
  const cleaned = rapikanSpasi(teks)
  if (!cleaned || cleaned === '0' || cleaned === '-') return ''
  return cleaned
}

function apakahBarisFooterAtauKosong(cells, sku, namaExcel) {
  const semuaTeks = cells
    .map((c) => normalisasiHeader(nilaiTeksSel(c)))
    .filter(Boolean)

  if (semuaTeks.length === 0) return true

  const cocokTandaTangan = semuaTeks.some((teks) =>
    SIGNATURE_FOOTER_MARKERS.some((marker) => teks === marker || teks.startsWith(`${marker} `))
  )
  if (cocokTandaTangan) return true

  if (!sku && !namaExcel) return true

  if (!sku && (semuaTeks[0] === 'note' || semuaTeks[0] === 'catatan' || semuaTeks.includes('total'))) {
    return true
  }

  return false
}

function deteksiHeaderDanMapping(matrix) {
  const maxScan = Math.min(matrix.length, 30)
  let bestIndex = 0
  let bestScore = -1
  let bestMapping = {}

  for (let i = 0; i < maxScan; i += 1) {
    const cells = matrix[i].cells
    const mapping = {}
    const usedCols = new Set()
    let score = 0

    const fields = ['sku', 'nama', 'qty', 'brand', 'group', 'varian', 'kedaluwarsa', 'bonus']
    for (const field of fields) {
      let bestCol = -1
      let bestColScore = 0
      for (let c = 0; c < cells.length; c += 1) {
        if (usedCols.has(c)) continue
        const hNorm = normalisasiHeader(nilaiTeksSel(cells[c]))
        if (!hNorm) continue
        const s = cocokFieldHeader(hNorm, field)
        if (s > bestColScore) {
          bestColScore = s
          bestCol = c
        }
      }
      if (bestCol !== -1) {
        mapping[field] = bestCol
        usedCols.add(bestCol)
        score += bestColScore + (field === 'sku' || field === 'qty' || field === 'nama' ? 2 : 0)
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

  const punyaPenandaPenjualan = headers.some((h) =>
    SALES_HEADER_MARKERS.some((marker) => h.normalized === marker || h.normalized.includes(marker))
  )
  const punyaPenandaGudang = headers.some((h) =>
    WAREHOUSE_ONLY_MARKERS.some((marker) => h.normalized === marker)
  )
  const peringatanFilePenjualan = punyaPenandaPenjualan && !punyaPenandaGudang

  return {
    headerIndex: bestIndex,
    headerExcelRow: headerRow.excelRow,
    headers,
    mapping: {
      sku: bestMapping.sku ?? -1,
      nama: bestMapping.nama ?? -1,
      brand: bestMapping.brand ?? -1,
      group: bestMapping.group ?? -1,
      varian: bestMapping.varian ?? -1,
      qty: bestMapping.qty ?? -1,
      kedaluwarsa: bestMapping.kedaluwarsa ?? -1,
      bonus: bestMapping.bonus ?? -1,
    },
    score: bestScore,
    peringatanFilePenjualan,
  }
}

export function ekstrakDataSheet(workbook, sheetName) {
  const sheet = workbook.Sheets[sheetName]
  const matrix = ekstrakMatrixSheet(sheet)
  if (matrix.length === 0) {
    return {
      sheetName,
      headers: [],
      rows: [],
      mapping: {
        sku: -1,
        nama: -1,
        brand: -1,
        group: -1,
        varian: -1,
        qty: -1,
        kedaluwarsa: -1,
        bonus: -1,
      },
      headerExcelRow: 1,
      peringatanFilePenjualan: false,
      score: 0,
    }
  }

  const detected = deteksiHeaderDanMapping(matrix)
  const dataRows = matrix.slice(detected.headerIndex + 1)

  return {
    sheetName,
    headers: detected.headers,
    rows: dataRows,
    mapping: detected.mapping,
    headerExcelRow: detected.headerExcelRow,
    peringatanFilePenjualan: detected.peringatanFilePenjualan,
    score: detected.score,
  }
}

export async function bacaWorkbookExcel(file) {
  const buffer = await file.arrayBuffer()
  const hashFile = await hitungHashFile(buffer)
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false })
  const sheetNames = workbook.SheetNames || []

  if (sheetNames.length === 0) {
    throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.')
  }

  let bestSheet = null
  for (const name of sheetNames) {
    const parsed = ekstrakDataSheet(workbook, name)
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

function buatIsoTanggal(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null
  const dt = new Date(Date.UTC(year, month - 1, day))
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function hariTerakhirBulan(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function parseTanggalExcel(cell) {
  if (!cell || cell.type === 'empty') return { valid: true, iso: null, rawText: '' }

  if (cell.type === 'n' && Number.isFinite(cell.raw) && cell.raw > 20000 && cell.raw < 90000) {
    const parsed = XLSX.SSF.parse_date_code(cell.raw)
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const iso = buatIsoTanggal(parsed.y, parsed.m, parsed.d)
      if (iso) return { valid: true, iso, rawText: cell.text || iso }
    }
  }

  const rawText = rapikanSpasi(cell.text || String(cell.raw ?? ''))
  if (!rawText || rawText === '-') return { valid: true, iso: null, rawText: '' }

  let m = rawText.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/)
  if (m) {
    const iso = buatIsoTanggal(Number(m[1]), Number(m[2]), Number(m[3]))
    return iso ? { valid: true, iso, rawText } : { valid: false, iso: null, rawText }
  }

  m = rawText.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/)
  if (m) {
    const a = Number(m[1])
    const b = Number(m[2])
    let year = Number(m[3])
    if (year < 100) year += 2000
    const iso = a > 12 ? buatIsoTanggal(year, b, a) : b > 12 ? buatIsoTanggal(year, a, b) : buatIsoTanggal(year, b, a)
    return iso ? { valid: true, iso, rawText } : { valid: false, iso: null, rawText }
  }

  m = rawText.match(/^(\d{1,2})[-/.](\d{4})$/)
  if (m) {
    const month = Number(m[1])
    const year = Number(m[2])
    const iso = buatIsoTanggal(year, month, hariTerakhirBulan(year, month))
    return iso ? { valid: true, iso, rawText } : { valid: false, iso: null, rawText }
  }

  m = rawText.match(/^(\d{1,2})[-/.](\d{2})$/)
  if (m) {
    const month = Number(m[1])
    const year = 2000 + Number(m[2])
    const iso = buatIsoTanggal(year, month, hariTerakhirBulan(year, month))
    return iso ? { valid: true, iso, rawText } : { valid: false, iso: null, rawText }
  }

  m = rawText.match(/^(\d{4})[-/.](\d{1,2})$/)
  if (m) {
    const year = Number(m[1])
    const month = Number(m[2])
    const iso = buatIsoTanggal(year, month, hariTerakhirBulan(year, month))
    return iso ? { valid: true, iso, rawText } : { valid: false, iso: null, rawText }
  }

  m = rawText.toLowerCase().match(/^(\d{1,2})[\s\-/.]+([a-z]+)[\s\-/.]+(\d{2,4})$/)
  if (m && MONTH_MAP[m[2]]) {
    let year = Number(m[3])
    if (year < 100) year += 2000
    const iso = buatIsoTanggal(year, MONTH_MAP[m[2]], Number(m[1]))
    return iso ? { valid: true, iso, rawText } : { valid: false, iso: null, rawText }
  }

  m = rawText.toLowerCase().match(/^([a-z]+)[\s\-/.]+(\d{2,4})$/)
  if (m && MONTH_MAP[m[1]]) {
    let year = Number(m[2])
    if (year < 100) year += 2000
    const month = MONTH_MAP[m[1]]
    const iso = buatIsoTanggal(year, month, hariTerakhirBulan(year, month))
    return iso ? { valid: true, iso, rawText } : { valid: false, iso: null, rawText }
  }

  return { valid: false, iso: null, rawText }
}

function parseQtyExcel(cell) {
  if (!cell || cell.type === 'empty') return { valid: false, value: null, rawText: '' }
  if (cell.type === 'n' && Number.isFinite(cell.raw)) {
    if (Number.isInteger(cell.raw) && cell.raw >= 0) {
      return { valid: true, value: cell.raw, rawText: String(cell.raw) }
    }
    return { valid: false, value: null, rawText: String(cell.raw) }
  }
  const text = rapikanSpasi(cell.text || String(cell.raw ?? ''))
  if (!text) return { valid: false, value: null, rawText: '' }
  const cleaned = text.replace(/[^\d-]/g, '')
  if (/^\d+$/.test(cleaned) && /^[\d.,\s]+(?:\s*(?:pcs|pc|unit|box|btl|botol))?$/i.test(text)) {
    const normalized = text.replace(/\s*(?:pcs|pc|unit|box|btl|botol)$/i, '').replace(/[.,\s]/g, '')
    if (/^\d+$/.test(normalized)) {
      const n = Number(normalized)
      if (Number.isSafeInteger(n) && n >= 0) {
        return { valid: true, value: n, rawText: text }
      }
    }
  }
  return { valid: false, value: null, rawText: text }
}

function parseBonusExcel(cell) {
  if (!cell || cell.type === 'empty') return { rawText: '', qty: 0 }
  const rawText = nilaiTeksSel(cell)
  if (!rawText || rawText === '-' || rawText === '0') return { rawText: '', qty: 0 }
  const qtyParsed = parseQtyExcel(cell)
  if (qtyParsed.valid && qtyParsed.value > 0) {
    return { rawText, qty: qtyParsed.value }
  }
  return { rawText, qty: 0 }
}

export function bangunPreviewImport({
  rows = [],
  mapping,
  existingBarang = [],
  tanggalMasuk,
  today,
  bonusMode = 'catatan',
}) {
  const existingMap = new Map()
  const brandCaseMap = new Map()

  for (const item of existingBarang) {
    const skuKey = String(item.sku ?? '').trim().toLowerCase()
    if (skuKey) existingMap.set(skuKey, item)
    const brandVal = String(item.brand ?? '').trim()
    if (brandVal && !brandCaseMap.has(brandVal.toLowerCase())) {
      brandCaseMap.set(brandVal.toLowerCase(), brandVal)
    }
  }

  const batchNewSkuMap = new Map()
  const previewRows = []

  let barisValid = 0
  let barisError = 0
  let barisPeringatan = 0
  let barangBaru = 0
  let barangLama = 0
  let kloterBaru = 0
  let barisStokNol = 0
  let totalQty = 0
  let tanpaEd = 0
  let barisDilewatiFooter = 0

  for (const rowObj of rows) {
    const cells = rowObj.cells || []
    const getCell = (colIdx) => (colIdx >= 0 && colIdx < cells.length ? cells[colIdx] : null)

    const sku = nilaiTeksSel(getCell(mapping.sku), { untukSku: true })
    const namaExcel = nilaiTeksSel(getCell(mapping.nama))

    if (apakahBarisFooterAtauKosong(cells, sku, namaExcel)) {
      barisDilewatiFooter += 1
      continue
    }

    const brandRaw = nilaiTeksSel(getCell(mapping.brand))
    const groupRaw = nilaiTeksSel(getCell(mapping.group))
    const brandCandidate = brandRaw || groupRaw
    const varian = bersihkanVarian(nilaiTeksSel(getCell(mapping.varian)))
    const qtyParsed = parseQtyExcel(getCell(mapping.qty))
    const bonusParsed = mapping.bonus >= 0
      ? parseBonusExcel(getCell(mapping.bonus))
      : { rawText: '', qty: 0 }
    const edParsed = mapping.kedaluwarsa >= 0
      ? parseTanggalExcel(getCell(mapping.kedaluwarsa))
      : { valid: true, iso: null, rawText: '' }

    const errors = []
    const warnings = []

    const skuKey = sku.toLowerCase()
    const existing = skuKey ? existingMap.get(skuKey) : null
    const seenInBatch = skuKey ? batchNewSkuMap.get(skuKey) : null
    const isExisting = Boolean(existing)
    const isNewBarang = !isExisting && !seenInBatch

    if (!sku) {
      errors.push('SKU kosong')
    } else if (sku.length > 50) {
      errors.push('SKU lebih dari 50 karakter')
    }

    const namaFinal = existing ? existing.nama : (namaExcel || seenInBatch?.nama || '')
    if (!namaFinal) {
      errors.push('Nama produk kosong untuk SKU baru')
    } else if (namaFinal.length > 150) {
      errors.push('Nama produk lebih dari 150 karakter')
    }

    if (varian.length > 100) {
      errors.push('Varian lebih dari 100 karakter')
    }

    let brandFinal = existing ? (existing.brand || '') : brandCandidate
    if (!existing && brandFinal) {
      const bKey = brandFinal.toLowerCase()
      if (brandCaseMap.has(bKey)) {
        brandFinal = brandCaseMap.get(bKey)
      }
    }
    if (brandFinal.length > 100) {
      errors.push('Brand lebih dari 100 karakter')
    }

    if (!qtyParsed.valid) {
      errors.push(qtyParsed.rawText ? `Qty tidak valid (${qtyParsed.rawText})` : 'Qty kosong')
    }

    if (!edParsed.valid) {
      errors.push(`Format ED tidak valid (${edParsed.rawText})`)
    }

    let qtyFinal = qtyParsed.valid ? qtyParsed.value : null
    const catatanParts = []

    if (bonusParsed.rawText) {
      if (bonusMode === 'stok' && bonusParsed.qty > 0 && qtyFinal !== null) {
        qtyFinal += bonusParsed.qty
        catatanParts.push(`Termasuk bonus jual +${bonusParsed.qty}`)
      } else {
        catatanParts.push(`Bonus non-stok: ${bonusParsed.rawText}`)
      }
    }

    const catatanFinal = catatanParts.join(' | ')

    if (errors.length === 0) {
      if (isExisting && namaExcel && namaExcel.toLowerCase() !== String(existing.nama ?? '').trim().toLowerCase()) {
        warnings.push('Nama di Excel berbeda; tetap memakai nama di sistem')
      }
      if (edParsed.iso) {
        if (today && edParsed.iso < today) {
          warnings.push('Tanggal kedaluwarsa sudah lewat')
        } else if (tanggalMasuk && edParsed.iso <= tanggalMasuk) {
          warnings.push('Tanggal ED lebih awal/sama dengan tanggal masuk')
        }
      }
      if (qtyFinal === 0) {
        warnings.push(
          isExisting
            ? 'Stok 0 (SKU sudah terdaftar, tidak membuat kloter)'
            : 'Stok 0 (hanya daftar ke Kelola Data Barang)'
        )
      }
    }

    let status = 'lama'
    if (errors.length > 0) {
      status = 'error'
      barisError += 1
    } else {
      barisValid += 1
      if (warnings.length > 0) {
        status = 'warning'
        barisPeringatan += 1
      } else if (isNewBarang) {
        status = 'baru'
      } else {
        status = 'lama'
      }

      if (isNewBarang) {
        barangBaru += 1
        batchNewSkuMap.set(skuKey, { nama: namaFinal, brand: brandFinal, varian })
        if (brandFinal && !brandCaseMap.has(brandFinal.toLowerCase())) {
          brandCaseMap.set(brandFinal.toLowerCase(), brandFinal)
        }
      } else {
        barangLama += 1
      }

      if (qtyFinal > 0) {
        kloterBaru += 1
        totalQty += qtyFinal
        if (!edParsed.iso) tanpaEd += 1
      } else {
        barisStokNol += 1
      }
    }

    previewRows.push({
      rowNumber: rowObj.excelRow,
      sku,
      nama: namaFinal,
      namaExcel,
      brand: brandFinal,
      varian: existing ? (existing.varian || '') : varian,
      qty: qtyFinal !== null ? qtyFinal : qtyParsed.rawText,
      qtyNumber: qtyFinal,
      bonusText: bonusParsed.rawText,
      tanggalKedaluwarsa: edParsed.iso,
      edRaw: edParsed.rawText,
      catatan: catatanFinal,
      isNewBarang,
      isExisting,
      stokNol: qtyFinal === 0,
      status,
      errors,
      warnings,
    })
  }

  return {
    rows: previewRows,
    summary: {
      totalBaris: previewRows.length,
      barisValid,
      barisError,
      barisPeringatan,
      barangBaru,
      barangLama,
      kloterBaru,
      barisStokNol,
      totalQty,
      tanpaEd,
      barisDilewatiFooter,
    },
  }
}
