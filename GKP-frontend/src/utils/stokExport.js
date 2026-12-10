import {
  STOK_MODES,
  hitungStatus,
  hitungStatusLokasi,
  urutanSisaHari,
} from '../components/stok/stokViewUtils'
import { formatBulanTahun, sisaHari } from './dateHelpers'
import { SEMUA_KLOTER, getKloterList, getStokView } from './kloterHelpers'
import { downloadStyledReportExcel } from './styledExcel'

const MODE_LABEL = {
  [STOK_MODES.RINGKASAN]: {
    sheet: 'Stok Barang',
    file: 'Stok_Barang',
    title: 'LAPORAN POSISI STOK BARANG (GUDANG & DISPLAY)',
  },
  [STOK_MODES.GUDANG]: {
    sheet: 'Stok Gudang',
    file: 'Stok_Gudang',
    title: 'LAPORAN STOK GUDANG',
  },
  [STOK_MODES.DISPLAY]: {
    sheet: 'Stok Display',
    file: 'Stok_Display',
    title: 'LAPORAN STOK DISPLAY',
  },
  [STOK_MODES.KEDALUWARSA]: {
    sheet: 'Stok Kedaluwarsa',
    file: 'Stok_Kedaluwarsa',
    title: 'LAPORAN KEDALUWARSA KLOTER AKTIF',
  },
}

function tanggalFileHariIni() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function amanUntukSelExcel(nilai) {
  if (nilai === null || nilai === undefined || nilai === '') return '-'
  const teks = String(nilai)
  if (/^[=+\-@\t\r]/.test(teks)) {
    return `'${teks}`
  }
  return teks
}

export function hitungTotalKloterAktif(barangAktif) {
  if (!Array.isArray(barangAktif)) return 0
  let total = 0
  for (let i = 0; i < barangAktif.length; i += 1) {
    const kloterList = getKloterList(barangAktif[i])
    for (let j = 0; j < kloterList.length; j += 1) {
      if (kloterList[j].stokGudang + kloterList[j].stokDisplay > 0) {
        total += 1
      }
    }
  }
  return total
}

export function buildAllItemExportRows(barangAktif, { batasGudang, batasDisplay }) {
  return (barangAktif || []).map((item) => {
    const view = getStokView(item, SEMUA_KLOTER)
    const kloterList = getKloterList(item)
    const stokMinimum = Number(item.stokMinimum ?? 0)
    return {
      ...item,
      kloterList,
      view,
      status: hitungStatus(view, stokMinimum),
      statusGudang: hitungStatusLokasi(view.gudang, batasGudang),
      statusDisplay: hitungStatusLokasi(view.display, batasDisplay),
    }
  })
}

export function buildAllKedaluwarsaExportRows(barangAktif) {
  const daftar = []
  ;(barangAktif || []).forEach((item) => {
    getKloterList(item).forEach((kloter) => {
      if (kloter.stokGudang + kloter.stokDisplay <= 0) return
      daftar.push({
        sku: item.sku,
        nama: item.nama,
        varian: item.varian,
        brand: item.brand,
        kloter,
        namaKloter: kloter.namaKloter || `Kloter ${kloter.nomor}`,
        tanggalKadaluarsa: kloter.tanggalKadaluarsa,
        sisa: sisaHari(kloter.tanggalKadaluarsa),
        stokGudang: kloter.stokGudang,
        stokDisplay: kloter.stokDisplay,
      })
    })
  })

  daftar.sort((a, b) => {
    const sa = urutanSisaHari(a.tanggalKadaluarsa)
    const sb = urutanSisaHari(b.tanggalKadaluarsa)
    if (sa !== sb) return sa - sb
    if (a.tanggalKadaluarsa && b.tanggalKadaluarsa) {
      const cmpTgl = String(a.tanggalKadaluarsa).localeCompare(String(b.tanggalKadaluarsa))
      if (cmpTgl !== 0) return cmpTgl
    }
    const cmpNama = String(a.nama || '').localeCompare(String(b.nama || ''), 'id')
    if (cmpNama !== 0) return cmpNama
    return Number(a.kloter?.nomor || 0) - Number(b.kloter?.nomor || 0)
  })

  return daftar
}

export function buildStokSheetData({
  mode,
  scope,
  filteredRows,
  allBarang,
  batasGudang,
  batasDisplay,
}) {
  if (mode === STOK_MODES.KEDALUWARSA) {
    const rows =
      scope === 'semua'
        ? buildAllKedaluwarsaExportRows(allBarang)
        : Array.isArray(filteredRows)
          ? filteredRows
          : []

    const headers = [
      'No',
      'SKU',
      'Nama Barang',
      'Varian',
      'Brand',
      'Nama Kloter',
      'Kedaluwarsa',
      'Sisa Hari',
      'Stok Gudang',
      'Stok Display',
      'Total Stok',
    ]

    const body = rows.map((row, idx) => {
      const gudang = Number(row.stokGudang ?? 0)
      const display = Number(row.stokDisplay ?? 0)
      const sisaLabel =
        row.sisa === null || row.sisa === undefined
          ? '-'
          : row.sisa <= 0
            ? 'Expired'
            : `${row.sisa} hari`
      return [
        idx + 1,
        amanUntukSelExcel(row.sku),
        amanUntukSelExcel(row.nama),
        amanUntukSelExcel(row.varian),
        amanUntukSelExcel(row.brand),
        amanUntukSelExcel(row.namaKloter),
        row.tanggalKadaluarsa ? formatBulanTahun(row.tanggalKadaluarsa) : '-',
        sisaLabel,
        gudang,
        display,
        gudang + display,
      ]
    })

    const cols = [
      { wch: 6 },
      { wch: 18 },
      { wch: 34 },
      { wch: 20 },
      { wch: 20 },
      { wch: 14 },
      { wch: 14 },
      { wch: 12 },
      { wch: 13 },
      { wch: 13 },
      { wch: 12 },
    ]

    return { headers, body, cols }
  }

  const rows =
    scope === 'semua'
      ? buildAllItemExportRows(allBarang, { batasGudang, batasDisplay })
      : Array.isArray(filteredRows)
        ? filteredRows
        : []

  const headers = [
    'No',
    'SKU',
    'Nama Barang',
    'Varian',
    'Brand',
    'Kloter',
    'Kedaluwarsa',
    'Stok Gudang',
    'Stok Display',
    'Total Stok',
    'Status',
  ]

  const body = rows.map((row, idx) => {
    const view = row.view || { gudang: 0, display: 0, total: 0, kadaluarsa: '', kloter: null }
    const kloterList = Array.isArray(row.kloterList) ? row.kloterList : []
    const kloterLabel = view.kloter
      ? `Kloter ${view.kloter.nomor}`
      : kloterList.length > 0
        ? `Semua (${kloterList.length} Kloter)`
        : '-'
    const statusLabel =
      mode === STOK_MODES.GUDANG
        ? row.statusGudang
        : mode === STOK_MODES.DISPLAY
          ? row.statusDisplay
          : row.status

    return [
      idx + 1,
      amanUntukSelExcel(row.sku),
      amanUntukSelExcel(row.nama),
      amanUntukSelExcel(row.varian),
      amanUntukSelExcel(row.brand),
      kloterLabel,
      view.kadaluarsa ? formatBulanTahun(view.kadaluarsa) : '-',
      Number(view.gudang ?? 0),
      Number(view.display ?? 0),
      Number(view.total ?? Number(view.gudang ?? 0) + Number(view.display ?? 0)),
      statusLabel || '-',
    ]
  })

  const cols = [
    { wch: 6 },
    { wch: 18 },
    { wch: 34 },
    { wch: 20 },
    { wch: 20 },
    { wch: 18 },
    { wch: 14 },
    { wch: 13 },
    { wch: 13 },
    { wch: 12 },
    { wch: 12 },
  ]

  return { headers, body, cols }
}

export async function eksporStokExcel({
  mode,
  scope,
  filteredRows,
  allBarang,
  batasGudang,
  batasDisplay,
}) {
  const { headers, body, cols } = buildStokSheetData({
    mode,
    scope,
    filteredRows,
    allBarang,
    batasGudang,
    batasDisplay,
  })

  if (body.length === 0) {
    return { count: 0, fileName: '' }
  }

  const meta = MODE_LABEL[mode] || MODE_LABEL[STOK_MODES.RINGKASAN]
  const scopeSlug = scope === 'semua' ? 'Semua' : 'Filter'
  const scopeLabel = scope === 'semua' ? 'Seluruh Data' : 'Sesuai Filter Aktif'
  const fileName = `${meta.file}_${scopeSlug}_${tanggalFileHariIni()}.xlsx`
  const isKedaluwarsa = mode === STOK_MODES.KEDALUWARSA

  return downloadStyledReportExcel({
    fileName,
    sheetName: meta.sheet,
    title: meta.title,
    subtitle: `Cakupan: ${scopeLabel} • Total ${body.length.toLocaleString('id-ID')} baris • Diunduh ${new Date().toLocaleString('id-ID')}`,
    headers,
    rows: body,
    colWidths: cols.map((c) => c.wch),
    alignments: isKedaluwarsa
      ? ['center', 'left', 'left', 'left', 'left', 'center', 'center', 'center', 'right', 'right', 'right']
      : ['center', 'left', 'left', 'left', 'left', 'center', 'center', 'right', 'right', 'right', 'center'],
    numberCols: isKedaluwarsa ? [0, 8, 9, 10] : [0, 7, 8, 9],
    textCols: [1],
    boldCols: isKedaluwarsa ? [10] : [9],
    statusColIndex: isKedaluwarsa ? 7 : 10,
  })
}
