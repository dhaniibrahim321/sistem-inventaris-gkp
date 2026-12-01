import { sisaHari } from '../../utils/dateHelpers'

export const STOK_MODES = {
  RINGKASAN: 'ringkasan',
  GUDANG: 'gudang',
  DISPLAY: 'display',
  KEDALUWARSA: 'kedaluwarsa',
}

export function getStokMode(pathname) {
  if (pathname === '/stok/gudang') return STOK_MODES.GUDANG
  if (pathname === '/stok/display') return STOK_MODES.DISPLAY
  if (pathname === '/stok/kedaluwarsa') return STOK_MODES.KEDALUWARSA
  return STOK_MODES.RINGKASAN
}

export const STOK_VIEW_META = {
  [STOK_MODES.RINGKASAN]: {
    title: 'Stok Barang',
    subtitle:
      'Lihat dan kelola stok gudang dan display berdasarkan kloter. Kloter yang sudah kedaluwarsa dapat diedit atau dihapus di sini.',
    hasHeaderActionSlot: true,
  },
  [STOK_MODES.GUDANG]: {
    title: 'Stok Gudang',
    subtitle:
      'Pantau stok barang di gudang per kloter untuk memantau ketersediaan barang dan kebutuhan restock.',
    hasHeaderActionSlot: false,
  },
  [STOK_MODES.DISPLAY]: {
    title: 'Stok Display',
    subtitle:
      'Pantau stok barang di rak display toko per kloter agar staf cepat mengetahui item yang perlu diisi ulang dari gudang.',
    hasHeaderActionSlot: true,
  },
  [STOK_MODES.KEDALUWARSA]: {
    title: 'Kedaluwarsa',
    subtitle:
      'Daftar seluruh kloter aktif yang masih memiliki stok, diurutkan dari yang sudah kedaluwarsa atau paling dekat tanggal kedaluwarsanya.',
    hasHeaderActionSlot: false,
  },
}

export const ROW_CLASS = {
  Tersedia: '',
  Menipis: 'bg-amber-50/60',
  Habis: 'bg-rose-50/60',
}

export const SELECT_CLASS =
  'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 ' +
  'focus:outline-none focus:ring-2 focus:ring-[#8A7CD9] focus:border-[#8A7CD9]'

export const STATUS_STOK_FILTER_OPTIONS = [
  { id: 'semua', label: 'Semua' },
  { id: 'Tersedia', label: 'Tersedia' },
  { id: 'Menipis', label: 'Menipis' },
  { id: 'Habis', label: 'Habis' },
]

export const PRESET_KEDALUWARSA = [
  { id: 'semua', label: 'Semua' },
  { id: 'expired', label: 'Sudah Expired' },
  { id: '3bulan', label: '≤ 3 Bulan', bulan: 3 },
  { id: '6bulan', label: '≤ 6 Bulan', bulan: 6 },
  { id: '9bulan', label: '≤ 9 Bulan', bulan: 9 },
  { id: '12bulan', label: '≤ 12 Bulan', bulan: 12 },
  { id: 'kosong', label: 'ED Belum Diisi' },
]

export function loadStokSettings() {
  const defaults = {
    stokKritisGudang: 5,
    stokKritisDisplay: 3,
    kadaluarsaBulan: 3,
    kadaluarsaMendesakHari: 30,
  }

  try {
    const saved = localStorage.getItem('inventaris_settings')
    if (!saved) return defaults
    return { ...defaults, ...JSON.parse(saved) }
  } catch {
    return defaults
  }
}

export function hitungStatus(view, stokMinimum) {
  const tersedia = view.gudang + view.display
  if (tersedia === 0) return 'Habis'
  if (tersedia <= stokMinimum) return 'Menipis'
  return 'Tersedia'
}

export function hitungStatusLokasi(jumlah, batasKritis) {
  const nilai = Number(jumlah ?? 0)
  if (nilai === 0) return 'Habis'
  if (nilai <= Number(batasKritis ?? 0)) return 'Menipis'
  return 'Tersedia'
}

export function cocokPresetKedaluwarsa(tanggalKadaluarsa, presetId) {
  if (!presetId || presetId === 'semua') return true
  if (presetId === 'kosong') return !tanggalKadaluarsa
  if (!tanggalKadaluarsa) return false

  const sisa = sisaHari(tanggalKadaluarsa)
  if (sisa === null) return false
  if (presetId === 'expired') return sisa <= 0

  const preset = PRESET_KEDALUWARSA.find((p) => p.id === presetId)
  if (!preset?.bulan) return true
  const maxHari = preset.bulan === 12 ? 365 : preset.bulan * 30
  return sisa <= maxHari
}

export function urutanSisaHari(tanggalKadaluarsa) {
  const sisa = sisaHari(tanggalKadaluarsa)
  return sisa === null ? Number.POSITIVE_INFINITY : sisa
}

export function cocokPencarian(item, keyword) {
  const cleaned = String(keyword ?? '').trim().toLowerCase()
  if (!cleaned) return true
  const terms = cleaned.split(/\s+/).filter(Boolean)
  const gabungan = [
    item?.sku,
    item?.nama ?? item?.namaBarang ?? item?.name,
    item?.varian,
    item?.brand,
  ]
    .map((val) => String(val ?? '').toLowerCase())
    .join(' ')
  return terms.every((term) => gabungan.includes(term))
}

export function mapDaftarStokResponse(rows) {
  if (!Array.isArray(rows)) return []
  return rows.map((b) => ({
    id: b.id_barang,
    sku: b.sku,
    nama: b.nama_barang,
    varian: b.varian || '',
    brand: b.brand || '',
    gambar: b.foto_url,
    stokGudang: Number(b.stok_gudang || 0),
    stokDisplay: Number(b.stok_display || 0),
    totalStok: Number(b.total || b.total_stok || 0),
    kloter: (b.kloter || []).map((k) => ({
      id: k.id_kloter,
      nomor:
        String(k.nama_kloter || '').replace(/[^0-9]/g, '') ||
        k.nama_kloter ||
        1,
      namaKloter: k.nama_kloter,
      tanggalKadaluarsa: k.tanggal_kedaluwarsa,
      stokGudang: Number(k.stok_gudang || 0),
      stokDisplay: Number(k.stok_display || 0),
      jumlahAwal: Number(
        k.jumlah_awal || k.stok_gudang + k.stok_display || 0
      ),
      sisaHari: k.sisa_hari,
    })),
  }))
}
