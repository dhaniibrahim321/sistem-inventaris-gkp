const crypto = require('crypto')
const AppError = require('../utils/AppError')
const transferModel = require('../models/transferModel')
const { sendSuccess } = require('../utils/response')
const {
  asyncHandler,
  parseIntStrict,
  requirePositiveInt,
  requireDate,
  requireString,
  optionalString,
  todayInAppTimezone,
  maxJumlahTransaksi,
} = require('../utils/helpers')

const MAX_IMPORT_ROWS = 25000
const HASH_RE = /^[a-f0-9]{64}$/i

function requireCabang(val) {
  const cabang = requireString(val, 'Cabang tujuan', { max: 100 })
  if (!transferModel.CABANG_VALID.includes(cabang)) {
    throw new AppError(
      `Cabang tujuan tidak valid. Pilih salah satu: ${transferModel.CABANG_VALID.join(', ')}.`,
      400
    )
  }
  return cabang
}

function parseImportSkuQtyItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError('Daftar item import tidak boleh kosong.', 400)
  }
  if (rawItems.length > MAX_IMPORT_ROWS) {
    throw new AppError(`Maksimal ${MAX_IMPORT_ROWS} baris per sekali import.`, 400)
  }

  const maxQty = maxJumlahTransaksi()
  const merged = new Map()
  const errors = []

  for (let i = 0; i < rawItems.length; i += 1) {
    const it = rawItems[i] ?? {}
    const sku = String(it.sku ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
    const qty = parseIntStrict(it.qty)
    if (!sku) {
      errors.push({ row: i + 1, message: 'SKU wajib diisi.' })
      continue
    }
    if (sku.length > 50) {
      errors.push({ row: i + 1, sku, message: 'SKU maksimal 50 karakter.' })
      continue
    }
    if (Number.isNaN(qty) || qty <= 0 || qty > maxQty) {
      errors.push({ row: i + 1, sku, message: `Qty harus bilangan bulat 1 sampai ${maxQty}.` })
      continue
    }
    const key = sku.toLowerCase()
    const prev = merged.get(key)
    if (prev) {
      if (prev.qty + qty > maxQty) {
        errors.push({ row: i + 1, sku, message: `Total qty untuk SKU ${sku} melebihi batas maksimal.` })
        continue
      }
      prev.qty += qty
    } else {
      merged.set(key, {
        sku,
        nama_barang: String(it.nama_barang ?? '').replace(/[<>]/g, '').trim().slice(0, 150),
        brand: String(it.brand ?? '').replace(/[<>]/g, '').trim().slice(0, 100),
        varian: String(it.varian ?? '').replace(/[<>]/g, '').trim().slice(0, 100),
        qty,
      })
    }
  }

  if (errors.length > 0) {
    throw new AppError(
      `Ditemukan ${errors.length} baris tidak valid pada file import.`,
      400,
      { errors: errors.slice(0, 50) }
    )
  }

  return [...merged.values()]
}

exports.createTransferBatch = asyncHandler(async (req, res) => {
  const body = req.body ?? {}
  const cabang = requireCabang(body.cabang)
  const tanggalTransfer = requireDate(body.tanggal_transfer, 'Tanggal transfer')
  const catatan = optionalString(body.catatan, 'Catatan', { max: 500 })
  const rawItems = body.items

  if (tanggalTransfer > todayInAppTimezone()) {
    throw new AppError('Tanggal transfer tidak boleh melebihi tanggal hari ini.', 400)
  }
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError('Daftar barang yang ditransfer tidak boleh kosong.', 400)
  }
  if (rawItems.length > 200) {
    throw new AppError('Maksimal 200 barang per sekali transfer manual.', 400)
  }

  const maxQty = maxJumlahTransaksi()
  const merged = new Map()
  for (let i = 0; i < rawItems.length; i += 1) {
    const it = rawItems[i] ?? {}
    const idBarang = requirePositiveInt(it.id_barang, `items[${i}].id_barang`)
    const qty = requirePositiveInt(it.qty, `items[${i}].qty`, { max: maxQty })
    const prev = merged.get(idBarang) || 0
    if (prev + qty > maxQty) {
      throw new AppError(`Total qty untuk barang ID ${idBarang} melebihi batas maksimal.`, 400)
    }
    merged.set(idBarang, prev + qty)
  }

  const items = [...merged.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([id_barang, qty]) => ({ id_barang, qty }))

  const data = await transferModel.transferBatch({
    cabang,
    tanggalTransfer,
    catatan,
    items,
    idUser: req.user.id_user,
    userNama: req.user.nama,
  })

  return sendSuccess(res, {
    statusCode: 201,
    message: `Transfer ke ${data.cabang} berhasil: ${data.jumlah_barang} barang (total -${data.total_qty} pcs).`,
    data,
  })
})

exports.checkImportTransfer = asyncHandler(async (req, res) => {
  const body = req.body ?? {}
  const rawHash = typeof body.hash_file === 'string' ? body.hash_file.trim().toLowerCase() : ''
  const hashFile = HASH_RE.test(rawHash) ? rawHash : ''
  const items = Array.isArray(body.items) && body.items.length > 0
    ? parseImportSkuQtyItems(body.items)
    : []

  const data = await transferModel.checkImportPreview({ hashFile, items })
  return sendSuccess(res, {
    message: 'Pemeriksaan data import transfer cabang selesai.',
    data,
  })
})

exports.importTransfer = asyncHandler(async (req, res) => {
  const body = req.body ?? {}
  const namaFile = requireString(body.nama_file, 'Nama file', { max: 255 })
  const cabang = requireCabang(body.cabang)
  const tanggalTransfer = requireDate(body.tanggal_transfer, 'Tanggal transfer')
  const catatan = optionalString(body.catatan, 'Catatan', { max: 500 })

  if (tanggalTransfer > todayInAppTimezone()) {
    throw new AppError('Tanggal transfer tidak boleh melebihi tanggal hari ini.', 400)
  }

  const items = parseImportSkuQtyItems(body.items)

  let hashFile = typeof body.hash_file === 'string' ? body.hash_file.trim().toLowerCase() : ''
  if (!HASH_RE.test(hashFile)) {
    hashFile = crypto
      .createHash('sha256')
      .update(JSON.stringify({ namaFile, cabang, tanggalTransfer, items }))
      .digest('hex')
  }

  const data = await transferModel.importBatch({
    namaFile,
    hashFile,
    cabang,
    tanggalTransfer,
    catatan,
    items,
    idUser: req.user.id_user,
    userNama: req.user.nama,
  })

  return sendSuccess(res, {
    statusCode: 201,
    message: `Import transfer ke ${data.cabang} berhasil: ${data.jumlah_sku} SKU (${data.jumlah_kloter} kloter FIFO), total -${data.total_qty} pcs.`,
    data,
  })
})
