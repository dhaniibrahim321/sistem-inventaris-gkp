import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Upload,
  X,
  XCircle,
} from 'lucide-react'
import { Button } from './common'
import {
  extractSkuQtyItems,
  parseSkuQtyExcel,
  unduhDaftarSkuKurangExcel,
  unduhTemplateTransferExcel,
} from '../utils/skuQtyExcel'
import {
  CABANG_GKP,
  cekImportTransfer,
  importTransferExcel,
} from '../services/transferService'
import { formatTanggal, todayISOString } from '../utils/dateHelpers'

export default function ImportTransferModal({ isOpen, onClose, onSuccess }) {
  const fileInputRef = useRef(null)
  const today = todayISOString()

  const [dragging, setDragging] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [parseError, setParseError] = useState('')
  const [fileMeta, setFileMeta] = useState(null)
  const [parsedWorkbook, setParsedWorkbook] = useState(null)
  const [activeSheet, setActiveSheet] = useState('')
  const [extracted, setExtracted] = useState(null)

  const [cabang, setCabang] = useState('')
  const [tanggalTransfer, setTanggalTransfer] = useState(today)
  const [catatan, setCatatan] = useState('')
  const [checking, setChecking] = useState(false)
  const [preview, setPreview] = useState(null)
  const [checkError, setCheckError] = useState('')
  const [filterTab, setFilterTab] = useState('semua')

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [result, setResult] = useState(null)

  function resetAll() {
    setDragging(false)
    setParsing(false)
    setParseError('')
    setFileMeta(null)
    setParsedWorkbook(null)
    setActiveSheet('')
    setExtracted(null)
    setCabang('')
    setTanggalTransfer(todayISOString())
    setCatatan('')
    setChecking(false)
    setPreview(null)
    setCheckError('')
    setFilterTab('semua')
    setSubmitting(false)
    setSubmitError('')
    setResult(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleClose() {
    if (submitting) return
    resetAll()
    onClose?.()
  }

  useEffect(() => {
    if (
      !isOpen ||
      !fileMeta ||
      !extracted?.validMapping ||
      extracted.isSheetScanPusat ||
      extracted.items.length === 0
    ) {
      return
    }
    let cancelled = false
    setChecking(true)
    setCheckError('')

    cekImportTransfer({
      hash_file: fileMeta.hashFile,
      items: extracted.items,
    })
      .then((res) => {
        if (!cancelled) setPreview(res.data)
      })
      .catch((err) => {
        if (!cancelled) {
          setPreview(null)
          setCheckError(err.response?.data?.message || err.message || 'Gagal memeriksa data transfer.')
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false)
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, fileMeta, extracted])

  async function processFile(file) {
    if (!file) return
    const ext = file.name.toLowerCase().split('.').pop()
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setParseError('Format file tidak didukung. Gunakan .xlsx, .xls, atau .csv.')
      return
    }
    setParsing(true)
    setParseError('')
    setPreview(null)
    setResult(null)
    setSubmitError('')
    try {
      const wb = await parseSkuQtyExcel(file)
      const sheetObj = wb.sheets[wb.activeSheetName]
      const extData = extractSkuQtyItems(sheetObj)
      setFileMeta({ name: file.name, size: file.size, hashFile: wb.hashFile })
      setParsedWorkbook(wb)
      setActiveSheet(wb.activeSheetName)
      setExtracted(extData)
      setFilterTab('semua')
    } catch (err) {
      setParseError(err.message || 'Gagal membaca file Excel.')
    } finally {
      setParsing(false)
    }
  }

  function handleGantiSheet(sheetName) {
    if (!parsedWorkbook) return
    setActiveSheet(sheetName)
    setExtracted(extractSkuQtyItems(parsedWorkbook.sheets[sheetName]))
    setPreview(null)
    setFilterTab('semua')
  }

  async function handleSubmit() {
    if (!fileMeta || !extracted || !preview || !cabang || submitting) return
    setSubmitting(true)
    setSubmitError('')
    try {
      const res = await importTransferExcel({
        nama_file: fileMeta.name,
        hash_file: fileMeta.hashFile,
        cabang,
        tanggal_transfer: tanggalTransfer,
        catatan: catatan.trim() || undefined,
        items: extracted.items,
      })
      setResult(res.data)
      if (typeof onSuccess === 'function') {
        await onSuccess(res.data)
      }
    } catch (err) {
      setSubmitError(err.response?.data?.message || err.message || 'Gagal menyimpan import transfer cabang.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!isOpen) return null

  const previewItems = preview?.items || []
  const filteredPreview = previewItems.filter((it) => {
    if (filterTab === 'semua') return true
    return it.status === filterTab
  })
  const kurangItems = previewItems.filter((it) => it.status === 'stok_kurang')
  const tanggalInvalid = !tanggalTransfer || tanggalTransfer > today
  const bisaSimpan =
    Boolean(preview) &&
    !extracted?.isSheetScanPusat &&
    !preview.already_imported &&
    (preview.summary?.sku_siap || 0) > 0 &&
    Boolean(cabang) &&
    !tanggalInvalid &&
    !checking &&
    !submitting

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div className="fixed inset-0 bg-slate-900/50" aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-transfer-title"
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EDEAFF] text-[#5B528D]">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3 id="import-transfer-title" className="text-lg font-semibold text-slate-800">
                Import Excel Transfer Cabang
              </h3>
              <p className="text-xs text-slate-500">
                Template: SKU, Brand, Varian, Qty (kolom wajib: SKU dan Qty). Stok diambil dari Gudang dulu, lalu Display bila kurang.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Tutup modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {result ? (
            <div className="space-y-4 py-4">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <CheckCircle2 size={30} />
                </div>
                <h4 className="mt-3 text-lg font-semibold text-slate-800">
                  Import Transfer ke {result.cabang} Berhasil
                </h4>
                <p className="mt-1 text-sm text-slate-500">
                  File <strong>{result.nama_file}</strong> diproses untuk tanggal{' '}
                  {formatTanggal(result.tanggal_transfer)}.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                  <p className="text-xs text-slate-500">SKU Ditransfer</p>
                  <p className="mt-1 text-xl font-bold text-slate-800 tabular-nums">
                    {result.jumlah_sku}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                  <p className="text-xs text-slate-500">Kloter (FIFO)</p>
                  <p className="mt-1 text-xl font-bold text-slate-800 tabular-nums">
                    {result.jumlah_kloter}
                  </p>
                </div>
                <div className="rounded-lg border border-[#8A7CD9]/40 bg-[#EDEAFF]/60 p-3 text-center">
                  <p className="text-xs text-[#5B528D]">Total Keluar</p>
                  <p className="mt-1 text-xl font-bold text-[#4a4275] tabular-nums">
                    -{Number(result.total_qty || 0).toLocaleString('id-ID')} pcs
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    Gudang -{result.total_dari_gudang || 0} • Display -{result.total_dari_display || 0}
                  </p>
                </div>
              </div>
              {result.dilewati_stok_kurang?.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <p className="font-semibold">
                    {result.dilewati_stok_kurang.length} SKU dilewati karena total stok tidak mencukupi.
                  </p>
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
                  processFile(e.dataTransfer.files?.[0])
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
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
                  onChange={(e) => processFile(e.target.files?.[0])}
                />
                {parsing ? (
                  <div className="flex flex-col items-center">
                    <Loader2 size={34} className="animate-spin text-[#5B528D]" />
                    <p className="mt-3 text-sm font-medium text-slate-700">Membaca file Excel...</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EDEAFF] text-[#5B528D]">
                      <Upload size={22} />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-800">
                      Klik untuk pilih file Excel atau seret file ke sini
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Format .xlsx, .xls, atau .csv • Wajib berisi kolom <strong>SKU</strong> dan{' '}
                      <strong>Qty</strong>
                    </p>
                  </div>
                )}
              </div>

              {parseError && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {parseError}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet size={18} className="shrink-0 text-[#5B528D]" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{fileMeta.name}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {extracted?.items?.length || 0} SKU unik terbaca
                      {extracted?.headerLabels?.qty
                        ? ` • Kolom Qty: "${extracted.headerLabels.qty}"`
                        : ''}
                      {extracted?.skippedZero > 0 ? ` • ${extracted.skippedZero} baris qty 0 dilewati` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {parsedWorkbook?.sheetNames?.length > 1 && (
                    <select
                      aria-label="Pilih sheet Excel"
                      value={activeSheet}
                      onChange={(e) => handleGantiSheet(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                    >
                      {parsedWorkbook.sheetNames.map((n) => (
                        <option key={n} value={n}>
                          Sheet: {n}
                        </option>
                      ))}
                    </select>
                  )}
                  <Button type="button" size="sm" variant="outline" onClick={resetAll} disabled={submitting}>
                    <RefreshCw size={13} className="mr-1" />
                    Ganti File
                  </Button>
                </div>
              </div>

              {!extracted?.validMapping && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                  <XCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
                  <p>
                    Kolom wajib <strong>SKU</strong> atau <strong>Qty</strong> tidak ditemukan. Gunakan tombol{' '}
                    <strong>Download Template</strong> di kiri bawah.
                  </p>
                </div>
              )}

              {extracted?.isSheetScanPusat && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                  <XCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
                  <p>
                    Sheet <strong>{activeSheet}</strong> terdeteksi sebagai <strong>Sheet Scan Pusat</strong> (memiliki kolom stok pusat / scan SKU Pusat), bukan <strong>Sheet Scan Cabang (QTY FISIK CAB)</strong>. Pindahkan pilihan sheet ke sheet Scan Cabang di kanan atas atau gunakan Template.
                  </p>
                </div>
              )}

              {extracted?.validMapping && !extracted.isSheetScanPusat && extracted.items.length === 0 && extracted.skippedZero > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
                  <p>
                    Semua baris pada kolom <strong>{extracted.headerLabels?.qty || 'Qty'}</strong> masih bernilai 0 (belum di-scan cabang), sehingga belum ada stok yang dapat dipotong.
                  </p>
                </div>
              )}

              {preview?.already_imported && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                  <XCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
                  <p>
                    File ini sudah pernah di-import sebagai Transfer Cabang sebelumnya ({preview.import_info?.nama_file}). Upload diblokir agar stok tidak terpotong dua kali.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 p-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="imp-transfer-cabang" className="mb-1 block text-xs font-semibold text-slate-700">
                    Cabang Tujuan <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="imp-transfer-cabang"
                    value={cabang}
                    onChange={(e) => setCabang(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-[#8A7CD9] focus:outline-none"
                  >
                    <option value="">-- Pilih Cabang --</option>
                    {CABANG_GKP.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="imp-transfer-tgl" className="mb-1 block text-xs font-semibold text-slate-700">
                    Tanggal Transfer
                  </label>
                  <input
                    id="imp-transfer-tgl"
                    type="date"
                    max={today}
                    value={tanggalTransfer}
                    onChange={(e) => setTanggalTransfer(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-[#8A7CD9] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="imp-transfer-cat" className="mb-1 block text-xs font-semibold text-slate-700">
                    Catatan (Opsional)
                  </label>
                  <input
                    id="imp-transfer-cat"
                    type="text"
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Contoh: Kiriman mingguan"
                    maxLength={500}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-[#8A7CD9] focus:outline-none"
                  />
                </div>
              </div>

              {checking ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                  <Loader2 size={18} className="animate-spin text-[#5B528D]" />
                  <span>Memeriksa stok Gudang & Display di server...</span>
                </div>
              ) : checkError ? (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {checkError}
                </p>
              ) : preview ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2">
                      <p className="text-[11px] text-emerald-700">Siap Transfer</p>
                      <p className="text-lg font-bold text-emerald-900 tabular-nums">
                        {preview.summary.sku_siap} SKU
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#8A7CD9]/40 bg-[#EDEAFF]/50 px-3 py-2">
                      <p className="text-[11px] text-[#5B528D]">Total Qty</p>
                      <p className="text-lg font-bold text-[#4a4275] tabular-nums">
                        -{preview.summary.total_qty_siap.toLocaleString('id-ID')} pcs
                      </p>
                    </div>
                    <div className="rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-2">
                      <p className="text-[11px] text-rose-700">Stok Tidak Cukup</p>
                      <p className="text-lg font-bold text-rose-800 tabular-nums">
                        {preview.summary.sku_stok_kurang} SKU
                      </p>
                    </div>
                    <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2">
                      <p className="text-[11px] text-amber-700">SKU Tidak Terdaftar</p>
                      <p className="text-lg font-bold text-amber-900 tabular-nums">
                        {preview.summary.sku_tidak_terdaftar} SKU
                      </p>
                    </div>
                  </div>

                  {preview.summary.sku_pakai_display > 0 && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
                      <p>
                        <strong>{preview.summary.sku_pakai_display} SKU</strong> melebihi stok Gudang dan sisanya akan otomatis diambil dari stok Display (FIFO).
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {[
                        { id: 'semua', label: `Semua (${previewItems.length})` },
                        { id: 'siap', label: `Siap (${preview.summary.sku_siap})` },
                        { id: 'stok_kurang', label: `Kurang (${preview.summary.sku_stok_kurang})` },
                        { id: 'tidak_terdaftar', label: `Tak Terdaftar (${preview.summary.sku_tidak_terdaftar})` },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setFilterTab(tab.id)}
                          className={`rounded-full border px-2.5 py-1 font-medium ${
                            filterTab === tab.id
                              ? 'border-[#5B528D] bg-[#5B528D] text-white'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {kurangItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => unduhDaftarSkuKurangExcel(kurangItems, 'SKU_Stok_Kurang_Transfer_Cabang')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline"
                      >
                        <Download size={13} />
                        Unduh Daftar Kurang ({kurangItems.length})
                      </button>
                    )}
                  </div>

                  <div className="max-h-60 overflow-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-semibold">SKU</th>
                          <th className="px-3 py-2 font-semibold">Nama Produk</th>
                          <th className="px-3 py-2 font-semibold text-right">Qty</th>
                          <th className="px-3 py-2 font-semibold text-right">Gudang</th>
                          <th className="px-3 py-2 font-semibold text-right">Display</th>
                          <th className="px-3 py-2 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredPreview.slice(0, 100).map((row) => (
                          <tr
                            key={row.sku}
                            className={row.status === 'stok_kurang' ? 'bg-rose-50/60' : ''}
                          >
                            <td className="px-3 py-2 font-mono text-slate-600">{row.sku}</td>
                            <td className="px-3 py-2 text-slate-800">
                              <span className="font-medium">{row.nama_barang}</span>
                              {row.varian ? <span className="text-slate-500"> ({row.varian})</span> : null}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums">{row.qty}</td>
                            <td className="px-3 py-2 text-right tabular-nums text-slate-600">{row.stok_gudang}</td>
                            <td className="px-3 py-2 text-right tabular-nums text-slate-600">{row.stok_display}</td>
                            <td className="px-3 py-2">
                              {row.status === 'siap' && row.pakai_display ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                                  <CheckCircle2 size={11} /> Gudang + Display
                                </span>
                              ) : row.status === 'siap' ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                                  <CheckCircle2 size={11} /> Siap (Gudang)
                                </span>
                              ) : row.status === 'stok_kurang' ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                                  <XCircle size={11} /> Stok Kurang
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                                  <AlertTriangle size={11} /> Tidak Terdaftar
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {filteredPreview.length > 100 && (
                      <p className="bg-slate-50 px-3 py-2 text-center text-[11px] text-slate-500">
                        Menampilkan 100 dari {filteredPreview.length} baris pertama.
                      </p>
                    )}
                  </div>
                </div>
              ) : null}

              {submitError && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {submitError}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={unduhTemplateTransferExcel}
            className="border-[#8A7CD9] text-[#5B528D] hover:bg-[#8A7CD9]/10"
          >
            <Download size={14} className="mr-1.5" />
            Download Template
          </Button>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={handleClose} disabled={submitting}>
              {result ? 'Tutup' : 'Batal'}
            </Button>
            {!result && (
              <Button type="button" onClick={handleSubmit} disabled={!bisaSimpan}>
                {submitting ? 'Memproses...' : 'Simpan Import Transfer'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
