import { useEffect, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Search,
  X,
} from 'lucide-react'
import { Badge, Button } from './common'
import { getRiwayatImportDetail } from '../services/api'
import { formatBulanTahun, formatTanggal } from '../utils/dateHelpers'

const PAGE_SIZE = 50

function escapeHtml(value) {
  const str = String(value ?? '')
  const trimmed = str.trim()
  const safe =
    typeof value !== 'number' &&
    trimmed !== '-' &&
    /^[=+\-@\t\r]/.test(str) &&
    !/^[+-]?\d+(\.\d+)?$/.test(trimmed)
      ? `'${str}`
      : str
  return safe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const JENIS_META = {
  barang_masuk: { label: 'Import Barang Masuk', variant: 'success' },
  penjualan: { label: 'Import Penjualan', variant: 'danger' },
  pergerakan: { label: 'Import Pergerakan', variant: 'default' },
  transfer_cabang: { label: 'Import Transfer Cabang', variant: 'info' },
}

export default function RiwayatImportDetailModal({ importId, onClose }) {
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
    if (!importId) return
    let cancelled = false
    setLoading(true)
    setError('')

    getRiwayatImportDetail(importId, {
      page,
      limit: PAGE_SIZE,
      search: searchQuery,
    })
      .then((data) => {
        if (!cancelled) setDetail(data)
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Gagal memuat rincian batch import.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [importId, page, searchQuery])

  if (!importId) return null

  const info = detail?.import_info || null
  const items = detail?.items || []
  const meta = detail?.meta || { page: 1, limit: PAGE_SIZE, total_items: 0, total_pages: 1 }
  const isPenjualan = info?.jenis === 'penjualan'
  const isTransfer = info?.jenis === 'transfer_cabang'
  const isPengurangan = isPenjualan || isTransfer
  const badgeMeta = JENIS_META[info?.jenis] || { label: 'Import Excel', variant: 'default' }
  const startRow = meta.total_items === 0 ? 0 : (meta.page - 1) * meta.limit + 1
  const endRow = Math.min(meta.page * meta.limit, meta.total_items)

  async function handleExportRincian() {
    if (!importId || exporting) return
    setExporting(true)
    try {
      const full = await getRiwayatImportDetail(importId, {
        page: 1,
        limit: 5000,
        search: searchQuery,
      })
      const rows = full?.items || []
      const headerInfo = full?.import_info || info
      if (rows.length === 0) {
        alert('Tidak ada item rincian untuk diunduh.')
        return
      }

      const headers = isPenjualan
        ? ['No', 'No. Order', 'SKU', 'Nama Barang', 'Varian', 'Brand', 'Kloter', 'Qty', 'Tgl Penjualan']
        : isTransfer
          ? ['No', 'SKU', 'Nama Barang', 'Varian', 'Brand', 'Kloter', 'Qty', 'Dari Gudang', 'Dari Display', 'Catatan']
          : ['No', 'SKU', 'Nama Barang', 'Varian', 'Brand', 'Kloter', 'Qty', 'Tanggal', 'Kedaluwarsa', 'Catatan']

      const dataRows = rows.map((row, idx) =>
        isPenjualan
          ? [
              idx + 1,
              row.order_no || '-',
              row.sku || '-',
              row.nama_barang || '-',
              row.varian || '-',
              row.brand || '-',
              row.nama_kloter || '-',
              row.jumlah ?? 0,
              formatTanggal(row.tanggal_penjualan),
            ]
          : isTransfer
            ? [
                idx + 1,
                row.sku || '-',
                row.nama_barang || '-',
                row.varian || '-',
                row.brand || '-',
                row.nama_kloter || '-',
                row.jumlah ?? 0,
                row.dari_gudang ?? 0,
                row.dari_display ?? 0,
                row.catatan || '-',
              ]
            : [
                idx + 1,
                row.sku || '-',
                row.nama_barang || '-',
                row.varian || '-',
                row.brand || '-',
                row.nama_kloter || '-',
                row.jumlah ?? 0,
                formatTanggal(row.tanggal_masuk || row.tanggal_pindah),
                row.tanggal_kedaluwarsa ? formatBulanTahun(row.tanggal_kedaluwarsa) : 'Belum diisi',
                row.catatan || '-',
              ]
      )

      const tableHtml = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
          <style>
            th { background-color: #8A7CD9; color: #ffffff; padding: 8px; font-weight: bold; border: 1px solid #cccccc; text-align: left; }
            td { padding: 6px; border: 1px solid #cccccc; }
          </style>
        </head>
        <body>
          <h2>RINCIAN ${escapeHtml(badgeMeta.label.toUpperCase())}</h2>
          <p>File: <b>${escapeHtml(headerInfo?.nama_file || '-')}</b> | Tanggal: <b>${escapeHtml(formatTanggal(headerInfo?.tanggal))} ${escapeHtml(headerInfo?.waktu || '')}</b> | Oleh: <b>${escapeHtml(headerInfo?.oleh || '-')}</b></p>
          <table border="1">
            <thead>
              <tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${dataRows
                .map(
                  (r) =>
                    `<tr>${r.map((val) => `<td>${escapeHtml(val)}</td>`).join('')}</tr>`
                )
                .join('')}
            </tbody>
          </table>
        </body>
        </html>
      `

      const slug = String(headerInfo?.nama_file || `batch_${importId}`)
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .slice(0, 50)
      const blob = new Blob([tableHtml], { type: 'application/vnd.ms-excel;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `Rincian_${slug}.xls`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      alert(err.message || 'Gagal mengekspor rincian batch.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div className="fixed inset-0 bg-slate-900/50" aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="riwayat-import-detail-title"
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EDEAFF] text-[#5B528D]">
              <FileSpreadsheet size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="riwayat-import-detail-title"
                  className="text-base font-semibold text-slate-800 truncate"
                >
                  {info?.nama_file || `Rincian Batch #${importId}`}
                </h3>
                <Badge variant={badgeMeta.variant}>{badgeMeta.label}</Badge>
              </div>
              {info && (
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {formatTanggal(info.tanggal)} {info.waktu} • Oleh <strong>{info.oleh}</strong> •{' '}
                  {info.jumlah_baris.toLocaleString('id-ID')} baris •{' '}
                  {info.jumlah_kloter.toLocaleString('id-ID')} kloter • Total{' '}
                  <strong>
                    {isPengurangan ? '-' : '+'}
                    {info.total_qty.toLocaleString('id-ID')} pcs
                  </strong>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup rincian batch"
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
              placeholder={
                isPenjualan
                  ? 'Cari No. Order, SKU, nama, atau brand...'
                  : 'Cari SKU, nama barang, varian, atau brand...'
              }
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-8 text-xs text-slate-700 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/20"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Hapus pencarian rincian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleExportRincian}
            disabled={exporting || meta.total_items === 0}
            className="border-[#8A7CD9] text-[#5B528D] hover:bg-[#8A7CD9]/10"
          >
            <Download size={14} className="mr-1.5" />
            {exporting ? 'Mengunduh...' : 'Export Excel Rincian'}
          </Button>
        </div>

        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-500">
              <Loader2 size={28} className="animate-spin text-[#8A7CD9]" />
              <p className="mt-2 text-xs">Memuat rincian item...</p>
            </div>
          ) : error ? (
            <div className="p-6 text-center text-sm text-rose-600">{error}</div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-400">
              {searchQuery
                ? 'Tidak ada item yang cocok dengan pencarian.'
                : 'Belum ada rincian item tersimpan untuk batch ini.'}
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">No</th>
                  {isPenjualan && (
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">No. Order</th>
                  )}
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">SKU</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Nama Barang</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Varian</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Brand</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Kloter</th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap text-right">Qty</th>
                  {isPenjualan ? (
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Tgl Penjualan</th>
                  ) : (
                    <>
                      <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Kedaluwarsa</th>
                      <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Catatan</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row, idx) => (
                  <tr key={row.id ?? idx} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-slate-400 tabular-nums">
                      {startRow + idx}
                    </td>
                    {isPenjualan && (
                      <td className="px-4 py-2.5 font-medium text-slate-700 whitespace-nowrap">
                        {row.order_no || '-'}
                      </td>
                    )}
                    <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                      {row.sku}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                      {row.nama_barang}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                      {row.varian || '-'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                      {row.brand || '-'}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="inline-block rounded bg-[#8A7CD9]/15 px-2 py-0.5 font-semibold text-[#5B528D]">
                        {row.nama_kloter}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${
                        isPengurangan ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {isPengurangan ? '-' : '+'}
                      {Number(row.jumlah || 0).toLocaleString('id-ID')}
                    </td>
                    {isPenjualan ? (
                      <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                        {formatTanggal(row.tanggal_penjualan)}
                      </td>
                    ) : (
                      <>
                        <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                          {row.tanggal_kedaluwarsa
                            ? formatBulanTahun(row.tanggal_kedaluwarsa)
                            : 'Belum diisi'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 max-w-xs truncate">
                          {row.catatan || '-'}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3 text-xs text-slate-600">
          <span className="tabular-nums">
            Menampilkan {startRow.toLocaleString('id-ID')}–{endRow.toLocaleString('id-ID')} dari{' '}
            {meta.total_items.toLocaleString('id-ID')} item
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
                  <ChevronLeft size={14} />
                  <span>Sebelumnya</span>
                </button>
                <span className="px-1.5 font-medium tabular-nums">
                  {meta.page.toLocaleString('id-ID')} / {meta.total_pages.toLocaleString('id-ID')}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(meta.total_pages, p + 1))}
                  disabled={meta.page >= meta.total_pages || loading}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  <span>Berikutnya</span>
                  <ChevronRight size={14} />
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
