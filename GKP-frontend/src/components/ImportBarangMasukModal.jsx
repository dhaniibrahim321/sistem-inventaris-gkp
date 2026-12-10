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
  bacaWorkbookExcel,
  bangunPreviewImport,
  ekstrakDataSheet,
  unduhTemplateImportExcel,
} from '../utils/excelImport'
import {
  cekHashImportBarangMasuk,
  importBarangMasukExcel,
} from '../services/barangMasukService'
import { formatBulanTahun, formatTanggal, todayISOString } from '../utils/dateHelpers'

const PAGE_SIZE = 50
const MAX_IMPORT_ROWS = 25000
const SUMBER_MASUK_OPTIONS = ['PO Supplier', 'Retur dari Customer', 'Retur dari Cabang', 'Lainnya']
const CABANG_OPTIONS = ['GKP Grendeng', 'GKP Kembaran', 'GKP Purbalingga', 'GKP Kroya']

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

function StatusBadge({ row }) {
  if (row.status === 'error') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700">
        <XCircle size={12} />
        Error
      </span>
    )
  }
  if (row.status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
        <AlertTriangle size={12} />
        {row.isNewBarang ? 'Baru • Cek' : 'Peringatan'}
      </span>
    )
  }
  if (row.status === 'baru') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
        <CheckCircle2 size={12} />
        Barang Baru
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
      <CheckCircle2 size={12} />
      SKU Ada
    </span>
  )
}

export default function ImportBarangMasukModal({
  isOpen,
  onClose,
  existingBarang = [],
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
  const [mapping, setMapping] = useState({
    sku: -1,
    nama: -1,
    brand: -1,
    group: -1,
    varian: -1,
    qty: -1,
    kedaluwarsa: -1,
    bonus: -1,
  })
  const [bonusMode, setBonusMode] = useState('catatan')
  const [tanggalMasuk, setTanggalMasuk] = useState(today)
  const [sumberMasuk, setSumberMasuk] = useState('PO Supplier')
  const [cabangRetur, setCabangRetur] = useState(CABANG_OPTIONS[0])
  const [catatanImport, setCatatanImport] = useState('')

  const [checkingHash, setCheckingHash] = useState(false)
  const [duplicateInfo, setDuplicateInfo] = useState(null)

  const [filterTab, setFilterTab] = useState('semua')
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
    setMapping({
      sku: -1,
      nama: -1,
      brand: -1,
      group: -1,
      varian: -1,
      qty: -1,
      kedaluwarsa: -1,
      bonus: -1,
    })
    setBonusMode('catatan')
    setTanggalMasuk(todayISOString())
    setSumberMasuk('PO Supplier')
    setCabangRetur(CABANG_OPTIONS[0])
    setCatatanImport('')
    setCheckingHash(false)
    setDuplicateInfo(null)
    setFilterTab('semua')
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
    setDuplicateInfo(null)
    setImportResult(null)
    setConfirmed(false)
    setFilterTab('semua')
    setPreviewSearch('')
    setPage(1)

    try {
      const parsed = await bacaWorkbookExcel(file)
      setFileMeta({
        name: file.name,
        size: file.size,
        hashFile: parsed.hashFile,
      })
      setWorkbookData(parsed)
      setSheetData(parsed.activeSheet)
      setMapping(parsed.activeSheet.mapping)

      setCheckingHash(true)
      try {
        const checkRes = await cekHashImportBarangMasuk(parsed.hashFile)
        if (checkRes?.data?.already_imported) {
          setDuplicateInfo(checkRes.data.import_info)
        }
      } catch {
      } finally {
        setCheckingHash(false)
      }
    } catch (err) {
      setParseError(err.message || 'Gagal membaca file Excel.')
    } finally {
      setParsing(false)
    }
  }

  function handleGantiSheet(sheetName) {
    if (!workbookData) return
    const next = ekstrakDataSheet(workbookData.workbook, sheetName)
    setSheetData(next)
    setMapping(next.mapping)
    setFilterTab('semua')
    setPreviewSearch('')
    setPage(1)
    setConfirmed(false)
    setSubmitError('')
  }

  const preview = useMemo(() => {
    if (!sheetData) return null
    return bangunPreviewImport({
      rows: sheetData.rows,
      mapping,
      existingBarang,
      tanggalMasuk,
      today,
      bonusMode,
    })
  }, [sheetData, mapping, existingBarang, tanggalMasuk, today, bonusMode])

  const filteredPreviewRows = useMemo(() => {
    if (!preview) return []
    const kw = previewSearch.trim().toLowerCase()
    const terms = kw ? kw.split(/\s+/).filter(Boolean) : []

    return preview.rows.filter((row) => {
      if (filterTab === 'valid' && row.status === 'error') return false
      if (filterTab === 'baru' && (!row.isNewBarang || row.status === 'error')) return false
      if (filterTab === 'peringatan' && row.status !== 'warning') return false
      if (filterTab === 'error' && row.status !== 'error') return false

      if (terms.length > 0) {
        const haystack = `${row.sku} ${row.nama} ${row.brand} ${row.varian}`.toLowerCase()
        if (!terms.every((t) => haystack.includes(t))) return false
      }
      return true
    })
  }, [preview, filterTab, previewSearch])

  const totalPages = Math.max(1, Math.ceil(filteredPreviewRows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredPreviewRows.slice(start, start + PAGE_SIZE)
  }, [filteredPreviewRows, safePage])

  const validRows = useMemo(() => {
    if (!preview) return []
    return preview.rows.filter((r) => r.status !== 'error')
  }, [preview])

  const mappingWajibLengkap = mapping.sku >= 0 && mapping.qty >= 0
  const terlaluBanyakBaris = validRows.length > MAX_IMPORT_ROWS
  const tanggalTidakValid = !tanggalMasuk || tanggalMasuk > today

  const filePenjualanDiblokir = Boolean(sheetData?.peringatanFilePenjualan)
  const bisaSimpan =
    Boolean(fileMeta) &&
    mappingWajibLengkap &&
    !filePenjualanDiblokir &&
    !duplicateInfo &&
    !checkingHash &&
    !tanggalTidakValid &&
    validRows.length > 0 &&
    !terlaluBanyakBaris &&
    confirmed &&
    !submitting

  async function handleSubmitImport() {
    if (!bisaSimpan) return

    setSubmitting(true)
    setSubmitError('')

    try {
      const sumberFinal =
        sumberMasuk === 'Retur dari Cabang'
          ? `Retur dari Cabang (${cabangRetur})`
          : sumberMasuk
      const payload = {
        nama_file: fileMeta.name,
        hash_file: fileMeta.hashFile,
        tanggal_masuk: tanggalMasuk,
        sumber_masuk: sumberFinal,
        catatan_import: catatanImport.trim() || undefined,
        items: validRows.map((row) => ({
          row_number: row.rowNumber,
          sku: row.sku,
          nama_barang: row.nama,
          varian: row.varian || null,
          brand: row.brand || null,
          qty: row.qtyNumber,
          tanggal_kedaluwarsa: row.tanggalKedaluwarsa || null,
          catatan: row.catatan || null,
        })),
      }

      const res = await importBarangMasukExcel(payload)
      setImportResult(res.data)
      if (typeof onSuccess === 'function') {
        await onSuccess(res.data)
      }
    } catch (err) {
      setSubmitError(err.message || 'Gagal menyimpan data import.')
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
        aria-labelledby="import-excel-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EDEAFF] text-[#5B528D]">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3 id="import-excel-modal-title" className="text-lg font-semibold text-slate-800">
                Import Excel Barang Masuk
              </h3>
              <p className="text-xs text-slate-500">
                Upload file Excel atau CSV gudang (PO, All-Stock Olsera, atau Template SIGKP).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Tutup modal import"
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
                  Import Berhasil Disimpan
                </h4>
                <p className="mt-1 text-sm text-slate-500">
                  File <span className="font-medium text-slate-700">{importResult.nama_file}</span> telah diproses untuk tanggal masuk {formatTanggal(importResult.tanggal_masuk)}.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                  <p className="text-xs text-slate-500">Baris Diproses</p>
                  <p className="mt-1 text-xl font-bold text-slate-800 tabular-nums">
                    {importResult.jumlah_baris.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-center">
                  <p className="text-xs text-indigo-700">Barang Baru</p>
                  <p className="mt-1 text-xl font-bold text-indigo-900 tabular-nums">
                    {importResult.jumlah_barang_baru.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-center">
                  <p className="text-xs text-emerald-700">Kloter Dibuat</p>
                  <p className="mt-1 text-xl font-bold text-emerald-900 tabular-nums">
                    {importResult.jumlah_kloter.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                  <p className="text-xs text-slate-500">Stok 0 (Katalog)</p>
                  <p className="mt-1 text-xl font-bold text-slate-700 tabular-nums">
                    {importResult.jumlah_stok_nol.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="col-span-2 rounded-lg border border-[#8A7CD9]/40 bg-[#EDEAFF]/60 p-3 text-center sm:col-span-1">
                  <p className="text-xs text-[#5B528D]">Total Masuk</p>
                  <p className="mt-1 text-xl font-bold text-[#4a4275] tabular-nums">
                    +{importResult.total_qty.toLocaleString('id-ID')}
                  </p>
                </div>
              </div>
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
                      Membaca file Excel...
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EDEAFF] text-[#5B528D]">
                      <Upload size={22} />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-800">
                      Pilih file Excel atau seret ke area ini
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Format .xlsx, .xls, atau .csv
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
                    <p className="text-xs text-slate-500">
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
                    disabled={submitting}
                    className="border-slate-300 text-slate-700 hover:bg-slate-100"
                  >
                    <RefreshCw size={13} className="mr-1.5" />
                    Ganti File
                  </Button>
                </div>
              </div>

              {duplicateInfo && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  <XCircle size={18} className="mt-0.5 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold">File ini sudah pernah di-import sebelumnya</p>
                    <p className="mt-0.5 text-xs text-rose-700">
                      Di-import sebagai <strong>{duplicateInfo.jenis === 'penjualan' ? 'Penjualan' : 'Barang Masuk'}</strong> ({duplicateInfo.nama_file}) oleh{' '}
                      <strong>{duplicateInfo.nama_user}</strong> pada {formatWaktuImport(duplicateInfo.created_at)}. Upload diblokir agar stok tidak masuk dua kali.
                    </p>
                  </div>
                </div>
              )}

              {filePenjualanDiblokir && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  <XCircle size={18} className="mt-0.5 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold">File ini adalah rekap penjualan POS</p>
                    <p className="mt-0.5 text-xs text-rose-700">
                      Sistem mendeteksi kolom transaksi penjualan. Untuk memotong stok display dari rekap penjualan Olsera, gunakan tombol <strong>Import Penjualan</strong> di halaman <strong>Stok Barang</strong> atau <strong>Stok Display</strong>.
                    </p>
                  </div>
                </div>
              )}

              {!filePenjualanDiblokir && !mappingWajibLengkap && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  <XCircle size={18} className="mt-0.5 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold">Format kolom tidak dikenali</p>
                    <p className="mt-0.5 text-xs text-rose-700">
                      Kolom wajib <strong>SKU</strong> atau <strong>Stok / Qty</strong> tidak ditemukan pada sheet ini. Pastikan file sesuai format PO / Olsera All-Stock atau gunakan tombol <strong>Download Template</strong> di kiri bawah.
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label
                      htmlFor="import-tanggal-masuk"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Tanggal Masuk
                    </label>
                    <input
                      id="import-tanggal-masuk"
                      type="date"
                      max={today}
                      value={tanggalMasuk}
                      onChange={(e) => setTanggalMasuk(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/25"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="import-sumber-masuk"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Sumber Barang Masuk
                    </label>
                    <select
                      id="import-sumber-masuk"
                      value={sumberMasuk}
                      onChange={(e) => setSumberMasuk(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/25"
                    >
                      {SUMBER_MASUK_OPTIONS.map((opsi) => (
                        <option key={opsi} value={opsi}>
                          {opsi}
                        </option>
                      ))}
                    </select>
                  </div>

                  {sumberMasuk === 'Retur dari Cabang' ? (
                    <div>
                      <label
                        htmlFor="import-cabang-retur"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Asal Cabang
                      </label>
                      <select
                        id="import-cabang-retur"
                        value={cabangRetur}
                        onChange={(e) => setCabangRetur(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/25"
                      >
                        {CABANG_OPTIONS.map((cab) => (
                          <option key={cab} value={cab}>
                            {cab}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor="import-catatan-faktur"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        No. Faktur / Catatan (Opsional)
                      </label>
                      <input
                        id="import-catatan-faktur"
                        type="text"
                        value={catatanImport}
                        onChange={(e) => setCatatanImport(e.target.value)}
                        placeholder="Contoh: PO-2026-1205 / Distributor Wardah"
                        maxLength={300}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/25"
                      />
                    </div>
                  )}
                </div>

                {sumberMasuk === 'Retur dari Cabang' && (
                  <div>
                    <label
                      htmlFor="import-catatan-retur-cabang"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      No. Faktur / Catatan (Opsional)
                    </label>
                    <input
                      id="import-catatan-retur-cabang"
                      type="text"
                      value={catatanImport}
                      onChange={(e) => setCatatanImport(e.target.value)}
                      placeholder="Contoh: Retur stok berlebih atau surat jalan retur cabang"
                      maxLength={300}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/25"
                    />
                  </div>
                )}

                {tanggalTidakValid && (
                  <p className="text-xs text-rose-600">
                    Tanggal masuk wajib diisi dan tidak boleh melebihi hari ini.
                  </p>
                )}

                {mapping.bonus >= 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                    <span className="font-medium text-slate-700">Perlakuan kolom Bonus:</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBonusMode('catatan')}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          bonusMode === 'catatan'
                            ? 'bg-[#5B528D] text-white'
                            : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Catat di keterangan saja (Giveaway / Non-jual)
                      </button>
                      <button
                        type="button"
                        onClick={() => setBonusMode('stok')}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          bonusMode === 'stok'
                            ? 'bg-[#5B528D] text-white'
                            : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Tambahkan ke stok masuk (Bonus jual)
                      </button>
                    </div>
                  </div>
                )}

                {mappingWajibLengkap && !filePenjualanDiblokir && mapping.kedaluwarsa < 0 && (
                  <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    <Info size={14} className="mt-0.5 shrink-0 text-[#5B528D]" />
                    <span>
                      Kolom kedaluwarsa tidak tersedia pada file ini. Kloter dengan stok &gt; 0 tetap dibuat dengan status <strong>ED belum diisi</strong> dan dapat dilengkapi melalui halaman Stok Barang.
                      {preview?.summary?.barisDilewatiFooter > 0
                        ? ` (${preview.summary.barisDilewatiFooter} baris kosong/footer PO dilewati otomatis.)`
                        : ''}
                    </span>
                  </div>
                )}
              </div>

              {preview && mappingWajibLengkap && !filePenjualanDiblokir && (
                <>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">Baris Valid</p>
                      <p className="mt-0.5 text-lg font-bold text-slate-800 tabular-nums">
                        {preview.summary.barisValid.toLocaleString('id-ID')}
                      </p>
                    </div>
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-2.5">
                      <p className="text-[11px] text-indigo-700">Barang Baru</p>
                      <p className="mt-0.5 text-lg font-bold text-indigo-900 tabular-nums">
                        {preview.summary.barangBaru.toLocaleString('id-ID')}
                      </p>
                    </div>
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 px-3 py-2.5">
                      <p className="text-[11px] text-emerald-700">Kloter Dibuat</p>
                      <p className="mt-0.5 text-lg font-bold text-emerald-900 tabular-nums">
                        {preview.summary.kloterBaru.toLocaleString('id-ID')}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">Stok 0 (Katalog)</p>
                      <p className="mt-0.5 text-lg font-bold text-slate-700 tabular-nums">
                        {preview.summary.barisStokNol.toLocaleString('id-ID')}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#8A7CD9]/40 bg-[#EDEAFF]/40 px-3 py-2.5">
                      <p className="text-[11px] text-[#5B528D]">Total Qty Masuk</p>
                      <p className="mt-0.5 text-lg font-bold text-[#4a4275] tabular-nums">
                        +{preview.summary.totalQty.toLocaleString('id-ID')}
                      </p>
                    </div>
                    <div
                      className={`rounded-lg border px-3 py-2.5 ${
                        preview.summary.barisError > 0
                          ? 'border-rose-200 bg-rose-50/70'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <p
                        className={`text-[11px] ${
                          preview.summary.barisError > 0 ? 'text-rose-700' : 'text-slate-500'
                        }`}
                      >
                        Baris Error
                      </p>
                      <p
                        className={`mt-0.5 text-lg font-bold tabular-nums ${
                          preview.summary.barisError > 0 ? 'text-rose-700' : 'text-slate-400'
                        }`}
                      >
                        {preview.summary.barisError.toLocaleString('id-ID')}
                      </p>
                    </div>
                  </div>

                  {terlaluBanyakBaris && (
                    <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                      <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                      <span>
                        Jumlah baris valid ({validRows.length.toLocaleString('id-ID')}) melebihi batas maksimal {MAX_IMPORT_ROWS.toLocaleString('id-ID')} baris per sekali import. Pecah file menjadi beberapa bagian.
                      </span>
                    </div>
                  )}

                  <div className="rounded-lg border border-slate-200 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { id: 'semua', label: `Semua (${preview.summary.totalBaris})` },
                          { id: 'valid', label: `Valid (${preview.summary.barisValid})` },
                          { id: 'baru', label: `Barang Baru (${preview.summary.barangBaru})` },
                          { id: 'peringatan', label: `Peringatan (${preview.summary.barisPeringatan})` },
                          { id: 'error', label: `Error (${preview.summary.barisError})` },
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
                          placeholder="Cari di preview..."
                          aria-label="Cari di tabel preview"
                          className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/25"
                        />
                      </div>
                    </div>

                    <div className="max-h-72 overflow-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-slate-600">
                          <tr>
                            <th className="px-3 py-2 font-semibold">Baris</th>
                            <th className="px-3 py-2 font-semibold">Status</th>
                            <th className="px-3 py-2 font-semibold">SKU</th>
                            <th className="px-3 py-2 font-semibold">Nama Produk</th>
                            <th className="px-3 py-2 font-semibold">Varian</th>
                            <th className="px-3 py-2 font-semibold">Brand</th>
                            <th className="px-3 py-2 font-semibold text-right">Qty</th>
                            <th className="px-3 py-2 font-semibold">Kedaluwarsa</th>
                            <th className="px-3 py-2 font-semibold">Keterangan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {paginatedRows.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                                Tidak ada baris yang cocok dengan filter ini.
                              </td>
                            </tr>
                          ) : (
                            paginatedRows.map((row) => (
                              <tr
                                key={`${row.rowNumber}-${row.sku}`}
                                className={
                                  row.status === 'error'
                                    ? 'bg-rose-50/70'
                                    : row.status === 'warning'
                                    ? 'bg-amber-50/50'
                                    : ''
                                }
                              >
                                <td className="px-3 py-2 text-slate-400 tabular-nums">
                                  {row.rowNumber}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  <StatusBadge row={row} />
                                </td>
                                <td className="px-3 py-2 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                                  {row.sku || <span className="text-rose-500">-</span>}
                                </td>
                                <td className="px-3 py-2 text-slate-800 max-w-[220px] truncate" title={row.nama}>
                                  {row.nama || <span className="text-rose-500">-</span>}
                                </td>
                                <td className="px-3 py-2 text-slate-600 max-w-[130px] truncate" title={row.varian}>
                                  {row.varian || <span className="text-slate-300">-</span>}
                                </td>
                                <td className="px-3 py-2 text-slate-600 max-w-[120px] truncate" title={row.brand}>
                                  {row.brand || <span className="text-slate-300">-</span>}
                                </td>
                                <td className="px-3 py-2 text-right font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                                  {row.qtyNumber !== null ? row.qtyNumber.toLocaleString('id-ID') : row.qty || '-'}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {row.tanggalKedaluwarsa ? (
                                    <span className="text-slate-700">
                                      {formatBulanTahun(row.tanggalKedaluwarsa)}
                                    </span>
                                  ) : row.edRaw ? (
                                    <span className="text-rose-600">{row.edRaw}</span>
                                  ) : row.stokNol ? (
                                    <span className="text-slate-300">-</span>
                                  ) : (
                                    <span className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                      ED belum diisi
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-[11px] max-w-[220px]">
                                  {row.errors.length > 0 ? (
                                    <span className="text-rose-700">{row.errors.join('; ')}</span>
                                  ) : row.warnings.length > 0 ? (
                                    <span className="text-amber-800">{row.warnings.join('; ')}</span>
                                  ) : (
                                    <span className="text-slate-400">Siap disimpan</span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {filteredPreviewRows.length > PAGE_SIZE && (
                      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        <span className="tabular-nums">
                          Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
                          {Math.min(safePage * PAGE_SIZE, filteredPreviewRows.length)} dari{' '}
                          {filteredPreviewRows.length.toLocaleString('id-ID')} baris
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

                  {!duplicateInfo && validRows.length > 0 && !terlaluBanyakBaris && (
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={confirmed}
                        onChange={(e) => setConfirmed(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#5B528D] focus:ring-[#8A7CD9]"
                      />
                      <span>
                        Saya sudah memeriksa hasil preview di atas. Stok gudang akan bertambah{' '}
                        <strong className="text-slate-900 tabular-nums">
                          +{preview.summary.totalQty.toLocaleString('id-ID')} pcs
                        </strong>{' '}
                        dari{' '}
                        <strong className="text-slate-900 tabular-nums">
                          {preview.summary.kloterBaru.toLocaleString('id-ID')} kloter
                        </strong>
                        {preview.summary.barangBaru > 0
                          ? ` dan ${preview.summary.barangBaru.toLocaleString('id-ID')} barang baru akan didaftarkan.`
                          : '.'}
                        {preview.summary.barisError > 0
                          ? ` (${preview.summary.barisError.toLocaleString('id-ID')} baris error akan dilewati.)`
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
                onClick={unduhTemplateImportExcel}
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
                        Menyimpan {validRows.length.toLocaleString('id-ID')} baris...
                      </>
                    ) : (
                      <>
                        <Upload size={15} className="mr-1.5" />
                        Simpan {validRows.length.toLocaleString('id-ID')} Baris Valid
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
