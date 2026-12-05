import apiClient from './apiClient'

export const CABANG_GKP = [
  'GKP Grendeng',
  'GKP Kembaran',
  'GKP Purbalingga',
  'GKP Kroya',
]

export async function simpanTransferBatch(payload) {
  const res = await apiClient.post('/transfer/batch', payload)
  return res.data
}

export async function cekImportTransfer(payload) {
  const res = await apiClient.post('/transfer/import/check', payload, {
    timeout: 60000,
  })
  return res.data
}

export async function importTransferExcel(payload) {
  const res = await apiClient.post('/transfer/import', payload, {
    timeout: 180000,
  })
  return res.data
}
