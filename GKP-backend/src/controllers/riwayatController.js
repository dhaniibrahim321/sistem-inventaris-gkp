
const riwayatModel = require('../models/riwayatModel')
const { sendSuccess } = require('../utils/response')
const { asyncHandler, requirePositiveInt } = require('../utils/helpers')

const getAll = asyncHandler(async (req, res) => {
  const data = await riwayatModel.getAll()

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
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 5000) : 50
  const search = String(req.query.search || '').trim().slice(0, 100)

  const data = await riwayatModel.getImportDetail(idImport, { page, limit, search })

  return sendSuccess(res, {
    message: 'Rincian batch import berhasil diambil.',
    data,
  })
})

module.exports = { getAll, getImportDetail }
