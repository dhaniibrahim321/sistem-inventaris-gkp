import apiClient from './apiClient'

export const STOK_RENDER_LIMIT = 500

export async function getDaftarStok(params = {}) {
  const safeLimit = Math.min(
    Math.max(1, Number(params.limit || STOK_RENDER_LIMIT)),
    STOK_RENDER_LIMIT
  )
  const response = await apiClient.get('/stok', {
    params: { ...params, limit: safeLimit },
  })
  return response.data
}

export async function getSemuaDaftarStokChunked(params = {}) {
  const all = []
  let page = 1
  let totalHalaman = 1
  const maxPages = 100

  while (page <= totalHalaman && page <= maxPages) {
    const res = await getDaftarStok({
      ...params,
      page,
      limit: STOK_RENDER_LIMIT,
    })
    const rows = Array.isArray(res?.data) ? res.data : []
    all.push(...rows)
    totalHalaman = Number(res?.meta?.total_halaman || 1)
    if (rows.length < STOK_RENDER_LIMIT) break
    page += 1
  }

  return all
}

/**
 * Mengambil detail stok satu barang beserta seluruh kloternya
 * @param {number|string} idBarang
 * @param {Object} params - { batas }
 */
export async function getDetailStokBarang(idBarang, params = {}) {
  const response = await apiClient.get(`/stok/barang/${idBarang}`, { params })
  return response.data?.data
}

/**
 * Menyesuaikan stok gudang dan display pada suatu kloter secara manual
 * @param {number|string} idKloter
 * @param {Object} data - { stok_gudang, stok_display, catatan }
 */
export async function sesuaikanStokKloter(idKloter, data) {
  const response = await apiClient.put(`/stok/kloter/${idKloter}`, data)
  return response.data
}

/**
 * Mengurangi stok display pada suatu kloter (misal: terjual, rusak, susut)
 * @param {number|string} idKloter
 * @param {Object} data - { jumlah, catatan }
 */
export async function kurangiStokDisplay(idKloter, data) {
  const response = await apiClient.post(
    `/stok/kloter/${idKloter}/kurangi-display`,
    typeof data === 'number' ? { jumlah: data } : data
  )
  return response.data
}

export async function kurangiStokGudang(idKloter, data) {
  const response = await apiClient.post(
    `/stok/kloter/${idKloter}/kurangi-gudang`,
    typeof data === 'number' ? { jumlah: data } : data
  )
  return response.data
}

export async function tarikKloter(data) {
  const response = await apiClient.post('/stok/kloter/tarik', data)
  return response.data
}

export async function hapusKloter(idKloter) {
  const response = await apiClient.delete(`/stok/kloter/${idKloter}`)
  return response.data
}
