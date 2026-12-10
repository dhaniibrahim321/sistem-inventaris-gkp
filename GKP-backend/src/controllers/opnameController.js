const AppError = require('../utils/AppError')
const { asyncHandler, requireDate, requirePositiveInt, requireNonNegativeInt } = require('../utils/helpers')
const { parsePagination, likeTerm, paginationMeta } = require('../utils/query')
const stokModel = require('../models/stokModel')
const model = require('../models/opnameModel')

const MAKS_FORM_ITEM = 500
const MAKS_SIMPAN_ITEM = 1000
const STATUS_VALID = ['sesuai', 'kurang', 'lebih']

const daftarForm = asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query, { defaultLimit: MAKS_FORM_ITEM, maxLimit: MAKS_FORM_ITEM })
  const search = String(req.query.search ?? '').trim()
  const brand = String(req.query.brand ?? '').trim()
  const varian = String(req.query.varian ?? '').trim()
  const { data, total } = await stokModel.daftar({
    search,
    brand,
    varian,
    status: '',
    batas: 0,
    limit: pg.limit,
    offset: pg.offset,
  })
  res.json({ success: true, data, meta: paginationMeta(pg, total) })
})

// Simpan hasil opname. Body:
// { "tanggal_opname": "2026-11-03", "items": [{ "id_kloter": 1, "stok_fisik": 12 }, ...] }
const simpan = asyncHandler(async (req, res) => {
  const tanggal = requireDate(req.body.tanggal_opname, 'Tanggal opname')
  const items = req.body.items
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('items wajib berisi minimal satu kloter yang diopname.', 400)
  }
  if (items.length > MAKS_SIMPAN_ITEM) throw new AppError(`items maksimal ${MAKS_SIMPAN_ITEM} kloter per proses.`, 400)

  const dilihat = new Set()
  const bersih = items.map((it, i) => {
    const idKloter = requirePositiveInt(it?.id_kloter, `items[${i}].id_kloter`)
    const fisik = requireNonNegativeInt(it?.stok_fisik, `items[${i}].stok_fisik`)
    const stokSistemTotal =
      it?.stok_sistem_total !== undefined && it?.stok_sistem_total !== null
        ? requireNonNegativeInt(it.stok_sistem_total, `items[${i}].stok_sistem_total`)
        : null
    const targetLokasiRaw = it?.target_lokasi ? String(it.target_lokasi).toLowerCase().trim() : 'display'
    if (targetLokasiRaw !== 'display' && targetLokasiRaw !== 'gudang') {
      throw new AppError(`items[${i}].target_lokasi harus 'display' atau 'gudang'.`, 400)
    }
    const catatan = it?.catatan ? String(it.catatan).slice(0, 500) : null
    if (dilihat.has(idKloter)) throw new AppError(`Kloter ${idKloter} muncul lebih dari sekali.`, 400)
    dilihat.add(idKloter)
    return {
      id_kloter: idKloter,
      stok_fisik: fisik,
      stok_sistem_total: stokSistemTotal,
      target_lokasi: targetLokasiRaw,
      catatan,
    }
  })

  const data = await model.simpan({ tanggal, items: bersih, idUser: req.user.id_user })
  const { sesuai, kurang, lebih, total } = data.ringkasan
  res.status(201).json({
    success: true,
    message: `Hasil opname ${total} kloter disimpan: ${sesuai} sesuai, ${kurang} kurang, ${lebih} lebih.`,
    data,
  })
})

const daftar = asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query)
  const mulai = req.query.tanggal_mulai ? requireDate(req.query.tanggal_mulai, 'tanggal_mulai') : null
  const akhir = req.query.tanggal_akhir ? requireDate(req.query.tanggal_akhir, 'tanggal_akhir') : null
  if (mulai && akhir && mulai > akhir) throw new AppError('tanggal_mulai tidak boleh setelah tanggal_akhir.', 400)
  const status = req.query.status ? String(req.query.status).toLowerCase() : ''
  if (status && !STATUS_VALID.includes(status)) {
    throw new AppError(`status harus salah satu dari: ${STATUS_VALID.join(', ')}.`, 400)
  }
  const search = String(req.query.search ?? '').trim()

  const { data, total } = await model.daftar({
    mulai, akhir, status, search, likeSearch: likeTerm(search), limit: pg.limit, offset: pg.offset,
  })
  res.json({ success: true, data, meta: paginationMeta(pg, total) })
})

const laporan = asyncHandler(async (req, res) => {
  const tanggal = requireDate(req.query.tanggal, 'tanggal')
  res.json({ success: true, data: await model.laporan(tanggal) })
})

const detail = asyncHandler(async (req, res) => {
  const id = requirePositiveInt(req.params.id, 'id_opname')
  res.json({ success: true, data: await model.detail(id) })
})

module.exports = { daftarForm, simpan, daftar, laporan, detail }
