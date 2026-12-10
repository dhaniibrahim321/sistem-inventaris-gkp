import { useEffect, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  Loader2,
  Search,
  X,
} from 'lucide-react'
import { Badge, Button } from './common'
import { getRiwayatOpnameSessionDetail } from '../services/api'
import { formatTanggal } from '../utils/dateHelpers'
import { downloadStyledReportExcel } from '../utils/styledExcel'

const PAGE_SIZE = 50

const STATUS_BADGE = {
  sesuai: <Badge variant="success">Sesuai</Badge>,
  kurang: <Badge variant="danger">Kurang</Badge>,
  lebih: <Badge variant="warning">Lebih</Badge>,
}

const STATUS_TEXT = {
  sesuai: 'Sesuai',
  kurang: 'Kurang',
  lebih: 'Lebih',
}

export default function RiwayatOpnameDetailModal({ sessionKey, onClose }) {
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim())
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    if (!sessionKey) return undefined
    let cancelled = false
    setLoading(true)
    setError('')

    getRiwayatOpnameSessionDetail(sessionKey, {
      page,
      limit: PAGE_SIZE,
      search: searchQuery,
    })
      .then((data) => {
        if (!cancelled) setDetail(data)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || 'Gagal memuat rincian sesi stok opname.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [sessionKey, page, searchQuery])

  if (!sessionKey) return null

  const info = detail?.session_info || null
  const items = detail?.items || []
  const meta = detail?.meta || { page: 1, limit: PAGE_SIZE, total_items: 0, total_pages: 1 }
  const startRow = meta.total_items === 0 ? 0 : (meta.page - 1) * meta.limit + 1
  const endRow = Math.min(meta.page * meta.limit, meta.total_items)

  async function handleExportExcel() {
    if (!sessionKey || exporting) return
    setExporting(true)
    try {
      const rows = []
      let headerInfo = info
      let curPage = 1
      let totalPages = 1
      while (curPage <= totalPages && curPage <= 50) {
        const chunk = await getRiwayatOpnameSessionDetail(sessionKey, {
          page: curPage,
          limit: 500,
          search: searchQuery,
        })
        if (chunk?.session_info) headerInfo = chunk.session_info
        const chunkItems = Array.isArray(chunk?.items) ? chunk.items : []
        rows.push(...chunkItems)
        totalPages = Number(chunk?.meta?.total_pages || 1)
        if (chunkItems.length < 500) break
        curPage += 1
      }
      if (rows.length === 0) {
        alert('Tidak ada rincian opname untuk diunduh.')
        return
      }

      const headers = [
        'No',
        'SKU',
        'Nama Barang',
        'Varian',
        'Brand',
        'Kloter',
        'Stok Sistem',
        'Stok Fisik',
        'Selisih',
        'Status',
        'Keterangan',
        'Oleh',
      ]

      const body = rows.map((row, idx) => [
        idx + 1,
        row.sku || '-',
        row.nama_barang || '-',
        row.varian || '-',
        row.brand || '-',
        row.nama_kloter || '-',
        Number(row.stok_sistem ?? 0),
        Number(row.stok_fisik ?? 0),
        Number(row.selisih ?? 0),
        STATUS_TEXT[row.status] || row.status || '-',
        row.catatan || '-',
        headerInfo?.oleh || '-',
      ])

      const tglFile = headerInfo?.tanggal_opname || 'opname'
      await downloadStyledReportExcel({
        fileName: `Rincian_Stok_Opname_${tglFile}.xlsx`,
        sheetName: 'Rincian Stok Opname',
        title: 'RINCIAN SESI STOK OPNAME INVENTARIS',
        subtitle: `Tgl Opname: ${formatTanggal(headerInfo?.tanggal_opname)} • Oleh: ${headerInfo?.oleh || '-'} • Total ${rows.length} barang • Diunduh ${new Date().toLocaleString('id-ID')}`,
        headers,
        rows: body,
        colWidths: [6, 18, 32, 18, 18, 12, 13, 13, 11, 12, 28, 18],
        alignments: ['center', 'left', 'left', 'left', 'left', 'center', 'right', 'right', 'right', 'center', 'left', 'left'],
        numberCols: [0, 6, 7],
        signedCols: [8],
        textCols: [1],
        boldCols: [7, 8, 11],
        statusColIndex: 9,
      })
    } catch (err) {
      alert(err.message || 'Gagal mengekspor rincian stok opname.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="riwayat-opname-detail-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <ClipboardCheck size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="riwayat-opname-detail-title"
                  className="text-base font-semibold text-slate-800"
                >
                  Rincian Sesi Stok Opname
                </h3>
                <Badge variant="warning">Stok Opname</Badge>
              </div>
              {info && (
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  Tgl Opname: <strong className="text-slate-700">{formatTanggal(info.tanggal_opname)}</strong> •
                  Disimpan {formatTanggal(info.tanggal)} {info.waktu} •
                  Oleh <strong className="font-bold text-slate-900">{info.oleh}</strong> •{' '}
                  <strong>{info.total_item}</strong> barang (
                  <span className="text-emerald-700 font-semibold">{info.sesuai} sesuai</span>,{' '}
                  <span className="text-rose-600 font-semibold">{info.kurang} kurang</span>,{' '}
                  <span className="text-amber-700 font-semibold">{info.lebih} lebih</span>)
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup rincian stok opname"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari SKU, nama barang, varian, brand, atau keterangan..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-8 text-xs text-slate-700 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/20"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            variant="outlineBrand"
            disabled={loading || exporting || meta.total_items === 0}
            onClick={handleExportExcel}
          >
            <Download size={14} className="mr-1.5" />
            {exporting ? 'Mengunduh...' : 'Export Excel Rincian'}
          </Button>
        </div>

        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
              <Loader2 size={18} className="animate-spin text-[#5B528D]" />
              <span>Memuat rincian stok opname...</span>
            </div>
          ) : error ? (
            <div className="py-16 text-center text-sm text-rose-600">{error}</div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-400">
              {searchQuery
                ? 'Tidak ada barang opname yang cocok dengan pencarian.'
                : 'Belum ada rincian barang untuk sesi opname ini.'}
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">No</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">SKU</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Nama Barang</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Varian</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Brand</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Kloter</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap text-right">Stok Sistem</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap text-right">Stok Fisik</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap text-right">Selisih</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row, idx) => (
                  <tr key={row.id ?? idx} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-slate-400 tabular-nums">
                      {startRow + idx}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                      {row.sku || '-'}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                      {row.nama_barang || '-'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                      {row.varian || '-'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                      {row.brand || '-'}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="inline-block rounded bg-[#8A7CD9]/15 px-2 py-0.5 font-semibold text-[#5B528D]">
                        {row.nama_kloter || '-'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-slate-700 tabular-nums whitespace-nowrap">
                      {Number(row.stok_sistem ?? 0).toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {Number(row.stok_fisik ?? 0).toLocaleString('id-ID')}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-bold tabular-nums whitespace-nowrap ${
                        row.selisih < 0
                          ? 'text-rose-600'
                          : row.selisih > 0
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {row.selisih > 0 ? `+${row.selisih}` : row.selisih}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {STATUS_BADGE[row.status] ?? row.status}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 max-w-xs truncate">
                      {row.catatan || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3 text-xs text-slate-600">
          <span className="tabular-nums">
            Menampilkan {startRow.toLocaleString('id-ID')}–{endRow.toLocaleString('id-ID')} dari{' '}
            {meta.total_items.toLocaleString('id-ID')} barang
          </span>
          <div className="flex items-center gap-2">
            {meta.total_pages > 1 && (
              <div className="flex items-center gap-1.5 mr-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={meta.page <= 1 || loading}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft size={13} />
                  Prev
                </button>
                <span className="tabular-nums px-1">
                  {meta.page} / {meta.total_pages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(meta.total_pages, p + 1))}
                  disabled={meta.page >= meta.total_pages || loading}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  Next
                  <ChevronRight size={13} />
                </button>
              </div>
            )}
            <Button type="button" size="sm" variant="outline" onClick={onClose}>
              Tutup
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
