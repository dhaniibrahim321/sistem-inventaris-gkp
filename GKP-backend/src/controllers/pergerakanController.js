const crypto = require('crypto')
const pool = require('../config/db')
const AppError = require('../utils/AppError')
const barangModel = require('../models/barangModel')
const kloterModel = require('../models/kloterModel')
const pergerakanModel = require('../models/pergerakanModel')
const { sendSuccess } = require('../utils/response')
const {
  asyncHandler,
  parseIntStrict,
  requirePositiveInt,
  optionalPositiveInt,
  requireDate,
  optionalDate,
  requireString,
  optionalString,
  optionalBoolean,
  todayInAppTimezone,
  maxJumlahTransaksi,
  parsePagination,
  buildPagination,
} = require('../utils/helpers')

const MAX_IMPORT_ROWS = 25000
const HASH_RE = /^[a-f0-9]{64}$/i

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

exports.getKloterByBarang = asyncHandler(async (req, res) => {
  const idBarang = requirePositiveInt(req.params.id_barang, 'id_barang')
  const hanyaTersedia = optionalBoolean(req.query.hanya_tersedia)

  const barang = await barangModel.findActiveById(idBarang)
  if (!barang) {
    throw new AppError('Barang tidak ditemukan atau sudah dihapus.', 404)
  }

  const items = await kloterModel.findActiveByBarang(idBarang, { hanyaTersedia })

  return sendSuccess(res, {
    message: 'Daftar kloter berhasil diambil.',
    data: { barang, items },
  })
})

exports.createPergerakan = asyncHandler(async (req, res) => {
  const body = req.body ?? {}

  const idKloter = requirePositiveInt(body.id_kloter, 'id_kloter')
  const jumlahPindah = requirePositiveInt(body.jumlah_pindah, 'Jumlah pindah', {
    max: maxJumlahTransaksi(),
  })
  const tanggalPindah = requireDate(body.tanggal_pindah, 'Tanggal pindah')
  const letakRak = optionalString(body.letak_rak, 'Letak rak display', { max: 100 }) || ''
  const catatan = optionalString(body.catatan, 'Catatan', { max: 1000 })

  if (tanggalPindah > todayInAppTimezone()) {
    throw new AppError('Tanggal pindah tidak boleh melebihi tanggal hari ini.', 400)
  }

  const conn = await pool.getConnection()
  let reusable = true
  let result

  try {
    await conn.beginTransaction()

    const kloter = await kloterModel.lockActiveWithBarang(conn, idKloter)
    if (!kloter) {
      throw new AppError('Kloter tidak ditemukan atau sudah dihapus.', 404)
    }
    if (kloter.tanggal_masuk && tanggalPindah < kloter.tanggal_masuk) {
      throw new AppError(
        `Tanggal pindah tidak boleh sebelum tanggal masuk ${kloter.nama_kloter} (${kloter.tanggal_masuk}).`,
        400
      )
    }
    if (kloter.tanggal_kedaluwarsa && kloter.tanggal_kedaluwarsa < tanggalPindah) {
      throw new AppError(
        `${kloter.nama_kloter} sudah kedaluwarsa (${kloter.tanggal_kedaluwarsa}) dan tidak boleh dipindahkan ke display.`,
        400
      )
    }
    if (kloter.stok_gudang < jumlahPindah) {
      throw new AppError(
        `Stok gudang ${kloter.nama_kloter} tidak mencukupi (tersedia ${kloter.stok_gudang}).`,
        400
      )
    }

    const affected = await kloterModel.moveGudangToDisplay(conn, idKloter, jumlahPindah)
    if (affected !== 1) {
      throw new AppError('Stok kloter berubah saat diproses. Silakan muat ulang lalu coba lagi.', 409)
    }

    const idPergerakan = await pergerakanModel.create(conn, {
      idKloter,
      jumlahPindah,
      tanggalPindah,
      letakRak,
      catatan,
      idUser: req.user.id_user,
    })

    await conn.commit()

    result = {
      id_pergerakan: idPergerakan,
      id_kloter: idKloter,
      nama_kloter: kloter.nama_kloter,
      id_barang: kloter.id_barang,
      sku: kloter.sku,
      nama_barang: kloter.nama_barang,
      jumlah_pindah: jumlahPindah,
      tanggal_pindah: tanggalPindah,
      letak_rak: letakRak,
      catatan,
      stok_sebelum: { gudang: kloter.stok_gudang, display: kloter.stok_display },
      stok_sesudah: {
        gudang: kloter.stok_gudang - jumlahPindah,
        display: kloter.stok_display + jumlahPindah,
      },
    }
  } catch (err) {
    try {
      await conn.rollback()
    } catch {
      reusable = false
    }
    throw err
  } finally {
    if (reusable) conn.release()
    else conn.destroy()
  }

  return sendSuccess(res, {
    statusCode: 201,
    message: `${result.jumlah_pindah} ${result.nama_barang} (${result.nama_kloter}) berhasil dipindahkan ke display.`,
    data: result,
  })
})

exports.createPergerakanBatch = asyncHandler(async (req, res) => {
  const body = req.body ?? {}
  const tanggalPindah = requireDate(body.tanggal_pindah, 'Tanggal pindah')
  const catatan = optionalString(body.catatan, 'Catatan', { max: 1000 })
  const rawItems = body.items

  if (tanggalPindah > todayInAppTimezone()) {
    throw new AppError('Tanggal pindah tidak boleh melebihi tanggal hari ini.', 400)
  }
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError('Daftar barang yang dipindahkan tidak boleh kosong.', 400)
  }
  if (rawItems.length > 200) {
    throw new AppError('Maksimal 200 kloter per sekali penyimpanan pergerakan.', 400)
  }

  const maxQty = maxJumlahTransaksi()
  const mergedMap = new Map()
  for (let i = 0; i < rawItems.length; i += 1) {
    const it = rawItems[i] ?? {}
    const idKloter = requirePositiveInt(it.id_kloter, `items[${i}].id_kloter`)
    const jumlahPindah = requirePositiveInt(it.jumlah_pindah, `items[${i}].jumlah_pindah`, {
      max: maxQty,
    })
    const prev = mergedMap.get(idKloter) || 0
    if (prev + jumlahPindah > maxQty) {
      throw new AppError(`Total jumlah pindah untuk kloter ${idKloter} melebihi batas maksimal.`, 400)
    }
    mergedMap.set(idKloter, prev + jumlahPindah)
  }

  const sortedItems = [...mergedMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([id_kloter, jumlah_pindah]) => ({ id_kloter, jumlah_pindah }))

  const conn = await pool.getConnection()
  let reusable = true
  const hasil = []
  let totalQty = 0

  try {
    await conn.beginTransaction()

    for (const item of sortedItems) {
      const kloter = await kloterModel.lockActiveWithBarang(conn, item.id_kloter)
      if (!kloter) {
        throw new AppError(`Kloter ID ${item.id_kloter} tidak ditemukan atau sudah dihapus.`, 404)
      }
      if (kloter.tanggal_masuk && tanggalPindah < kloter.tanggal_masuk) {
        throw new AppError(
          `Tanggal pindah untuk ${kloter.nama_barang} (${kloter.nama_kloter}) tidak boleh sebelum tanggal masuk (${kloter.tanggal_masuk}).`,
          400
        )
      }
      if (kloter.tanggal_kedaluwarsa && kloter.tanggal_kedaluwarsa < tanggalPindah) {
        throw new AppError(
          `${kloter.nama_barang} (${kloter.nama_kloter}) sudah kedaluwarsa (${kloter.tanggal_kedaluwarsa}) dan tidak boleh dipindahkan ke display.`,
          400
        )
      }
      if (kloter.stok_gudang < item.jumlah_pindah) {
        throw new AppError(
          `Stok gudang ${kloter.nama_barang} (${kloter.nama_kloter}) tidak mencukupi (tersedia ${kloter.stok_gudang}).`,
          400
        )
      }

      const affected = await kloterModel.moveGudangToDisplay(conn, item.id_kloter, item.jumlah_pindah)
      if (affected !== 1) {
        throw new AppError('Stok kloter berubah saat diproses. Silakan muat ulang lalu coba lagi.', 409)
      }

      const idPergerakan = await pergerakanModel.create(conn, {
        idKloter: item.id_kloter,
        jumlahPindah: item.jumlah_pindah,
        tanggalPindah,
        letakRak: '',
        catatan,
        idUser: req.user.id_user,
      })

      totalQty += item.jumlah_pindah
      hasil.push({
        id_pergerakan: idPergerakan,
        id_kloter: item.id_kloter,
        nama_kloter: kloter.nama_kloter,
        id_barang: kloter.id_barang,
        sku: kloter.sku,
        nama_barang: kloter.nama_barang,
        jumlah_pindah: item.jumlah_pindah,
      })
    }

    await conn.commit()
  } catch (err) {
    try {
      await conn.rollback()
    } catch {
      reusable = false
    }
    throw err
  } finally {
    if (reusable) conn.release()
    else conn.destroy()
  }

  return sendSuccess(res, {
    statusCode: 201,
    message: `${hasil.length} kloter (total ${totalQty} pcs) berhasil dipindahkan dari Gudang ke Display.`,
    data: {
      jumlah_kloter: hasil.length,
      total_qty: totalQty,
      tanggal_pindah: tanggalPindah,
      items: hasil,
    },
  })
})

exports.listPergerakan = asyncHandler(async (req, res) => {
  const q = req.query
  const { page, limit, offset } = parsePagination(q)

  const filters = {
    idBarang: optionalPositiveInt(q.id_barang, 'id_barang'),
    idKloter: optionalPositiveInt(q.id_kloter, 'id_kloter'),
    dari: optionalDate(q.dari, 'Tanggal dari'),
    sampai: optionalDate(q.sampai, 'Tanggal sampai'),
    search: optionalString(q.search, 'Kata kunci', { max: 100 }),
  }
  if (filters.dari && filters.sampai && filters.dari > filters.sampai) {
    throw new AppError('Tanggal "dari" tidak boleh melebihi tanggal "sampai".', 400)
  }

  const { items, totalItems } = await pergerakanModel.findAll(filters, { limit, offset })

  return sendSuccess(res, {
    message: 'Riwayat pergerakan barang berhasil diambil.',
    data: { items, pagination: buildPagination({ page, limit, totalItems }) },
  })
})

exports.checkImportPergerakan = asyncHandler(async (req, res) => {
  const body = req.body ?? {}
  const rawHash = typeof body.hash_file === 'string' ? body.hash_file.trim().toLowerCase() : ''
  const hashFile = HASH_RE.test(rawHash) ? rawHash : ''
  const tanggalPindah = body.tanggal_pindah
    ? requireDate(body.tanggal_pindah, 'Tanggal pindah')
    : todayInAppTimezone()
  const items = Array.isArray(body.items) && body.items.length > 0
    ? parseImportSkuQtyItems(body.items)
    : []

  const data = await pergerakanModel.checkImportPreview({ hashFile, tanggalPindah, items })
  return sendSuccess(res, {
    message: 'Pemeriksaan data import pergerakan selesai.',
    data,
  })
})

exports.importPergerakan = asyncHandler(async (req, res) => {
  const body = req.body ?? {}
  const namaFile = requireString(body.nama_file, 'Nama file', { max: 255 })
  const tanggalPindah = requireDate(body.tanggal_pindah, 'Tanggal pindah')
  const catatan = optionalString(body.catatan, 'Catatan', { max: 500 })

  if (tanggalPindah > todayInAppTimezone()) {
    throw new AppError('Tanggal pindah tidak boleh melebihi tanggal hari ini.', 400)
  }

  const items = parseImportSkuQtyItems(body.items)

  let hashFile = typeof body.hash_file === 'string' ? body.hash_file.trim().toLowerCase() : ''
  if (!HASH_RE.test(hashFile)) {
    hashFile = crypto
      .createHash('sha256')
      .update(JSON.stringify({ namaFile, tanggalPindah, items }))
      .digest('hex')
  }

  const data = await pergerakanModel.importBatch({
    namaFile,
    hashFile,
    tanggalPindah,
    catatan,
    items,
    idUser: req.user.id_user,
    userNama: req.user.nama,
  })

  return sendSuccess(res, {
    statusCode: 201,
    message: `Import pergerakan berhasil: ${data.jumlah_sku} SKU (${data.jumlah_kloter} kloter FIFO), total +${data.total_qty} pcs dipindahkan ke display.`,
    data,
  })
})
