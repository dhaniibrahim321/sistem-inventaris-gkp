import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Download, Eye, Search } from 'lucide-react'
import { Button, Select, Badge, Table } from '../components/common'
import RiwayatImportDetailModal from '../components/RiwayatImportDetailModal'
import RiwayatOpnameDetailModal from '../components/RiwayatOpnameDetailModal'
import { sortRiwayatTerbaru } from '../services/riwayatService'
import { jenisAktivitasList } from '../services/data/riwayatData'
import {
  formatTanggal,
  rentangBulanIniISO,
  rentangBulanLaluISO,
  rentangHariTerakhirISO,
  todayISOString,
} from '../utils/dateHelpers'
import { getRiwayat } from '../services/api'
import { downloadStyledReportExcel } from '../utils/styledExcel'

const jenisBadge = {
  barang: <Badge variant="info">Data Barang</Badge>,
  masuk: <Badge variant="success">Barang Masuk</Badge>,
  pergerakan: <Badge variant="default">Pergerakan ke Display</Badge>,
  transfer: <Badge variant="info">Transfer Cabang</Badge>,
  penjualan: <Badge variant="danger">Penjualan</Badge>,
  retur: <Badge variant="warning">Retur, Rusak &amp; Kedaluwarsa</Badge>,
  stok: <Badge variant="purple">Penyesuaian / Pengurangan Stok</Badge>,
  opname: <Badge variant="warning">Stok Opname</Badge>,
}

const jenisLabelMap = Object.fromEntries(
  jenisAktivitasList.map((item) => [item.value, item.label])
)

export default function RiwayatPage({ riwayat, setRiwayat }) {
  const { state: lokasiState } = useLocation()
  const asal = lokasiState?.dariDashboard ? lokasiState : null

  const [tanggalMulai, setTanggalMulai] = useState(asal?.tanggalMulai ?? '')
  const [tanggalAkhir, setTanggalAkhir] = useState(asal?.tanggalAkhir ?? '')
  const [jenisFilter, setJenisFilter] = useState(asal?.jenis ?? '')
  const [skuFilter, setSkuFilter] = useState(asal?.sku ?? '')
  const [dariDashboard, setDariDashboard] = useState(Boolean(asal))
  const [skuPersis, setSkuPersis] = useState(asal?.sku ?? '')
  const [detailImportId, setDetailImportId] = useState(null)
  const [detailOpnameKey, setDetailOpnameKey] = useState(null)

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      if (typeof setRiwayat === 'function') {
        getRiwayat({
          limit: 500,
          jenis: jenisFilter,
          mulai: tanggalMulai,
          akhir: tanggalAkhir,
          search: skuPersis || skuFilter,
        })
          .then((data) => {
            if (!cancelled && Array.isArray(data)) {
              setRiwayat(data)
            }
          })
          .catch((err) => {
            console.warn('Gagal menyinkronkan riwayat aktivitas:', err.message)
          })
      }
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [setRiwayat, jenisFilter, tanggalMulai, tanggalAkhir, skuPersis, skuFilter])

  const filteredLog = sortRiwayatTerbaru(riwayat).filter((log) => {
    const tgl = String(
      (dariDashboard ? log.tanggalTransaksi || log.tanggal : log.tanggal) || ''
    ).slice(0, 10)
    const matchMulai = !tanggalMulai || (tgl && tgl >= tanggalMulai)
    const matchAkhir = !tanggalAkhir || (tgl && tgl <= tanggalAkhir)
    const matchJenis = !jenisFilter || log.jenis === jenisFilter
    const keyword = skuFilter.trim().toLowerCase()
    const terms = keyword ? keyword.split(/\s+/).filter(Boolean) : []
    const gabungan = [log.sku, log.nama, log.keterangan, log.oleh]
      .map((val) => String(val ?? '').toLowerCase())
      .join(' ')
    const matchSku = skuPersis
      ? log.sku === skuPersis
      : terms.length === 0 || terms.every((term) => gabungan.includes(term))
    return matchMulai && matchAkhir && matchJenis && matchSku
  })

  function resetFilter() {
    setTanggalMulai('')
    setTanggalAkhir('')
    setJenisFilter('')
    setSkuFilter('')
    setSkuPersis('')
    setDariDashboard(false)
  }

  const filterActive = tanggalMulai || tanggalAkhir || jenisFilter || skuFilter

  const todayIso = todayISOString()
  const preset7Hari = rentangHariTerakhirISO(7)
  const presetBulanIni = rentangBulanIniISO()
  const presetBulanLalu = rentangBulanLaluISO()

  const presetTanggalList = [
    { id: 'semua', label: 'Semua Waktu', mulai: '', akhir: '' },
    { id: 'hari_ini', label: 'Hari Ini', mulai: todayIso, akhir: todayIso },
    { id: '7_hari', label: '7 Hari', mulai: preset7Hari.mulai, akhir: preset7Hari.akhir },
    { id: 'bulan_ini', label: 'Bulan Ini', mulai: presetBulanIni.mulai, akhir: presetBulanIni.akhir },
    { id: 'bulan_lalu', label: 'Bulan Lalu', mulai: presetBulanLalu.mulai, akhir: presetBulanLalu.akhir },
  ]

  function pilihPresetTanggal(preset) {
    setTanggalMulai(preset.mulai)
    setTanggalAkhir(preset.akhir)
    setDariDashboard(false)
  }

  async function handleExportExcel() {
    if (filteredLog.length === 0) {
      alert('Tidak ada data riwayat yang sesuai filter untuk diunduh.')
      return
    }

    const isOpnameOnly = jenisFilter === 'opname'
    const headers = isOpnameOnly
      ? [
          'No',
          'Tanggal',
          'Waktu',
          'Jenis',
          'SKU',
          'Nama Barang',
          'Stok Sistem',
          'Stok Fisik',
          'Selisih',
          'Keterangan',
          'Oleh',
        ]
      : [
          'No',
          'Tanggal',
          'Waktu',
          'Jenis',
          'SKU',
          'Nama Barang',
          'Keterangan',
          'Oleh',
        ]

    const dataRows = filteredLog.map((log, idx) =>
      isOpnameOnly
        ? [
            idx + 1,
            formatTanggal(log.tanggal),
            log.waktu || '-',
            jenisLabelMap[log.jenis] || log.jenis || '-',
            log.sku || '-',
            log.nama || '-',
            log.stokSistem ?? '-',
            log.stokFisik ?? '-',
            log.selisihOpname ?? log.jumlah ?? '-',
            log.keterangan || '-',
            log.oleh || '-',
          ]
        : [
            idx + 1,
            formatTanggal(log.tanggal),
            log.waktu || '-',
            jenisLabelMap[log.jenis] || log.jenis || '-',
            log.sku || '-',
            log.nama || '-',
            log.keterangan || '-',
            log.oleh || '-',
          ]
    )

    const rentangInfo =
      tanggalMulai && tanggalAkhir
        ? `${tanggalMulai} s/d ${tanggalAkhir}`
        : tanggalMulai
          ? `Mulai ${tanggalMulai}`
          : tanggalAkhir
            ? `Sampai ${tanggalAkhir}`
            : 'Semua Waktu'
    const jenisInfo = jenisFilter
      ? jenisLabelMap[jenisFilter] || jenisFilter
      : 'Semua Jenis'
    const pencarianInfo = skuFilter.trim() ? `"${skuFilter.trim()}"` : '-'

    await downloadStyledReportExcel({
      fileName: `Laporan_Riwayat_Aktivitas_${todayIso}.xlsx`,
      sheetName: 'Riwayat Aktivitas',
      title: 'LAPORAN RIWAYAT AKTIVITAS INVENTARIS SIGKP',
      subtitle: `Periode: ${rentangInfo} • Jenis: ${jenisInfo} • Pencarian: ${pencarianInfo} • Diunduh ${new Date().toLocaleString('id-ID')}`,
      headers,
      rows: dataRows,
      colWidths: isOpnameOnly
        ? [6, 14, 9, 16, 18, 30, 13, 13, 11, 42, 18]
        : [6, 14, 9, 22, 18, 30, 48, 18],
      alignments: isOpnameOnly
        ? ['center', 'center', 'center', 'center', 'left', 'left', 'right', 'right', 'right', 'left', 'left']
        : ['center', 'center', 'center', 'center', 'left', 'left', 'left', 'left'],
      numberCols: isOpnameOnly ? [0, 6, 7] : [0],
      signedCols: isOpnameOnly ? [8] : [],
      textCols: [4],
      boldCols: isOpnameOnly ? [8, 10] : [7],
    })
  }

  const columns = [
    {
      key: 'tanggal',
      label: 'Tanggal',
      render: (value) => formatTanggal(value),
    },
    { key: 'waktu', label: 'Waktu' },
    {
      key: 'jenis',
      label: 'Jenis Aktivitas',
      render: (value) => jenisBadge[value] ?? value,
    },
    { key: 'sku', label: 'SKU' },
    { key: 'nama', label: 'Nama Barang' },
    {
      key: 'keterangan',
      label: 'Keterangan',
      render: (value, row) => (
        <div className="flex items-center gap-2.5">
          <span>{value}</span>
          {row.importId && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setDetailImportId(row.importId)
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#8A7CD9]/50 bg-[#EDEAFF] px-2.5 py-1 text-xs font-semibold text-[#5B528D] transition-colors hover:bg-[#5B528D] hover:text-white"
            >
              <Eye size={13} />
              <span>Lihat Rincian</span>
            </button>
          )}
          {row.opnameSessionKey && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setDetailOpnameKey(row.opnameSessionKey)
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-600 hover:text-white"
            >
              <Eye size={13} />
              <span>Lihat Rincian</span>
            </button>
          )}
        </div>
      ),
    },
    {
      key: 'oleh',
      label: 'Oleh',
      render: (value) => (
        <span className="font-bold text-slate-900">
          {value || '-'}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Riwayat Aktivitas</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Catatan seluruh aktivitas: data barang, barang masuk, pergerakan ke display,
            transfer cabang, penjualan, retur kedaluwarsa, penyesuaian stok, dan stok opname.
          </p>
        </div>

        <Button
          type="button"
          variant="outlineBrand"
          onClick={handleExportExcel}
        >
          <Download size={16} className="mr-1.5" />
          Export Excel
        </Button>
      </header>

      <section aria-label="Filter riwayat aktivitas" className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-600 mr-1">
              Rentang Cepat:
            </span>
            {presetTanggalList.map((preset) => {
              const aktif =
                tanggalMulai === preset.mulai && tanggalAkhir === preset.akhir
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => pilihPresetTanggal(preset)}
                  aria-pressed={aktif}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    aktif
                      ? 'border-[#5B528D] bg-[#5B528D] text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-[#EDEAFF] hover:text-[#5B528D]'
                  }`}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>

          {filterActive && (
            <button
              type="button"
              onClick={resetFilter}
              className="text-xs font-medium text-rose-600 hover:text-rose-700"
            >
              Reset Filter
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="riwayat-dari" className="block text-sm font-medium text-slate-700 mb-1">Dari Tanggal</label>
            <input
              id="riwayat-dari"
              type="date"
              value={tanggalMulai}
              onChange={(e) => setTanggalMulai(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
            />
          </div>
          <div>
            <label htmlFor="riwayat-sampai" className="block text-sm font-medium text-slate-700 mb-1">Sampai Tanggal</label>
            <input
              id="riwayat-sampai"
              type="date"
              value={tanggalAkhir}
              onChange={(e) => setTanggalAkhir(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
            />
          </div>
          <Select
            label="Jenis Aktivitas"
            name="jenisFilter"
            value={jenisFilter}
            onChange={(e) => setJenisFilter(e.target.value)}
            placeholder="Semua Jenis"
            options={jenisAktivitasList}
          />
          <div>
            <label htmlFor="riwayat-sku" className="block text-sm font-medium text-slate-700 mb-1">SKU / Nama Barang</label>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="riwayat-sku"
                type="text"
                value={skuFilter}
                onChange={(e) => {
                  setSkuFilter(e.target.value)
                  setSkuPersis('')
                }}
                placeholder="Cari SKU / nama..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
              />
            </div>
          </div>
        </div>
      </section>

      {dariDashboard && (
        <p className="rounded-lg bg-[#EDEAFF] px-3 py-2 text-xs text-[#5B528D]">
          Menampilkan {filteredLog.length} aktivitas dari Dashboard (
          {jenisFilter === 'masuk'
            ? 'Perputaran Barang Gudang'
            : 'Perputaran Barang Display'}
          ). Tekan "Reset Filter" untuk melihat semua aktivitas.
        </p>
      )}

      <section aria-label="Tabel riwayat aktivitas">
        <Table
          columns={columns}
          data={filteredLog}
          onRowClick={(row) => {
            if (row.importId) setDetailImportId(row.importId)
            else if (row.opnameSessionKey) setDetailOpnameKey(row.opnameSessionKey)
          }}
        />
      </section>

      <RiwayatImportDetailModal
        key={detailImportId || 'closed'}
        importId={detailImportId}
        onClose={() => setDetailImportId(null)}
      />

      <RiwayatOpnameDetailModal
        key={detailOpnameKey || 'opname-closed'}
        sessionKey={detailOpnameKey}
        onClose={() => setDetailOpnameKey(null)}
      />
    </div>
  )
}
