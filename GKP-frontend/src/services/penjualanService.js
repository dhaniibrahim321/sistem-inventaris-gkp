import apiClient from './apiClient'

export async function cekImportPenjualan(payload) {
  const response = await apiClient.post('/penjualan/import/check', payload, {
    timeout: 60000,
  })
  return response.data
}

export async function importPenjualanExcel(payload) {
  const response = await apiClient.post('/penjualan/import', payload, {
    timeout: 120000,
  })
  return response.data
}
