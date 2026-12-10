import apiClient from './apiClient'

export const KATEGORI_RETUR = ['Retur ke Supplier', 'Barang Rusak / Pecah']

export const SUMBER_STOK_RETUR = [
  { value: 'gudang', label: 'Stok Gudang' },
  { value: 'display', label: 'Stok Display' },
]

export async function simpanReturBatch(payload) {
  const response = await apiClient.post('/retur/batch', payload)
  return response.data
}

export async function cekImportRetur(payload) {
  const response = await apiClient.post('/retur/import/check', payload, {
    timeout: 60000,
  })
  return response.data
}

export async function importReturExcel(payload) {
  const response = await apiClient.post('/retur/import', payload, {
    timeout: 120000,
  })
  return response.data
}
