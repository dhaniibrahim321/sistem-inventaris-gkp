import { clearAuthSession } from './apiClient'

const API_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'

async function request(endpoint, method = 'GET', data = null) {
  const token = localStorage.getItem('token') || localStorage.getItem('sigkp_token')

  const response = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && {
        Authorization: `Bearer ${token}`,
      }),
    },
    ...(data && {
      body: JSON.stringify(data),
    }),
  })

  let result = {}
  try {
    result = await response.json()
  } catch {
    result = {}
  }

  if (response.status === 401) {
    const message = result.message || 'Sesi login telah berakhir. Silakan login kembali.'
    clearAuthSession()
    sessionStorage.setItem('auth_notice', message)
    if (window.location.pathname !== '/') {
      window.location.href = '/'
    }
    throw new Error(message)
  }

  if (!response.ok || !(result.success || result.status === 'success')) {
    throw new Error(result.message || 'Terjadi kesalahan API.')
  }

  return result
}

export const RENDER_DATA_LIMIT = 500

function mapBarangItem(item) {
  return {
    id: Number(item.id_barang),
    sku: item.sku,
    nama: item.nama_barang,
    varian: item.varian || '',
    brand: item.brand || '',
    gambar: item.foto_url || '',
    stokGudang: Number(item.stok_gudang || 0),
    stokDisplay: Number(item.stok_display || 0),
    totalStok: Number(item.total_stok || 0),
    kloter: (item.kloter || []).map((k) => ({
      id: Number(k.id),
      nomor: Number(k.nomor || 0),
      jumlahAwal: Number(k.jumlahAwal || 0),
      stokGudang: Number(k.stokGudang || 0),
      stokDisplay: Number(k.stokDisplay || 0),
      tanggalMasuk: k.tanggalMasuk || '',
      tanggalKadaluarsa: k.tanggalKadaluarsa || '',
      lokasiRak: k.lokasiRak || '',
      catatan: k.catatan || '',
    })),
  }
}

export async function getBarangPaginated({
  q = '',
  brand = '',
  varian = '',
  page = 1,
  limit = RENDER_DATA_LIMIT,
} = {}) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || RENDER_DATA_LIMIT), RENDER_DATA_LIMIT)
  const qs = new URLSearchParams({
    page: String(page),
    limit: String(safeLimit),
    ...(q ? { q } : {}),
    ...(brand ? { brand } : {}),
    ...(varian ? { varian } : {}),
  }).toString()
  const result = await request(`/barang?${qs}`)
  return {
    data: Array.isArray(result.data) ? result.data.map(mapBarangItem) : [],
    meta: result.meta || { page: 1, limit: safeLimit, total: (result.data || []).length, total_halaman: 1 },
  }
}

export async function getBarang(params = {}) {
  const { data } = await getBarangPaginated(params)
  return data
}

export async function tambahBarang(data) {
  return request('/barang', 'POST', data)
}

export async function editBarang(id, data) {
  return request(`/barang/${id}`, 'PUT', data)
}

export async function hapusBarang(id) {
  return request(`/barang/${id}`, 'DELETE')
}

export async function getRiwayat({
  limit = RENDER_DATA_LIMIT,
  jenis = '',
  mulai = '',
  akhir = '',
  search = '',
} = {}) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || RENDER_DATA_LIMIT), RENDER_DATA_LIMIT)
  const qs = new URLSearchParams({
    limit: String(safeLimit),
    ...(jenis ? { jenis } : {}),
    ...(mulai ? { mulai } : {}),
    ...(akhir ? { akhir } : {}),
    ...(search ? { search } : {}),
  }).toString()
  const result = await request(`/riwayat?${qs}`)

  return result.data
}

export async function getRiwayatImportDetail(
  idImport,
  { page = 1, limit = 50, search = '' } = {}
) {
  const qs = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    ...(search ? { search } : {}),
  }).toString()
  const result = await request(`/riwayat/import/${idImport}?${qs}`)
  return result.data
}

export async function getRiwayatOpnameSessionDetail(
  sessionKey,
  { page = 1, limit = 50, search = '' } = {}
) {
  const qs = new URLSearchParams({
    key: String(sessionKey),
    page: String(page),
    limit: String(limit),
    ...(search ? { search } : {}),
  }).toString()
  const result = await request(`/riwayat/opname-session?${qs}`)
  return result.data
}
