import apiClient from './apiClient'

export async function simpanPergerakan(data) {
  const response = await apiClient.post('/pergerakan', data)
  return response.data
}

export async function simpanPergerakanBatch(data) {
  const response = await apiClient.post('/pergerakan/batch', data)
  return response.data
}

export async function cekImportPergerakan(data) {
  const response = await apiClient.post('/pergerakan/import/check', data, { timeout: 60000 })
  return response.data
}

export async function importPergerakanExcel(data) {
  const response = await apiClient.post('/pergerakan/import', data, { timeout: 180000 })
  return response.data
}

export async function getKloterByBarang(idBarang, params = {}) {
  const response = await apiClient.get(`/kloter/${idBarang}`, { params })
  return response.data
}

export async function getRiwayatPergerakan(params = {}) {
  const response = await apiClient.get('/pergerakan', { params })
  return response.data
}
