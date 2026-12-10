
const riwayatModel = require('../models/riwayatModel')
const AppError = require('../utils/AppError')
const { sendSuccess } = require('../utils/response')
const { asyncHandler, requirePositiveInt } = require('../utils/helpers')

const SESSION_KEY_RE = /^(\d+)\|(\d{4}-\d{2}-\d{2})\|(\d{4}-\d{2}-\d{2} \d{2}:\d{2})$/

const getAll = asyncHandler(async (req, res) => {
  const rawLimit = Number(req.query.limit || 500)
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 500
  const jenis = String(req.query.jenis || '').trim().slice(0, 40)
  const mulai = String(req.query.mulai || '').trim().slice(0, 10)
  const akhir = String(req.query.akhir || '').trim().slice(0, 10)
  const search = String(req.query.search || '').trim().slice(0, 100)

  const data = await riwayatModel.getAll({ limit, jenis, mulai, akhir, search })

  return sendSuccess(res, {
    message: 'Riwayat aktivitas berhasil diambil.',
    data,
  })
})

const getImportDetail = asyncHandler(async (req, res) => {
  const idImport = requirePositiveInt(req.params.idImport, 'id_import')
  const rawPage = Number(req.query.page || 1)
  const rawLimit = Number(req.query.limit || 50)
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 50
  const search = String(req.query.search || '').trim().slice(0, 100)

  const data = await riwayatModel.getImportDetail(idImport, { page, limit, search })

  return sendSuccess(res, {
    message: 'Rincian batch import berhasil diambil.',
    data,
  })
})

const getOpnameSessionDetail = asyncHandler(async (req, res) => {
  const key = String(req.query.key || '').trim()
  const match = SESSION_KEY_RE.exec(key)
  if (!match) {
    throw new AppError('Parameter sesi opname tidak valid.', 400)
  }

  const idUser = Number(match[1])
  const tanggalOpname = match[2]
  const menit = match[3]

  const rawPage = Number(req.query.page || 1)
  const rawLimit = Number(req.query.limit || 50)
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 50
  const search = String(req.query.search || '').trim().slice(0, 100)

  const data = await riwayatModel.getOpnameSessionDetail(
    { idUser, tanggalOpname, menit },
    { page, limit, search }
  )

  return sendSuccess(res, {
    message: 'Rincian sesi stok opname berhasil diambil.',
    data,
  })
})

module.exports = { getAll, getImportDetail, getOpnameSessionDetail }
