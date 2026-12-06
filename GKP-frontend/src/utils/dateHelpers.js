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

export function formatBulanTahun(dateStr) {
  if (!dateStr) return '-'
  const raw = String(dateStr).trim()
  const match = raw.match(/^(\d{4})-(\d{2})/)
  if (match) {
    const tahun = Number(match[1])
    const bulanIdx = Number(match[2]) - 1
    if (bulanIdx >= 0 && bulanIdx < 12) {
      return `${NAMA_BULAN_SINGKAT[bulanIdx]} ${tahun}`
    }
  }
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '-'
  return `${NAMA_BULAN_SINGKAT[d.getMonth()]} ${d.getFullYear()}`
}

export function keBulanInput(dateStr) {
  if (!dateStr) return ''
  const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})/)
  return match ? `${match[1]}-${match[2]}` : ''
}

export function bulanKeAkhirBulanISO(value) {
  if (!value) return ''
  const raw = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  const match = raw.match(/^(\d{4})-(\d{2})$/)
  if (!match) return ''
  return akhirBulanISO(Number(match[1]), Number(match[2]))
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
