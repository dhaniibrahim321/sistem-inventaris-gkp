const crypto = require('crypto')
const AppError = require('../utils/AppError')
const penjualanModel = require('../models/penjualanModel')
const { sendSuccess } = require('../utils/response')
const {
  asyncHandler,
  parseIntStrict,
  isValidDate,
  requireString,
  todayInAppTimezone,
  maxJumlahTransaksi,
} = require('../utils/helpers')

const MAX_IMPORT_ROWS = 25000
const HASH_RE = /^[a-f0-9]{64}$/i
const DATETIME_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/

function cleanText(value) {
  return String(value ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeDateTime(raw) {
  if (!raw) return null
  const text = cleanText(raw).replace('T', ' ')
  if (!DATETIME_RE.test(text)) return null
  const datePart = text.slice(0, 10)
  return isValidDate(datePart) ? text : null
}

exports.checkImportPenjualan = asyncHandler(async (req, res) => {
  const body = req.body ?? {}

  const rawHash = typeof body.hash_file === 'string' ? body.hash_file.trim().toLowerCase() : ''
  const hashFile = HASH_RE.test(rawHash) ? rawHash : null

  const rawOrderNos = Array.isArray(body.order_nos) ? body.order_nos : []
  const rawSkus = Array.isArray(body.skus) ? body.skus : []

  if (rawOrderNos.length > MAX_IMPORT_ROWS || rawSkus.length > MAX_IMPORT_ROWS) {
    throw new AppError(
      `Jumlah data pemeriksaan melebihi batas maksimal ${MAX_IMPORT_ROWS.toLocaleString('id-ID')} baris.`,
      400
    )
  }

  const orderNos = rawOrderNos.map((v) => cleanText(v).slice(0, 80)).filter(Boolean)
  const skus = rawSkus.map((v) => cleanText(v).slice(0, 50)).filter(Boolean)

  const data = await penjualanModel.checkImportPreview({
    hashFile,
    orderNos,
    skus,
  })

  return sendSuccess(res, {
    message: 'Pemeriksaan data penjualan selesai.',
    data,
  })
})

exports.importPenjualan = asyncHandler(async (req, res) => {
  const body = req.body ?? {}

  const namaFile = requireString(body.nama_file, 'Nama file', { max: 255 })

  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new AppError('Daftar transaksi penjualan tidak boleh kosong.', 400)
  }
  if (body.items.length > MAX_IMPORT_ROWS) {
    throw new AppError(
      `Maksimal ${MAX_IMPORT_ROWS.toLocaleString('id-ID')} baris per sekali import.`,
      400
    )
  }

  let hashFile = typeof body.hash_file === 'string' ? body.hash_file.trim().toLowerCase() : ''
  if (!HASH_RE.test(hashFile)) {
    hashFile = crypto
      .createHash('sha256')
      .update(JSON.stringify({ namaFile, items: body.items }))
      .digest('hex')
  }

  const today = todayInAppTimezone()
  const maxQty = maxJumlahTransaksi()
  const normalizedItems = []
  const errors = []

  for (let i = 0; i < body.items.length; i += 1) {
    const raw = body.items[i] ?? {}
    const rowNumber = Number.isInteger(raw.row_number) && raw.row_number > 0 ? raw.row_number : i + 1
    const orderNo = cleanText(raw.order_no)
    const sku = cleanText(raw.sku)
    const qtyVal = parseIntStrict(raw.qty)
    const tanggalPenjualan = cleanText(raw.tanggal_penjualan) || today
    const waktuOrder = normalizeDateTime(raw.waktu_order)

    if (!orderNo) {
      errors.push({ row: rowNumber, sku, message: 'Order no wajib diisi.' })
      continue
    }
    if (orderNo.length > 80) {
      errors.push({ row: rowNumber, sku, message: 'Order no maksimal 80 karakter.' })
      continue
    }
    if (!sku) {
      errors.push({ row: rowNumber, sku: '', message: 'SKU wajib diisi.' })
      continue
    }
    if (sku.length > 50) {
      errors.push({ row: rowNumber, sku, message: 'SKU maksimal 50 karakter.' })
      continue
    }
    if (Number.isNaN(qtyVal) || qtyVal <= 0 || qtyVal > maxQty) {
      errors.push({
        row: rowNumber,
        sku,
        message: `Qty penjualan harus berupa bilangan bulat 1 sampai ${maxQty}.`,
      })
      continue
    }
    if (!isValidDate(tanggalPenjualan)) {
      errors.push({
        row: rowNumber,
        sku,
        message: 'Tanggal penjualan tidak valid (harus YYYY-MM-DD).',
      })
      continue
    }
    if (tanggalPenjualan > today) {
      errors.push({
        row: rowNumber,
        sku,
        message: 'Tanggal penjualan tidak boleh melebihi hari ini.',
      })
      continue
    }

    normalizedItems.push({
      row_number: rowNumber,
      order_no: orderNo,
      sku,
      qty: qtyVal,
      tanggal_penjualan: tanggalPenjualan,
      waktu_order: waktuOrder,
    })
  }

  if (errors.length > 0) {
    throw new AppError(
      `Ditemukan ${errors.length} baris transaksi tidak valid. Periksa kembali file sebelum menyimpan.`,
      400,
      { errors: errors.slice(0, 50) }
    )
  }

  const summary = await penjualanModel.importBatch({
    namaFile,
    hashFile,
    items: normalizedItems,
    idUser: req.user.id_user,
    userNama: req.user.nama,
  })

  return sendSuccess(res, {
    statusCode: 201,
    message: `Import penjualan berhasil: ${summary.jumlah_transaksi} transaksi (${summary.jumlah_sku} SKU), total -${summary.total_qty} pcs dipotong dari stok display.`,
    data: summary,
  })
})
