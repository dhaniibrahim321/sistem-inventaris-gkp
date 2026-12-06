const crypto = require('crypto')
const pool = require('../config/db')
const AppError = require('../utils/AppError')
const barangModel = require('../models/barangModel')
const kloterModel = require('../models/kloterModel')
const barangMasukModel = require('../models/barangMasukModel')
const { sendSuccess } = require('../utils/response')
const {
  asyncHandler,
  parseIntStrict,
  requirePositiveInt,
  optionalPositiveInt,
  isValidDate,
  requireDate,
  optionalDate,
  requireString,
  optionalString,
  todayInAppTimezone,
  maxJumlahTransaksi,
  parsePagination,
  buildPagination,
} = require('../utils/helpers')

const MAX_IMPORT_ROWS = 25000
const HASH_RE = /^[a-f0-9]{64}$/i

function cleanSpaces(value) {
  return String(value ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

exports.createBarangMasuk = asyncHandler(async (req, res) => {
  const body = req.body ?? {}

  const idBarang = requirePositiveInt(body.id_barang, 'id_barang')
  const jumlah = requirePositiveInt(body.jumlah, 'Jumlah barang masuk', {
    max: maxJumlahTransaksi(),
  })
  const tanggalMasuk = requireDate(body.tanggal_masuk, 'Tanggal masuk')
  const lokasiRak = optionalString(body.lokasi_rak, 'Lokasi rak', { max: 100 })
  const catatan = optionalString(body.catatan, 'Catatan', { max: 1000 })
  let namaKloter = optionalString(body.nama_kloter, 'Nama kloter', { max: 50 })
  const idKloterPilihan = optionalPositiveInt(body.id_kloter, 'id_kloter')

  const today = todayInAppTimezone()
  if (tanggalMasuk > today) {
    throw new AppError('Tanggal masuk tidak boleh melebihi tanggal hari ini.', 400)
  }

  const tanggalKedaluwarsa = body.tanggal_kedaluwarsa
    ? requireDate(body.tanggal_kedaluwarsa, 'Tanggal kedaluwarsa')
    : null

  if (!idKloterPilihan) {
    if (!tanggalKedaluwarsa) {
      throw new AppError('Tanggal kedaluwarsa wajib diisi untuk kloter baru.', 400)
    }
    if (tanggalKedaluwarsa <= tanggalMasuk) {
      throw new AppError('Tanggal kedaluwarsa harus setelah tanggal masuk.', 400)
    }
    if (tanggalKedaluwarsa < today) {
      throw new AppError('Barang yang sudah kedaluwarsa tidak dapat dicatat sebagai barang masuk.', 400)
    }
  }

  const conn = await pool.getConnection()
  let reusable = true
  let result

  try {
    await conn.beginTransaction()

    const barang = await barangModel.lockActiveById(conn, idBarang)
    if (!barang) {
      throw new AppError('Barang tidak ditemukan atau sudah dihapus.', 404)
    }

    let idKloterFinal
    let tglExpFinal = tanggalKedaluwarsa
    let stokGudangFinal = jumlah

    if (idKloterPilihan) {
      const [existingKloter] = await conn.query(
        'SELECT * FROM kloter_stok WHERE id_kloter = ? AND id_barang = ? AND is_deleted = 0 FOR UPDATE',
        [idKloterPilihan, idBarang]
      )
      if (existingKloter.length === 0) {
        throw new AppError('Kloter yang dipilih tidak ditemukan pada barang ini.', 404)
      }
      idKloterFinal = idKloterPilihan
      namaKloter = existingKloter[0].nama_kloter
      tglExpFinal = existingKloter[0].tanggal_kedaluwarsa
      stokGudangFinal = Number(existingKloter[0].stok_gudang) + jumlah

      await conn.query(
        'UPDATE kloter_stok SET stok_gudang = stok_gudang + ? WHERE id_kloter = ?',
        [jumlah, idKloterFinal]
      )
    } else {
      if (!namaKloter) {
        namaKloter = `Kloter ${await kloterModel.getNextNomor(conn, idBarang)}`
      }

      idKloterFinal = await kloterModel.create(conn, {
        idBarang,
        namaKloter,
        tanggalKedaluwarsa: tglExpFinal,
        stokGudang: jumlah,
      })
    }

    const idMasuk = await barangMasukModel.create(conn, {
      idKloter: idKloterFinal,
      jumlah,
      tanggalMasuk,
      lokasiRak: lokasiRak || null,
      catatan,
      idUser: req.user.id_user,
    })

    await conn.commit()

    result = {
      id_masuk: idMasuk,
      id_kloter: idKloterFinal,
      id_barang: barang.id_barang,
      sku: barang.sku,
      nama_barang: barang.nama_barang,
      nama_kloter: namaKloter,
      jumlah,
      tanggal_masuk: tanggalMasuk,
      tanggal_kedaluwarsa: tglExpFinal,
      lokasi_rak: lokasiRak,
      catatan,
      stok_gudang: stokGudangFinal,
      stok_display: 0,
    }
  } catch (err) {
    try {
      await conn.rollback()
    } catch {
      reusable = false
    }
    if (err.code === 'ER_DUP_ENTRY') {
      throw new AppError(`Nama kloter "${namaKloter}" sudah dipakai untuk barang ini.`, 409)
    }
    throw err
  } finally {
    if (reusable) conn.release()
    else conn.destroy()
  }

  return sendSuccess(res, {
    statusCode: 201,
    message: `${result.jumlah} ${result.nama_barang} berhasil dicatat sebagai ${result.nama_kloter}.`,
    data: result,
  })
})

exports.listBarangMasuk = asyncHandler(async (req, res) => {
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

  const { items, totalItems } = await barangMasukModel.findAll(filters, { limit, offset })

  return sendSuccess(res, {
    message: 'Riwayat barang masuk berhasil diambil.',
    data: { items, pagination: buildPagination({ page, limit, totalItems }) },
  })
})

exports.checkImportHash = asyncHandler(async (req, res) => {
  const rawHash = String(req.query.hash ?? '').trim().toLowerCase()
  if (!HASH_RE.test(rawHash)) {
    throw new AppError('Parameter hash tidak valid.', 400)
  }

  const existing = await barangMasukModel.findImportByHash(rawHash)
  return sendSuccess(res, {
    message: existing ? 'File sudah pernah di-import.' : 'File belum pernah di-import.',
    data: {
      already_imported: Boolean(existing),
      import_info: existing,
    },
  })
})

exports.importBarangMasuk = asyncHandler(async (req, res) => {
  const body = req.body ?? {}

  const namaFile = requireString(body.nama_file, 'Nama file', { max: 255 })
  const tanggalMasuk = requireDate(body.tanggal_masuk, 'Tanggal masuk')
  const sumberMasuk = optionalString(body.sumber_masuk, 'Sumber barang masuk', { max: 100 })
  const catatanImport = optionalString(body.catatan_import, 'Catatan import', { max: 300 })
  const today = todayInAppTimezone()
  if (tanggalMasuk > today) {
    throw new AppError('Tanggal masuk tidak boleh melebihi tanggal hari ini.', 400)
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new AppError('Daftar item import tidak boleh kosong.', 400)
  }
  if (body.items.length > MAX_IMPORT_ROWS) {
    throw new AppError(`Maksimal ${MAX_IMPORT_ROWS} baris per sekali import.`, 400)
  }

  let hashFile = typeof body.hash_file === 'string' ? body.hash_file.trim().toLowerCase() : ''
  if (!HASH_RE.test(hashFile)) {
    hashFile = crypto
      .createHash('sha256')
      .update(JSON.stringify({ namaFile, tanggalMasuk, items: body.items }))
      .digest('hex')
  }

  const maxQty = maxJumlahTransaksi()
  const normalizedItems = []
  const errors = []

  for (let i = 0; i < body.items.length; i += 1) {
    const raw = body.items[i] ?? {}
    const rowNumber = Number.isInteger(raw.row_number) && raw.row_number > 0 ? raw.row_number : i + 1
    const sku = cleanSpaces(raw.sku)
    const namaBarang = cleanSpaces(raw.nama_barang)
    const varian = cleanSpaces(raw.varian) || null
    const brand = cleanSpaces(raw.brand) || null
    const catatan = cleanSpaces(raw.catatan) || null
    const qtyVal = parseIntStrict(raw.qty)
    const rawEd = raw.tanggal_kedaluwarsa === undefined || raw.tanggal_kedaluwarsa === null
      ? ''
      : String(raw.tanggal_kedaluwarsa).trim()

    if (!sku) {
      errors.push({ row: rowNumber, sku: '', message: 'SKU wajib diisi.' })
      continue
    }
    if (sku.length > 50) {
      errors.push({ row: rowNumber, sku, message: 'SKU maksimal 50 karakter.' })
      continue
    }
    if (namaBarang.length > 150) {
      errors.push({ row: rowNumber, sku, message: 'Nama produk maksimal 150 karakter.' })
      continue
    }
    if (varian && varian.length > 100) {
      errors.push({ row: rowNumber, sku, message: 'Varian maksimal 100 karakter.' })
      continue
    }
    if (brand && brand.length > 100) {
      errors.push({ row: rowNumber, sku, message: 'Brand maksimal 100 karakter.' })
      continue
    }
    if (Number.isNaN(qtyVal) || qtyVal < 0 || qtyVal > maxQty) {
      errors.push({ row: rowNumber, sku, message: `Qty harus berupa bilangan bulat 0 sampai ${maxQty}.` })
      continue
    }
    if (rawEd && !isValidDate(rawEd)) {
      errors.push({ row: rowNumber, sku, message: 'Format tanggal kedaluwarsa tidak valid (harus YYYY-MM-DD).' })
      continue
    }

    normalizedItems.push({
      row_number: rowNumber,
      sku,
      nama_barang: namaBarang || null,
      varian,
      brand,
      qty: qtyVal,
      tanggal_kedaluwarsa: rawEd || null,
      catatan: catatan ? catatan.slice(0, 1000) : null,
    })
  }

  if (errors.length > 0) {
    throw new AppError(
      `Ditemukan ${errors.length} baris tidak valid. Periksa kembali data sebelum menyimpan.`,
      400,
      { errors: errors.slice(0, 50) }
    )
  }

  const summary = await barangMasukModel.importBatch({
    namaFile,
    hashFile,
    tanggalMasuk,
    sumberMasuk,
    catatanImport,
    items: normalizedItems,
    idUser: req.user.id_user,
    userNama: req.user.nama,
  })

  return sendSuccess(res, {
    statusCode: 201,
    message: `Import berhasil: ${summary.jumlah_baris} baris diproses (${summary.jumlah_barang_baru} barang baru, ${summary.jumlah_kloter} kloter dibuat, total +${summary.total_qty} pcs).`,
    data: summary,
  })
})
