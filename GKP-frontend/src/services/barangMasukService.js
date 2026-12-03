import apiClient from './apiClient'

export async function simpanBarangMasuk(data) {
  const response = await apiClient.post('/barang-masuk', data)
  return response.data
}

export async function getRiwayatBarangMasuk(params = {}) {
  const response = await apiClient.get('/barang-masuk', { params })
  return response.data
}

export async function cekHashImportBarangMasuk(hash) {
  const response = await apiClient.get('/barang-masuk/import/check', {
    params: { hash },
  })
  return response.data
}

export async function importBarangMasukExcel(payload) {
  const response = await apiClient.post('/barang-masuk/import', payload, {
    timeout: 120000,
  })
  return response.data
}
