const NAMA_BULAN_SINGKAT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
]

export const NAMA_BULAN_PANJANG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

export function formatTanggal(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  return `${d.getDate()} ${NAMA_BULAN_SINGKAT[d.getMonth()]} ${d.getFullYear()}`
}

export function formatTanggalIndonesia(date = new Date()) {
  return `${NAMA_HARI[date.getDay()]}, ${date.getDate()} ${NAMA_BULAN_PANJANG[date.getMonth()]} ${date.getFullYear()}`
}

export function sisaHari(dateStr, today = new Date()) {
  if (!dateStr) return null
  return Math.ceil((new Date(dateStr) - today) / (1000 * 60 * 60 * 24))
}

export function todayISOString(date = new Date()) {
  const bulan = String(date.getMonth() + 1).padStart(2, '0')
  const hari = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${bulan}-${hari}`
}

export function geserHariISO(baseIso, deltaHari) {
  const [y, m, d] = (baseIso || todayISOString()).split('-').map(Number)
  return todayISOString(new Date(y, m - 1, d + deltaHari))
}

export function akhirBulanISO(year, month) {
  const y = Number(year)
  const m = Number(month)
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) return ''
  return todayISOString(new Date(y, m, 0))
}

export function tambahBulanAkhirISO(baseIso, jumlahBulan) {
  const [y, m] = (baseIso || todayISOString()).split('-').map(Number)
  return todayISOString(new Date(y, m - 1 + jumlahBulan + 1, 0))
}

export function rentangHariTerakhirISO(jumlahHari) {
  const akhir = todayISOString()
  const mulai = geserHariISO(akhir, -(Math.max(1, jumlahHari) - 1))
  return { mulai, akhir }
}

export function rentangBulanIniISO() {
  const now = new Date()
  return {
    mulai: todayISOString(new Date(now.getFullYear(), now.getMonth(), 1)),
    akhir: todayISOString(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  }
}

export function rentangBulanLaluISO() {
  const now = new Date()
  return {
    mulai: todayISOString(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    akhir: todayISOString(new Date(now.getFullYear(), now.getMonth(), 0)),
  }
}
