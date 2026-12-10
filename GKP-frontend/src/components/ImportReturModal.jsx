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
  unduhTemplateReturExcel,
} from '../utils/skuQtyExcel'
import {
  KATEGORI_RETUR,
  SUMBER_STOK_RETUR,
  cekImportRetur,
  importReturExcel,
} from '../services/returService'
import { formatTanggal, todayISOString } from '../utils/dateHelpers'

export default function ImportReturModal({ isOpen, onClose, onSuccess }) {
  const fileInputRef = useRef(null)
  const today = todayISOString()

  const [dragging, setDragging] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [parseError, setParseError] = useState('')
  const [fileMeta, setFileMeta] = useState(null)
  const [extracted, setExtracted] = useState(null)

  const [kategori, setKategori] = useState(KATEGORI_RETUR[0])
  const [sumber, setSumber] = useState('gudang')
  const [tanggalRetur, setTanggalRetur] = useState(today)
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
    setExtracted(null)
    setKategori(KATEGORI_RETUR[0])
    setSumber('gudang')
    setTanggalRetur(todayISOString())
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
      extracted.items.length === 0
    ) {
      return undefined
    }
    let cancelled = false
    setChecking(true)
    setCheckError('')

    cekImportRetur({
      hash_file: fileMeta.hashFile,
      sumber,
      items: extracted.items,
    })
      .then((res) => {
        if (!cancelled) setPreview(res.data)
      })
      .catch((err) => {
        if (!cancelled) {
          setPreview(null)
          setCheckError(
            err.response?.data?.message || err.message || 'Gagal memeriksa data file.'
          )
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false)
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, fileMeta, extracted, sumber])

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
      setExtracted(extData)
      setFilterTab('semua')
    } catch (err) {
      setParseError(err.message || 'Gagal membaca file Excel/CSV.')
    } finally {
      setParsing(false)
    }
  }

  async function handleSubmit() {
    if (!fileMeta || !extracted || !preview || !kategori || submitting) return
    setSubmitting(true)
    setSubmitError('')
    try {
      const res = await importReturExcel({
        nama_file: fileMeta.name,
        hash_file: fileMeta.hashFile,
        kategori,
        sumber,
        tanggal_retur: tanggalRetur,
        catatan: catatan.trim() || undefined,
        items: extracted.items,
      })
      setResult(res.data)
      if (typeof onSuccess === 'function') {
        await onSuccess(res.data)
      }
    } catch (err) {
      setSubmitError(
        err.response?.data?.message || err.message || 'Gagal memproses import.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (!isOpen) return null

  const summary = preview?.summary
  const allPreviewItems = preview?.items || []
  const kurangItems = allPreviewItems.filter((it) => it.status === 'stok_kurang')
  const visibleItems =
    filterTab === 'semua'
      ? allPreviewItems
      : allPreviewItems.filter((it) => it.status === filterTab)

  const canSubmit =
    Boolean(fileMeta) &&
    Boolean(extracted?.validMapping) &&
    Boolean(preview) &&
    !preview.already_imported &&
    (summary?.sku_siap || 0) > 0 &&
    Boolean(kategori) &&
    Boolean(tanggalRetur) &&
    tanggalRetur <= today &&
    !checking &&
    !submitting

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-retur-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EDEAFF] text-[#5B528D]">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h2 id="import-retur-title" className="text-lg font-bold text-slate-800">
                Import Excel — Retur &amp; Barang Rusak
              </h2>
              <p className="text-xs text-slate-500">
                Mendukung file .xlsx, .xls, dan .csv dengan kolom SKU dan Qty. Pemotongan stok otomatis FIFO.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Tutup modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {result ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                <CheckCircle2 size={40} className="mx-auto text-emerald-600 mb-2" />
                <h3 className="text-base font-bold text-emerald-900">
                  Import {result.kategori} Berhasil
                </h3>
                <p className="mt-1 text-sm text-emerald-800">
                  File <strong>{result.nama_file}</strong> ({result.sumber === 'display' ? 'Stok Display' : 'Stok Gudang'}) telah diproses.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                  <p className="text-xs text-slate-500">SKU Diproses</p>
                  <p className="text-xl font-bold text-slate-800 tabular-nums">
                    {Number(result.jumlah_sku || 0).toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                  <p className="text-xs text-slate-500">Kloter (FIFO)</p>
                  <p className="text-xl font-bold text-slate-800 tabular-nums">
                    {Number(result.jumlah_kloter || 0).toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-center">
                  <p className="text-xs text-rose-700">Total Dikeluarkan</p>
                  <p className="text-xl font-bold text-rose-700 tabular-nums">
                    -{Number(result.total_qty || 0).toLocaleString('id-ID')} pcs
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center">
                  <p className="text-xs text-amber-700">Dilewati</p>
                  <p className="text-xl font-bold text-amber-800 tabular-nums">
                    {((result.dilewati_stok_kurang?.length || 0) + (result.dilewati_tidak_terdaftar?.length || 0)).toLocaleString('id-ID')}
                  </p>
                </div>
              </div>

              {result.dilewati_stok_kurang?.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <span>
                    {result.dilewati_stok_kurang.length} SKU dilewati karena stok tidak mencukupi.
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      unduhDaftarSkuKurangExcel(
                        result.dilewati_stok_kurang,
                        'SKU_Stok_Kurang_Retur'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <Download size={13} />
                    Unduh Daftar Kurang
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {!fileMeta ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragging(true)
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragging(false)
                    const f = e.dataTransfer.files?.[0]
                    if (f) processFile(f)
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition ${
                    dragging
                      ? 'border-[#8A7CD9] bg-[#EDEAFF]/50'
                      : 'border-slate-300 bg-slate-50/70 hover:border-[#8A7CD9] hover:bg-[#EDEAFF]/20'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) processFile(f)
                    }}
                  />
                  {parsing ? (
                    <div className="flex flex-col items-center gap-2 text-slate-600">
                      <Loader2 size={28} className="animate-spin text-[#5B528D]" />
                      <p className="text-sm font-medium">Membaca file...</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <Upload size={28} className="text-[#5B528D]" />
                      <p className="text-sm font-semibold text-slate-800">
                        Klik untuk pilih file Excel atau seret ke sini
                      </p>
                      <p className="text-xs text-slate-500">
                        Format: .xlsx, .xls, .csv — wajib memiliki kolom SKU dan Qty
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">
                        {fileMeta.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {extracted?.items?.length || 0} SKU terbaca
                        {extracted?.headerLabels?.sku && extracted?.headerLabels?.qty
                          ? ` • Kolom: ${extracted.headerLabels.sku} & ${extracted.headerLabels.qty}`
                          : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={submitting}
                      onClick={() => {
                        setFileMeta(null)
                        setExtracted(null)
                        setPreview(null)
                        setCheckError('')
                        setSubmitError('')
                        if (fileInputRef.current) fileInputRef.current.value = ''
                      }}
                      className="border-slate-300 text-slate-700 hover:bg-slate-100"
                    >
                      <RefreshCw size={13} className="mr-1.5" />
                      Ganti File
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div>
                      <label htmlFor="import-retur-kategori" className="block text-xs font-semibold text-slate-700 mb-1">
                        Kategori Pengeluaran
                      </label>
                      <select
                        id="import-retur-kategori"
                        value={kategori}
                        onChange={(e) => setKategori(e.target.value)}
                        disabled={submitting}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE]"
                      >
                        {KATEGORI_RETUR.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="import-retur-sumber" className="block text-xs font-semibold text-slate-700 mb-1">
                        Sumber Stok
                      </label>
                      <select
                        id="import-retur-sumber"
                        value={sumber}
                        onChange={(e) => setSumber(e.target.value)}
                        disabled={submitting}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE]"
                      >
                        {SUMBER_STOK_RETUR.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="import-retur-tgl" className="block text-xs font-semibold text-slate-700 mb-1">
                        Tanggal
                      </label>
                      <input
                        id="import-retur-tgl"
                        type="date"
                        max={today}
                        value={tanggalRetur}
                        onChange={(e) => setTanggalRetur(e.target.value)}
                        disabled={submitting}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE]"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label htmlFor="import-retur-catatan" className="block text-xs font-semibold text-slate-700 mb-1">
                        Catatan Tambahan (Opsional)
                      </label>
                      <input
                        id="import-retur-catatan"
                        type="text"
                        maxLength={500}
                        value={catatan}
                        onChange={(e) => setCatatan(e.target.value)}
                        disabled={submitting}
                        placeholder="Contoh: Retur keranjang distributor bulan ini / botol pecah pengiriman"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE]"
                      />
                    </div>
                  </div>

                  {!extracted?.validMapping && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                      <XCircle size={18} className="mt-0.5 shrink-0" />
                      <span>
                        Kolom SKU dan Qty tidak ditemukan pada file ini. Pastikan header memuat kolom SKU dan Qty (atau gunakan template).
                      </span>
                    </div>
                  )}

                  {checking && (
                    <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
                      <Loader2 size={18} className="animate-spin text-[#5B528D]" />
                      <span>Memeriksa ketersediaan stok {sumber === 'display' ? 'Display' : 'Gudang'}...</span>
                    </div>
                  )}

                  {checkError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                      {checkError}
                    </div>
                  )}

                  {preview?.already_imported && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
                      <div>
                        <p className="font-semibold">File ini sudah pernah di-import sebelumnya.</p>
                        <p className="text-xs mt-0.5">
                          Diproses pada {formatTanggal(String(preview.import_info?.created_at || '').slice(0, 10))} oleh{' '}
                          <strong>{preview.import_info?.nama_user || '-'}</strong>.
                        </p>
                      </div>
                    </div>
                  )}

                  {summary && !checking && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setFilterTab('semua')}
                          className={`rounded-xl border p-3 text-left transition ${
                            filterTab === 'semua'
                              ? 'border-[#8A7CD9] bg-[#EDEAFF]/50'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <p className="text-[11px] text-slate-500">Total SKU</p>
                          <p className="text-lg font-bold text-slate-800 tabular-nums">
                            {summary.total_sku}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setFilterTab('siap')}
                          className={`rounded-xl border p-3 text-left transition ${
                            filterTab === 'siap'
                              ? 'border-emerald-500 bg-emerald-50'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <p className="text-[11px] text-emerald-700">Siap Diproses</p>
                          <p className="text-lg font-bold text-emerald-700 tabular-nums">
                            {summary.sku_siap} (-{summary.total_qty_siap} pcs)
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setFilterTab('stok_kurang')}
                          className={`rounded-xl border p-3 text-left transition ${
                            filterTab === 'stok_kurang'
                              ? 'border-amber-500 bg-amber-50'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <p className="text-[11px] text-amber-700">Stok Kurang</p>
                          <p className="text-lg font-bold text-amber-700 tabular-nums">
                            {summary.sku_stok_kurang}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setFilterTab('tidak_terdaftar')}
                          className={`rounded-xl border p-3 text-left transition ${
                            filterTab === 'tidak_terdaftar'
                              ? 'border-rose-500 bg-rose-50'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <p className="text-[11px] text-rose-700">Tidak Terdaftar</p>
                          <p className="text-lg font-bold text-rose-700 tabular-nums">
                            {summary.sku_tidak_terdaftar}
                          </p>
                        </button>
                      </div>

                      {kurangItems.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                          <span>
                            {kurangItems.length} SKU memiliki stok {sumber === 'display' ? 'Display' : 'Gudang'} kurang dan akan dilewati.
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              unduhDaftarSkuKurangExcel(kurangItems, 'SKU_Stok_Kurang_Retur')
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <Download size={13} />
                            Unduh Daftar Kurang ({kurangItems.length})
                          </button>
                        </div>
                      )}

                      <div className="max-h-60 overflow-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="sticky top-0 bg-slate-100 text-slate-600">
                            <tr>
                              <th className="px-3 py-2">SKU</th>
                              <th className="px-3 py-2">Nama Barang</th>
                              <th className="px-3 py-2 text-right">Qty</th>
                              <th className="px-3 py-2 text-right">
                                Stok {sumber === 'display' ? 'Display' : 'Gudang'}
                              </th>
                              <th className="px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {visibleItems.slice(0, 100).map((it) => (
                              <tr key={it.sku} className="hover:bg-slate-50">
                                <td className="px-3 py-2 font-mono text-slate-700">{it.sku}</td>
                                <td className="px-3 py-2 text-slate-800">
                                  {it.nama_barang}
                                  {it.varian ? ` (${it.varian})` : ''}
                                </td>
                                <td className="px-3 py-2 text-right font-semibold tabular-nums">
                                  {it.qty}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                                  {it.stok_tersedia}
                                </td>
                                <td className="px-3 py-2">
                                  {it.status === 'siap' ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                                      Siap
                                    </span>
                                  ) : it.status === 'stok_kurang' ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                                      Stok Kurang
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                                      Tidak Terdaftar
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {parseError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {parseError}
                </div>
              )}

              {submitError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {submitError}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <Button
            type="button"
            variant="outlineBrand"
            size="sm"
            onClick={unduhTemplateReturExcel}
          >
            <Download size={14} className="mr-1.5" />
            Download Template
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={submitting}
              className="border-slate-300 text-slate-700 hover:bg-slate-100"
            >
              {result ? 'Tutup' : 'Batal'}
            </Button>
            {!result && (
              <Button type="button" onClick={handleSubmit} disabled={!canSubmit}>
                {submitting ? (
                  <>
                    <Loader2 size={15} className="mr-1.5 animate-spin" />
                    Memproses...
                  </>
                ) : (
                  `Simpan Import Retur (${summary?.sku_siap || 0} SKU)`
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
