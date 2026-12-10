import apiClient from './apiClient'

export const OPNAME_RENDER_LIMIT = 500

export async function getOpnameFormResponse(input = '') {
  const rawParams = typeof input === 'string' ? { search: input } : input || {}
  const safeLimit = Math.min(
    Math.max(1, Number(rawParams.limit || OPNAME_RENDER_LIMIT)),
    OPNAME_RENDER_LIMIT
  )
  const params = {
    limit: safeLimit,
    ...(rawParams.page ? { page: rawParams.page } : {}),
    ...(rawParams.search ? { search: rawParams.search } : {}),
    ...(rawParams.brand ? { brand: rawParams.brand } : {}),
    ...(rawParams.varian ? { varian: rawParams.varian } : {}),
  }
  const response = await apiClient.get('/opname/form', { params })
  return response.data
}

export async function getOpnameFormData(input = '') {
  const res = await getOpnameFormResponse(input)
  return res?.data
}

/**
 * Menyimpan batch hasil stock opname fisik
 * @param {Object} payload - { tanggal_opname: 'YYYY-MM-DD', items: [{ id_kloter, stok_fisik }] }
 */
export async function simpanOpname(payload) {
  const response = await apiClient.post('/opname', payload)
  return response.data
}

/**
 * Mengambil riwayat data opname dengan filter tanggal / status / search
 * @param {Object} params
 */
export async function getDaftarOpname(params = {}) {
  const response = await apiClient.get('/opname', { params })
  return response.data
}

/**
 * Mengambil rekap laporan opname pada tanggal tertentu
 * @param {string} tanggal - YYYY-MM-DD
 */
export async function getLaporanOpname(tanggal) {
  const response = await apiClient.get('/opname/laporan', {
    params: { tanggal },
  })
  return response.data?.data
}

/**
 * Mengambil detail satu data opname berdasarkan ID
 * @param {number|string} id
 */
export async function getDetailOpname(id) {
  const response = await apiClient.get(`/opname/${id}`)
  return response.data?.data
}
