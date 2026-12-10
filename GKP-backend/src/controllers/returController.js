const crypto = require('crypto')
const AppError = require('../utils/AppError')
const returModel = require('../models/returModel')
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

function requireKategori(val) {
  const kategori = requireString(val, 'Kategori barang keluar', { max: 100 })
  if (!returModel.KATEGORI_VALID.includes(kategori)) {
    throw new AppError(
      `Kategori tidak valid. Pilih salah satu: ${returModel.KATEGORI_VALID.join(', ')}.`,
      400
    )
  }
  return kategori
}

function parseSumber(val) {
  const sumber = String(val || 'gudang').trim().toLowerCase()
  if (!returModel.SUMBER_VALID.includes(sumber)) {
    throw new AppError('Sumber stok harus bernilai "gudang" atau "display".', 400)
  }
  return sumber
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

exports.createReturBatch = asyncHandler(async (req, res) => {
  const body = req.body ?? {}
  const kategori = requireKategori(body.kategori)
  const sumber = parseSumber(body.sumber)
  const tanggalRetur = requireDate(body.tanggal_retur, 'Tanggal')
  const catatan = optionalString(body.catatan, 'Catatan', { max: 500 })
  const rawItems = body.items

  if (tanggalRetur > todayInAppTimezone()) {
    throw new AppError('Tanggal tidak boleh melebihi tanggal hari ini.', 400)
  }
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError('Daftar barang yang dikeluarkan tidak boleh kosong.', 400)
  }
  if (rawItems.length > 200) {
    throw new AppError('Maksimal 200 barang per sekali pengeluaran manual.', 400)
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

  const data = await returModel.returBatch({
    kategori,
    sumber,
    tanggalRetur,
    catatan,
    items,
    idUser: req.user.id_user,
    userNama: req.user.nama,
  })

  return sendSuccess(res, {
    statusCode: 201,
    message: `${data.kategori} berhasil dicatat: ${data.jumlah_barang} barang (total -${data.total_qty} pcs).`,
    data,
  })
})

exports.checkImportRetur = asyncHandler(async (req, res) => {
  const body = req.body ?? {}
  const rawHash = typeof body.hash_file === 'string' ? body.hash_file.trim().toLowerCase() : ''
  const hashFile = HASH_RE.test(rawHash) ? rawHash : ''
  const sumber = parseSumber(body.sumber)
  const items = Array.isArray(body.items) && body.items.length > 0
    ? parseImportSkuQtyItems(body.items)
    : []

  const data = await returModel.checkImportPreview({ hashFile, sumber, items })
  return sendSuccess(res, {
    message: 'Pemeriksaan data import retur & barang rusak selesai.',
    data,
  })
})

exports.importRetur = asyncHandler(async (req, res) => {
  const body = req.body ?? {}
  const namaFile = requireString(body.nama_file, 'Nama file', { max: 255 })
  const kategori = requireKategori(body.kategori)
  const sumber = parseSumber(body.sumber)
  const tanggalRetur = requireDate(body.tanggal_retur, 'Tanggal')
  const catatan = optionalString(body.catatan, 'Catatan', { max: 500 })

  if (tanggalRetur > todayInAppTimezone()) {
    throw new AppError('Tanggal tidak boleh melebihi tanggal hari ini.', 400)
  }

  const rawHash = typeof body.hash_file === 'string' ? body.hash_file.trim().toLowerCase() : ''
  const items = parseImportSkuQtyItems(body.items)
  const hashFile = HASH_RE.test(rawHash)
    ? rawHash
    : crypto
        .createHash('sha256')
        .update(`${namaFile}|${kategori}|${sumber}|${tanggalRetur}|${JSON.stringify(items)}`)
        .digest('hex')

  const data = await returModel.importBatch({
    namaFile,
    hashFile,
    kategori,
    sumber,
    tanggalRetur,
    catatan,
    items,
    idUser: req.user.id_user,
    userNama: req.user.nama,
  })

  return sendSuccess(res, {
    statusCode: 201,
    message: `Import ${data.kategori} berhasil: ${data.jumlah_sku} SKU (total -${data.total_qty} pcs).`,
    data,
  })
})
