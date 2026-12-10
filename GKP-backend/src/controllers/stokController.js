const { asyncHandler, requirePositiveInt, requireNonNegativeInt, requireString, optionalString, optionalDate } = require('../utils/helpers')
const AppError = require('../utils/AppError')
const { optionalInt, envInt, parsePagination, likeTerm, paginationMeta } = require('../utils/query')
const model = require('../models/stokModel')

const STATUS_VALID = ['habis', 'menipis', 'tersedia']

function batasMenipis(q) {
  return optionalInt(q.batas, 'batas', envInt('STOK_KRITIS_LIMIT', 10))
}

const daftar = asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query, { defaultLimit: 500, maxLimit: 500 })
  const search = String(req.query.search ?? '').trim()
  const brand = String(req.query.brand ?? '').trim()
  const varian = String(req.query.varian ?? '').trim()
  const status = req.query.status ? String(req.query.status).toLowerCase() : ''
  const lokasi = req.query.lokasi ? String(req.query.lokasi).toLowerCase() : ''
  const mode = req.query.mode ? String(req.query.mode).toLowerCase() : ''
  if (status && !STATUS_VALID.includes(status)) {
    throw new AppError(`status harus salah satu dari: ${STATUS_VALID.join(', ')}.`, 400)
  }

  const { data, total } = await model.daftar({
    search,
    brand,
    varian,
    status,
    lokasi,
    mode,
    hasStock: req.query.has_stock === '1' || req.query.has_stock === 'true',
    hasGudang: req.query.has_gudang === '1' || req.query.has_gudang === 'true',
    hasDisplay: req.query.has_display === '1' || req.query.has_display === 'true',
    batas: batasMenipis(req.query),
    limit: pg.limit,
    offset: pg.offset,
  })
  res.json({ success: true, data, meta: paginationMeta(pg, total) })
})

const detail = asyncHandler(async (req, res) => {
  const id = requirePositiveInt(req.params.idBarang, 'id_barang')
  res.json({ success: true, data: await model.detailBarang(id, batasMenipis(req.query)) })
})

const sesuaikan = asyncHandler(async (req, res) => {
  const id = requirePositiveInt(req.params.idKloter, 'id_kloter')
  const stokGudang = requireNonNegativeInt(req.body.stok_gudang, 'Stok gudang')
  const stokDisplay = requireNonNegativeInt(req.body.stok_display, 'Stok display')
  const hasEdField = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'tanggal_kedaluwarsa')
  const tanggalKedaluwarsa = hasEdField
    ? optionalDate(req.body.tanggal_kedaluwarsa, 'Tanggal kedaluwarsa')
    : undefined
  const data = await model.sesuaikan(id, {
    stokGudang, stokDisplay,
    tanggalKedaluwarsa,
    catatan: optionalString(req.body.catatan),
    idUser: req.user.id_user,
  })
  res.json({ success: true, message: 'Stok kloter berhasil diperbarui.', data })
})

const kurangiDisplay = asyncHandler(async (req, res) => {
  const id = requirePositiveInt(req.params.idKloter, 'id_kloter')
  const jumlah = requirePositiveInt(req.body.jumlah, 'Jumlah yang dikurangi')
  const data = await model.kurangiDisplay(id, {
    jumlah,
    catatan: optionalString(req.body.catatan),
    idUser: req.user.id_user,
  })
  res.json({ success: true, message: 'Stok display berhasil dikurangi.', data })
})

const kurangiGudang = asyncHandler(async (req, res) => {
  const id = requirePositiveInt(req.params.idKloter, 'id_kloter')
  const jumlah = requirePositiveInt(req.body.jumlah, 'Jumlah yang dikurangi')
  const data = await model.kurangiGudang(id, {
    jumlah,
    catatan: optionalString(req.body.catatan, 'Catatan', { max: 500 }),
    idUser: req.user.id_user,
  })
  res.json({ success: true, message: 'Stok gudang berhasil dikurangi.', data })
})

const tarikKloter = asyncHandler(async (req, res) => {
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : null
  const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : null

  let items = []
  if (rawItems && rawItems.length > 0) {
    if (rawItems.length > 5000) {
      throw new AppError('Maksimal 5000 kloter per sekali penarikan.', 400)
    }
    const defaultAlasan = req.body?.alasan
      ? requireString(req.body.alasan, 'Alasan penarikan', { max: 100 })
      : null
    const seen = new Set()
    rawItems.forEach((it, i) => {
      const idKloter = requirePositiveInt(it?.id_kloter, `items[${i}].id_kloter`)
      if (seen.has(idKloter)) return
      seen.add(idKloter)
      const alasanItem = it?.alasan
        ? requireString(it.alasan, `items[${i}].alasan`, { max: 100 })
        : defaultAlasan
      if (!alasanItem) {
        throw new AppError(`Tujuan penarikan untuk items[${i}] wajib diisi.`, 400)
      }
      items.push({ id_kloter: idKloter, alasan: alasanItem })
    })
  } else if (rawIds && rawIds.length > 0) {
    if (rawIds.length > 5000) {
      throw new AppError('Maksimal 5000 kloter per sekali penarikan.', 400)
    }
    const alasan = requireString(req.body?.alasan, 'Alasan penarikan', { max: 100 })
    const uniqueIds = [...new Set(rawIds.map((v, i) => requirePositiveInt(v, `ids[${i}]`)))]
    items = uniqueIds.map((id_kloter) => ({ id_kloter, alasan }))
  } else {
    throw new AppError('Pilih minimal satu kloter yang akan ditarik.', 400)
  }

  const catatan = optionalString(req.body?.catatan, 'Catatan', { max: 500 })

  const data = await model.tarikKloter(items, {
    catatan,
    idUser: req.user.id_user,
    oleh: req.user.nama || req.user.username || 'Admin',
  })
  res.json({
    success: true,
    message: `${data.jumlah_kloter} kloter (total ${data.total_pcs} pcs) berhasil ditarik (${data.ringkasan_alasan}).`,
    data,
  })
})

const hapusKloter = asyncHandler(async (req, res) => {
  const id = requirePositiveInt(req.params.idKloter, 'id_kloter')
  const data = await model.hapusKloter(id, {
    oleh: req.user.nama || req.user.username || 'Admin',
  })
  res.json({ success: true, message: 'Kloter berhasil dihapus.', data })
})

module.exports = { daftar, detail, sesuaikan, kurangiDisplay, kurangiGudang, tarikKloter, hapusKloter }
