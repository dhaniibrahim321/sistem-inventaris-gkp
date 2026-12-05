const pool = require('../config/db')
const AppError = require('../utils/AppError')
const barangModel = require('../models/barangModel')
const kloterModel = require('../models/kloterModel')
const pergerakanModel = require('../models/pergerakanModel')
const { sendSuccess } = require('../utils/response')
const {
  asyncHandler,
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
