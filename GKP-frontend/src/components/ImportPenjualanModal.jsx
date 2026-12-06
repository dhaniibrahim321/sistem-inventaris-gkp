import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  X,
  XCircle,
} from 'lucide-react'

import { Button } from './common'
import {
  bacaWorkbookPenjualan,
  bangunPreviewPenjualan,
  ekstrakBarisMentahPenjualan,
  ekstrakDataSheetPenjualan,
  unduhTemplateImportPenjualan,
} from '../utils/penjualanImport'
import {
  cekImportPenjualan,
  importPenjualanExcel,
} from '../services/penjualanService'
import { formatTanggal, todayISOString } from '../utils/dateHelpers'

const PAGE_SIZE = 50
const MAX_IMPORT_ROWS = 25000

function formatUkuranFile(bytes) {
  if (!bytes) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatWaktuImport(value) {
  if (!value) return '-'
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value))
  } catch {
    return String(value)
  }
}

function StatusSkuBadge({ status }) {
  if (status === 'stok_kurang') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
        <AlertTriangle size={12} />
        Stok Kurang
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
      <CheckCircle2 size={12} />
      Siap Potong
    </span>
  )
}

function KategoriSkipBadge({ kategori }) {
  if (kategori === 'duplikat') {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
        Sudah Di-import
      </span>
    )
  }
  if (kategori === 'non_jual') {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
        Non-Jual
      </span>
    )
  }
  if (kategori === 'perlu_cek') {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700">
        Cek Manual
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
      Belum Terdaftar
    </span>
  )
}

export default function ImportPenjualanModal({
  isOpen,
  onClose,
  onSuccess,
}) {
  const fileInputRef = useRef(null)
  const today = todayISOString()

  const [dragging, setDragging] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [parseError, setParseError] = useState('')

  const [fileMeta, setFileMeta] = useState(null)
  const [workbookData, setWorkbookData] = useState(null)
  const [sheetData, setSheetData] = useState(null)
  const [rawExtracted, setRawExtracted] = useState(null)

  const [checkingServer, setCheckingServer] = useState(false)
  const [checkError, setCheckError] = useState('')
  const [serverCheck, setServerCheck] = useState(null)

  const [filterTab, setFilterTab] = useState('semua_sku')
  const [previewSearch, setPreviewSearch] = useState('')
  const [page, setPage] = useState(1)

  const [confirmed, setConfirmed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [importResult, setImportResult] = useState(null)

  useEffect(() => {
    if (!isOpen) return
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, submitting, onClose])

  function resetAll() {
    setDragging(false)
    setParsing(false)
    setParseError('')
    setFileMeta(null)
    setWorkbookData(null)
    setSheetData(null)
    setRawExtracted(null)
    setCheckingServer(false)
    setCheckError('')
    setServerCheck(null)
    setFilterTab('semua_sku')
    setPreviewSearch('')
    setPage(1)
    setConfirmed(false)
    setSubmitting(false)
    setSubmitError('')
    setImportResult(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleClose() {
    if (submitting) return
    resetAll()
    onClose()
  }

  async function jalankanCekServer(activeSheet, hashFile) {
    const mapping = activeSheet?.mapping || {}
    const wajibLengkap = mapping.orderNo >= 0 && mapping.sku >= 0 && mapping.qty >= 0
    if (!wajibLengkap || activeSheet?.peringatanFileGudang) {
      setRawExtracted(null)
      setServerCheck(null)
      setCheckError('')
      return
    }

    const extracted = ekstrakBarisMentahPenjualan(activeSheet, today)
    setRawExtracted(extracted)

    if (extracted.rawRows.length === 0) {
      setServerCheck({
        previous_imports: [],
        existing_order_skus: [],
        stock_by_sku: {},
      })
      setCheckError('')
      return
    }

    if (extracted.rawRows.length > MAX_IMPORT_ROWS) {
      setServerCheck(null)
      setCheckError('')
      return
    }

    setCheckingServer(true)
    setCheckError('')
    try {
      const res = await cekImportPenjualan({
        hash_file: hashFile,
        order_nos: extracted.uniqueOrderNos,
        skus: extracted.uniqueSkus,
      })
      setServerCheck(
        res?.data || {
          previous_imports: [],
          existing_order_skus: [],
          stock_by_sku: {},
        }
      )
    } catch (err) {
      setCheckError(
        err.response?.data?.message ||
          err.message ||
          'Gagal memeriksa data stok dan riwayat penjualan dari server.'
      )
      setServerCheck(null)
    } finally {
      setCheckingServer(false)
    }
  }

  async function prosesFile(file) {
    if (!file) return
    const ext = file.name.split('.').pop()?.toLowerCase() || ''
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setParseError('Format file harus .xlsx, .xls, atau .csv.')
      return
    }

    setParsing(true)
    setParseError('')
    setSubmitError('')
    setCheckError('')
    setServerCheck(null)
    setImportResult(null)
    setConfirmed(false)
    setFilterTab('semua_sku')
    setPreviewSearch('')
    setPage(1)

    try {
      const parsed = await bacaWorkbookPenjualan(file)
      setFileMeta({
        name: file.name,
        size: file.size,
        hashFile: parsed.hashFile,
      })
      setWorkbookData(parsed)
      setSheetData(parsed.activeSheet)
      await jalankanCekServer(parsed.activeSheet, parsed.hashFile)
    } catch (err) {
      setParseError(err.message || 'Gagal membaca file Excel.')
    } finally {
      setParsing(false)
    }
  }

  async function handleGantiSheet(sheetName) {
    if (!workbookData || !fileMeta) return
    const next = ekstrakDataSheetPenjualan(workbookData.workbook, sheetName)
    setSheetData(next)
    setFilterTab('semua_sku')
    setPreviewSearch('')
    setPage(1)
    setConfirmed(false)
    setSubmitError('')
    await jalankanCekServer(next, fileMeta.hashFile)
  }

  const mapping = sheetData?.mapping || {}
  const mappingWajibLengkap =
    mapping.orderNo >= 0 && mapping.sku >= 0 && mapping.qty >= 0
  const fileGudangDiblokir = Boolean(sheetData?.peringatanFileGudang)
  const terlaluBanyakBaris =
    (rawExtracted?.rawRows?.length || 0) > MAX_IMPORT_ROWS

  const preview = useMemo(() => {
    if (!rawExtracted || !serverCheck) return null
    return bangunPreviewPenjualan({
      rawRows: rawExtracted.rawRows,
      stockBySku: serverCheck.stock_by_sku || {},
      existingOrderSkus: serverCheck.existing_order_skus || [],
    })
  }, [rawExtracted, serverCheck])

  const filteredList = useMemo(() => {
    if (!preview) return []
    const kw = previewSearch.trim().toLowerCase()
    const terms = kw ? kw.split(/\s+/).filter(Boolean) : []

    if (filterTab === 'dilewati') {
      return preview.skippedRows.filter((row) => {
        if (terms.length === 0) return true
        const haystack = `${row.orderNo} ${row.sku} ${row.nama} ${row.brand} ${row.alasan}`.toLowerCase()
        return terms.every((t) => haystack.includes(t))
      })
    }

    return preview.skuRows.filter((row) => {
      if (filterTab === 'siap' && row.status !== 'siap') return false
      if (filterTab === 'stok_kurang' && row.status !== 'stok_kurang') return false
      if (terms.length === 0) return true
      const haystack = `${row.sku} ${row.nama} ${row.brand} ${row.varian}`.toLowerCase()
      return terms.every((t) => haystack.includes(t))
    })
  }, [preview, filterTab, previewSearch])

  const totalPages = Math.max(1, Math.ceil(filteredList.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredList.slice(start, start + PAGE_SIZE)
  }, [filteredList, safePage])

  const previousImportTerakhir = serverCheck?.previous_imports?.[0] || null
  const eligibleCount = preview?.eligibleItems?.length || 0

  const bisaSimpan =
    Boolean(fileMeta) &&
    mappingWajibLengkap &&
    !fileGudangDiblokir &&
    !terlaluBanyakBaris &&
    !checkingServer &&
    !checkError &&
    eligibleCount > 0 &&
    confirmed &&
    !submitting

  async function handleSubmitImport() {
    if (!bisaSimpan || !preview) return

    setSubmitting(true)
    setSubmitError('')

    try {
      const res = await importPenjualanExcel({
        nama_file: fileMeta.name,
        hash_file: fileMeta.hashFile,
        items: preview.eligibleItems,
      })
      setImportResult(res.data)
      if (typeof onSuccess === 'function') {
        await onSuccess(res.data)
      }
    } catch (err) {
      setSubmitError(
        err.response?.data?.message ||
          err.message ||
          'Gagal memproses import penjualan.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div className="fixed inset-0 bg-slate-900/50 transition-opacity" aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-penjualan-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EDEAFF] text-[#5B528D]">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3 id="import-penjualan-modal-title" className="text-lg font-semibold text-slate-800">
                Import Rekap Penjualan
              </h3>
              <p className="text-xs text-slate-500">
                Upload rekap penjualan Olsera (.xlsx, .xls, atau .csv) untuk memotong stok display secara FIFO.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Tutup modal import penjualan"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {importResult ? (
            <div className="space-y-5 py-4">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <CheckCircle2 size={30} />
                </div>
                <h4 className="mt-3 text-lg font-semibold text-slate-800">
                  Import Penjualan Berhasil
                </h4>
                <p className="mt-1 text-sm text-slate-500">
                  File <span className="font-medium text-slate-700">{importResult.nama_file}</span> telah diproses
                  {importResult.tanggal_awal
                    ? ` (${
                        importResult.tanggal_akhir &&
                        importResult.tanggal_akhir !== importResult.tanggal_awal
                          ? `${formatTanggal(importResult.tanggal_awal)} – ${formatTanggal(importResult.tanggal_akhir)}`
                          : formatTanggal(importResult.tanggal_awal)
                      })`
                    : ''}.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                  <p className="text-xs text-slate-500">Transaksi Diproses</p>
                  <p className="mt-1 text-xl font-bold text-slate-800 tabular-nums">
                    {importResult.jumlah_transaksi.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-center">
                  <p className="text-xs text-indigo-700">SKU Terpotong</p>
                  <p className="mt-1 text-xl font-bold text-indigo-900 tabular-nums">
                    {importResult.jumlah_sku.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-center">
                  <p className="text-xs text-emerald-700">Kloter FIFO</p>
                  <p className="mt-1 text-xl font-bold text-emerald-900 tabular-nums">
                    {importResult.jumlah_kloter.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-center">
                  <p className="text-xs text-rose-700">Stok Display Terpotong</p>
                  <p className="mt-1 text-xl font-bold text-rose-700 tabular-nums">
                    -{importResult.total_qty.toLocaleString('id-ID')}
                  </p>
                </div>
              </div>

              {importResult.dilewati_stok_kurang?.length > 0 && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
                  <span>
                    <strong>{importResult.dilewati_stok_kurang.length} SKU</strong> dilewati karena stok display belum mencukupi. Pindahkan stok dari Gudang ke Display, lalu upload ulang file ini — transaksi yang sudah berhasil tidak akan terpotong dua kali.
                  </span>
                </div>
              )}
            </div>
          ) : !fileMeta ? (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  const dropped = e.dataTransfer.files?.[0]
                  if (dropped) prosesFile(dropped)
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    fileInputRef.current?.click()
                  }
                }}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
                  dragging
                    ? 'border-[#5B528D] bg-[#EDEAFF]/60'
                    : 'border-slate-300 bg-slate-50/70 hover:border-[#8A7CD9] hover:bg-[#EDEAFF]/30'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => prosesFile(e.target.files?.[0])}
                />

                {parsing ? (
                  <>
                    <Loader2 size={36} className="animate-spin text-[#5B528D]" />
                    <p className="mt-3 text-sm font-medium text-slate-700">
                      Membaca file rekap penjualan...
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EDEAFF] text-[#5B528D]">
                      <Upload size={22} />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-800">
                      Pilih file rekap penjualan atau seret ke area ini
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Format .xlsx, .xls, atau .csv (maksimal {MAX_IMPORT_ROWS.toLocaleString('id-ID')} baris)
                    </p>
                  </>
                )}
              </div>

              {parseError && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  <XCircle size={18} className="mt-0.5 shrink-0" />
                  <span>{parseError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileSpreadsheet size={20} className="shrink-0 text-[#5B528D]" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {fileMeta.name}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatUkuranFile(fileMeta.size)} • Header di baris {sheetData?.headerExcelRow ?? 1} •{' '}
                      {(sheetData?.rows.length || 0).toLocaleString('id-ID')} baris data
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {workbookData?.sheetNames?.length > 1 && (
                    <select
                      aria-label="Pilih sheet Excel"
                      value={sheetData?.sheetName || ''}
                      onChange={(e) => handleGantiSheet(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/25"
                    >
                      {workbookData.sheetNames.map((name) => (
                        <option key={name} value={name}>
                          Sheet: {name}
                        </option>
                      ))}
                    </select>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={resetAll}
                    disabled={submitting || checkingServer}
                    className="border-slate-300 text-slate-700 hover:bg-slate-100"
                  >
                    <RefreshCw size={13} className="mr-1.5" />
                    Ganti File
                  </Button>
                </div>
              </div>

              {fileGudangDiblokir && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  <XCircle size={18} className="mt-0.5 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold">File ini terlihat seperti data PO / Barang Masuk</p>
                    <p className="mt-0.5 text-xs text-rose-700">
                      Sistem tidak menemukan kolom nomor transaksi penjualan (<code>order no</code>). Untuk memasukkan stok baru, gunakan fitur <strong>Import Excel</strong> di halaman <strong>Pencatatan Barang</strong>.
                    </p>
                  </div>
                </div>
              )}

              {!fileGudangDiblokir && !mappingWajibLengkap && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  <XCircle size={18} className="mt-0.5 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold">Format kolom penjualan tidak dikenali</p>
                    <p className="mt-0.5 text-xs text-rose-700">
                      Kolom wajib <strong>order no</strong>, <strong>item sku</strong>, atau <strong>qty</strong> tidak ditemukan pada sheet ini. Gunakan file export Olsera atau klik <strong>Download Template</strong> di kiri bawah.
                    </p>
                  </div>
                </div>
              )}

              {terlaluBanyakBaris && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                  <span>
                    Jumlah baris ({rawExtracted.rawRows.length.toLocaleString('id-ID')}) melebihi batas maksimal {MAX_IMPORT_ROWS.toLocaleString('id-ID')} baris per sekali import. Pecah file menjadi beberapa rentang tanggal.
                  </span>
                </div>
              )}

              {checkingServer && (
                <div className="flex items-center justify-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-sm text-slate-600">
                  <Loader2 size={18} className="animate-spin text-[#5B528D]" />
                  <span>Memeriksa stok display dan riwayat transaksi di server...</span>
                </div>
              )}

              {checkError && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  <XCircle size={18} className="mt-0.5 shrink-0" />
                  <span>{checkError}</span>
                </div>
              )}

              {preview && !checkingServer && !terlaluBanyakBaris && mappingWajibLengkap && !fileGudangDiblokir && (
                <>
                  {previousImportTerakhir && (
                    <div className="flex items-start gap-2.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-900">
                      <Info size={16} className="mt-0.5 shrink-0 text-indigo-600" />
                      <span>
                        File ini pernah di-upload oleh <strong>{previousImportTerakhir.nama_user}</strong> pada {formatWaktuImport(previousImportTerakhir.created_at)}. Transaksi yang sudah pernah masuk otomatis dilewati sehingga stok tidak akan terpotong dua kali.
                      </span>
                    </div>
                  )}

                  {preview.summary.skuSiap === 0 && preview.summary.skuStokKurang === 0 && (
                    <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
                      <div>
                        <p className="font-semibold">Tidak ada transaksi baru yang dapat diproses</p>
                        <p className="mt-0.5 text-xs text-amber-800">
                          Seluruh transaksi pada file ini sudah pernah di-import sebelumnya, merupakan item non-jual, atau SKU-nya belum terdaftar di Kelola Data Barang.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5">
                      <p className="text-[11px] text-emerald-700">Siap Dipotong (FIFO)</p>
                      <p className="mt-0.5 text-lg font-bold text-emerald-900 tabular-nums">
                        {preview.summary.skuSiap.toLocaleString('id-ID')} SKU
                      </p>
                      <p className="text-[11px] font-medium text-emerald-700 tabular-nums">
                        -{preview.summary.totalQtySiap.toLocaleString('id-ID')} pcs ({preview.summary.transaksiSiap.toLocaleString('id-ID')} nota)
                      </p>
                    </div>

                    <div
                      className={`rounded-lg border px-3 py-2.5 ${
                        preview.summary.skuStokKurang > 0
                          ? 'border-amber-200 bg-amber-50/70'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <p
                        className={`text-[11px] ${
                          preview.summary.skuStokKurang > 0 ? 'text-amber-800' : 'text-slate-500'
                        }`}
                      >
                        Stok Display Kurang
                      </p>
                      <p
                        className={`mt-0.5 text-lg font-bold tabular-nums ${
                          preview.summary.skuStokKurang > 0 ? 'text-amber-900' : 'text-slate-400'
                        }`}
                      >
                        {preview.summary.skuStokKurang.toLocaleString('id-ID')} SKU
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Dilewati dulu (Opsi A)
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">Sudah Di-import</p>
                      <p className="mt-0.5 text-lg font-bold text-slate-700 tabular-nums">
                        {preview.summary.jumlahDuplikat.toLocaleString('id-ID')}
                      </p>
                      <p className="text-[11px] text-slate-500">Baris duplikat dilewati</p>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">Non-Jual / Lainnya</p>
                      <p className="mt-0.5 text-lg font-bold text-slate-700 tabular-nums">
                        {(
                          preview.summary.jumlahNonJual +
                          preview.summary.jumlahTidakTerdaftar +
                          preview.summary.jumlahPerluCek
                        ).toLocaleString('id-ID')}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {preview.summary.jumlahNonJual} non-jual • {preview.summary.jumlahTidakTerdaftar} blm daftar
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { id: 'semua_sku', label: `Semua SKU (${preview.summary.totalSkuTerdaftar})` },
                          { id: 'siap', label: `Siap Potong (${preview.summary.skuSiap})` },
                          { id: 'stok_kurang', label: `Stok Kurang (${preview.summary.skuStokKurang})` },
                          { id: 'dilewati', label: `Dilewati (${preview.summary.totalDilewati})` },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                              setFilterTab(tab.id)
                              setPage(1)
                            }}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                              filterTab === tab.id
                                ? 'bg-[#5B528D] text-white'
                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <div className="relative w-full sm:w-56">
                        <Search
                          size={14}
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          type="text"
                          value={previewSearch}
                          onChange={(e) => {
                            setPreviewSearch(e.target.value)
                            setPage(1)
                          }}
                          placeholder="Cari SKU, produk, order..."
                          aria-label="Cari di tabel preview penjualan"
                          className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/25"
                        />
                      </div>
                    </div>

                    <div className="max-h-72 overflow-auto">
                      {filterTab === 'dilewati' ? (
                        <table className="w-full text-left text-xs">
                          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-slate-600">
                            <tr>
                              <th className="px-3 py-2 font-semibold">Baris</th>
                              <th className="px-3 py-2 font-semibold">Kategori</th>
                              <th className="px-3 py-2 font-semibold">Order No</th>
                              <th className="px-3 py-2 font-semibold">SKU</th>
                              <th className="px-3 py-2 font-semibold">Item</th>
                              <th className="px-3 py-2 font-semibold text-right">Qty</th>
                              <th className="px-3 py-2 font-semibold">Alasan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {paginatedRows.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                                  Tidak ada baris dilewati yang cocok dengan pencarian ini.
                                </td>
                              </tr>
                            ) : (
                              paginatedRows.map((row, idx) => (
                                <tr key={`${row.rowNumber}-${row.orderNo}-${idx}`}>
                                  <td className="px-3 py-2 text-slate-400 tabular-nums">
                                    {row.rowNumber}
                                  </td>
                                  <td className="px-3 py-2 whitespace-nowrap">
                                    <KategoriSkipBadge kategori={row.kategori} />
                                  </td>
                                  <td className="px-3 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                    {row.orderNo || '-'}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                                    {row.sku || '-'}
                                  </td>
                                  <td className="px-3 py-2 text-slate-700 max-w-[200px] truncate" title={row.nama}>
                                    {row.nama || '-'}
                                  </td>
                                  <td className="px-3 py-2 text-right font-medium text-slate-700 tabular-nums whitespace-nowrap">
                                    {row.qty ?? row.qtyRaw ?? '-'}
                                  </td>
                                  <td className="px-3 py-2 text-[11px] text-slate-600">
                                    {row.alasan}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      ) : (
                        <table className="w-full text-left text-xs">
                          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-slate-600">
                            <tr>
                              <th className="px-3 py-2 font-semibold">Status</th>
                              <th className="px-3 py-2 font-semibold">SKU</th>
                              <th className="px-3 py-2 font-semibold">Nama Produk</th>
                              <th className="px-3 py-2 font-semibold text-right">Nota</th>
                              <th className="px-3 py-2 font-semibold text-right">Terjual</th>
                              <th className="px-3 py-2 font-semibold text-right">Display</th>
                              <th className="px-3 py-2 font-semibold text-right">Sisa Display</th>
                              <th className="px-3 py-2 font-semibold">Keterangan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {paginatedRows.length === 0 ? (
                              <tr>
                                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                                  Tidak ada SKU yang cocok dengan filter ini.
                                </td>
                              </tr>
                            ) : (
                              paginatedRows.map((row) => (
                                <tr
                                  key={row.id}
                                  className={row.status === 'stok_kurang' ? 'bg-amber-50/60' : ''}
                                >
                                  <td className="px-3 py-2 whitespace-nowrap">
                                    <StatusSkuBadge status={row.status} />
                                  </td>
                                  <td className="px-3 py-2 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                                    {row.sku}
                                  </td>
                                  <td className="px-3 py-2 max-w-[220px]">
                                    <p className="truncate font-medium text-slate-800" title={row.nama}>
                                      {row.nama}
                                    </p>
                                    {(row.varian || row.brand) && (
                                      <p className="truncate text-[11px] text-slate-500">
                                        {[row.brand, row.varian].filter(Boolean).join(' • ')}
                                      </p>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-right text-slate-600 tabular-nums whitespace-nowrap">
                                    {row.jumlahTransaksi.toLocaleString('id-ID')}
                                  </td>
                                  <td className="px-3 py-2 text-right font-semibold text-rose-700 tabular-nums whitespace-nowrap">
                                    -{row.totalQty.toLocaleString('id-ID')}
                                  </td>
                                  <td className="px-3 py-2 text-right text-slate-700 tabular-nums whitespace-nowrap">
                                    {row.stokDisplay.toLocaleString('id-ID')}
                                  </td>
                                  <td className="px-3 py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                                    <span className={row.sisaDisplay < 0 ? 'text-amber-800' : 'text-emerald-700'}>
                                      {row.sisaDisplay.toLocaleString('id-ID')}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2 text-[11px] max-w-[240px]">
                                    <span className={row.status === 'stok_kurang' ? 'text-amber-800' : 'text-slate-500'}>
                                      {row.keterangan}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      )}
                    </div>

                    {filteredList.length > PAGE_SIZE && (
                      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        <span className="tabular-nums">
                          Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
                          {Math.min(safePage * PAGE_SIZE, filteredList.length)} dari{' '}
                          {filteredList.length.toLocaleString('id-ID')} data
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            disabled={safePage <= 1}
                            aria-label="Halaman sebelumnya"
                            className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <ChevronLeft size={14} />
                          </button>
                          <span className="px-1.5 font-medium tabular-nums">
                            {safePage} / {totalPages}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                            disabled={safePage >= totalPages}
                            aria-label="Halaman berikutnya"
                            className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <ChevronRight size={14} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {submitError && (
                    <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                      <XCircle size={18} className="mt-0.5 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {eligibleCount > 0 && (
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={confirmed}
                        onChange={(e) => setConfirmed(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#5B528D] focus:ring-[#8A7CD9]"
                      />
                      <span>
                        Saya sudah memeriksa preview di atas. Stok display akan dipotong{' '}
                        <strong className="text-rose-700 tabular-nums">
                          -{preview.summary.totalQtySiap.toLocaleString('id-ID')} pcs
                        </strong>{' '}
                        untuk{' '}
                        <strong className="text-slate-900 tabular-nums">
                          {preview.summary.skuSiap.toLocaleString('id-ID')} SKU
                        </strong>{' '}
                        ({preview.summary.transaksiSiap.toLocaleString('id-ID')} transaksi) secara FIFO.
                        {preview.summary.skuStokKurang > 0
                          ? ` (${preview.summary.skuStokKurang.toLocaleString('id-ID')} SKU dengan stok display kurang akan dilewati sementara.)`
                          : ''}
                      </span>
                    </label>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          {importResult ? (
            <div className="ml-auto">
              <Button type="button" onClick={handleClose}>
                Selesai
              </Button>
            </div>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={unduhTemplateImportPenjualan}
                disabled={submitting}
                className="border-[#8A7CD9] text-[#5B528D] hover:bg-[#8A7CD9]/10"
              >
                <Download size={15} className="mr-1.5" />
                Download Template
              </Button>

              <div className="flex items-center gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClose}
                  disabled={submitting}
                  className="border-slate-300 text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </Button>
                {fileMeta && (
                  <Button
                    type="button"
                    onClick={handleSubmitImport}
                    disabled={!bisaSimpan}
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={15} className="mr-1.5 animate-spin" />
                        Memproses {eligibleCount.toLocaleString('id-ID')} transaksi...
                      </>
                    ) : (
                      <>
                        <Upload size={15} className="mr-1.5" />
                        Potong {preview?.summary?.skuSiap ? `${preview.summary.skuSiap.toLocaleString('id-ID')} SKU` : 'Stok'}
                      </>
                    )}
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
