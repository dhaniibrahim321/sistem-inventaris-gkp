import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Search,
  Package,
  CalendarDays,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Minus,
  Trash2,
  FileSpreadsheet,
  RotateCcw,
  X,
} from 'lucide-react'

import { Button } from '../components/common'
import ImportReturModal from '../components/ImportReturModal'
import { getRiwayat } from '../services/api'
import { getDaftarStok } from '../services/stokService'
import {
  KATEGORI_RETUR,
  SUMBER_STOK_RETUR,
  simpanReturBatch,
} from '../services/returService'
import { todayISOString } from '../utils/dateHelpers'
import { cocokPencarian } from '../utils/brandHelpers'

const LIST_PAGE_SIZE = 30

function cocokFilterTeks(nilaiField, kataKunci) {
  const q = String(kataKunci || '').trim().toLowerCase()
  if (!q) return true
  const teks = String(nilaiField || '').toLowerCase()
  return q.split(/\s+/).every((kata) => teks.includes(kata))
}

export default function ReturBarangPage({ barang = [], setRiwayat }) {
  const [dbBarang, setDbBarang] = useState(null)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [search, setSearch] = useState('')
  const [brandFilter, setBrandFilter] = useState('')
  const [varianFilter, setVarianFilter] = useState('')
  const [listPage, setListPage] = useState(1)
  const [keranjang, setKeranjang] = useState([])

  const [kategori, setKategori] = useState(KATEGORI_RETUR[0])
  const [sumber, setSumber] = useState('gudang')
  const [tanggal, setTanggal] = useState(todayISOString())
  const [catatan, setCatatan] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [modalImportOpen, setModalImportOpen] = useState(false)

  const [barangCache, setBarangCache] = useState({})
  const filterParamsRef = useRef({})

  const muatDataBarang = useCallback(async (paramsOverride = null) => {
    setLoading(true)
    try {
      const params = paramsOverride ?? filterParamsRef.current ?? {}
      const res = await getDaftarStok({
        ...params,
        limit: 500,
      })
      if (res?.data && Array.isArray(res.data)) {
        const mapped = res.data.map((b) => {
          const stokGudang = Number(b.stok_gudang || 0)
          const stokDisplay = Number(b.stok_display || 0)
          return {
            id: b.id_barang,
            sku: b.sku,
            nama: b.nama_barang,
            varian: b.varian || '',
            brand: b.brand || '',
            gambar: b.foto_url || null,
            stokGudang,
            stokDisplay,
            totalStok: stokGudang + stokDisplay,
          }
        })
        setBarangCache((prev) => {
          const next = { ...prev }
          for (const item of mapped) next[String(item.id)] = item
          return next
        })
        setDbBarang(mapped)
      }
    } catch (err) {
      console.warn('Gagal memuat barang dari backend:', err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const nextParams = {
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(brandFilter.trim() ? { brand: brandFilter.trim() } : {}),
      ...(varianFilter.trim() ? { varian: varianFilter.trim() } : {}),
      ...(sumber === 'display' ? { has_display: 1 } : { has_gudang: 1 }),
    }
    filterParamsRef.current = nextParams
    const timer = setTimeout(() => {
      muatDataBarang(nextParams)
    }, 250)
    return () => clearTimeout(timer)
  }, [search, brandFilter, varianFilter, sumber, muatDataBarang])

  const barangAktif = useMemo(() => {
    if (dbBarang) return dbBarang
    return (barang || []).map((b) => {
      const stokGudang = Number(b.stokGudang ?? b.stok_gudang ?? 0)
      const stokDisplay = Number(b.stokDisplay ?? b.stok_display ?? 0)
      return {
        ...b,
        stokGudang,
        stokDisplay,
        totalStok: stokGudang + stokDisplay,
      }
    })
  }, [dbBarang, barang])

  const barangById = useMemo(() => {
    const map = new Map(Object.entries(barangCache))
    for (const item of barangAktif) {
      map.set(String(item.id), item)
    }
    return map
  }, [barangAktif, barangCache])

  const getStokSumber = (item) =>
    sumber === 'display' ? Number(item?.stokDisplay || 0) : Number(item?.stokGudang || 0)

  const barangTersedia = useMemo(
    () =>
      barangAktif.filter((item) =>
        sumber === 'display' ? item.stokDisplay > 0 : item.stokGudang > 0
      ),
    [barangAktif, sumber]
  )

  const filteredBarang = useMemo(
    () =>
      barangTersedia.filter(
        (item) =>
          cocokPencarian(item, search) &&
          cocokFilterTeks(item.brand, brandFilter) &&
          cocokFilterTeks(item.varian, varianFilter)
      ),
    [barangTersedia, search, brandFilter, varianFilter]
  )

  const totalPages = Math.max(1, Math.ceil(filteredBarang.length / LIST_PAGE_SIZE))
  const safePage = Math.min(listPage, totalPages)
  const paginatedBarang = useMemo(() => {
    const start = (safePage - 1) * LIST_PAGE_SIZE
    return filteredBarang.slice(start, start + LIST_PAGE_SIZE)
  }, [filteredBarang, safePage])

  const keranjangDetailed = useMemo(
    () =>
      keranjang
        .map((entry) => {
          const item = barangById.get(String(entry.id))
          if (!item) return null
          const maks = sumber === 'display' ? item.stokDisplay : item.stokGudang
          const qtyNum = Number(entry.qty || 0)
          const melebihi = qtyNum > maks
          return { ...entry, item, maks, qtyNum, melebihi }
        })
        .filter(Boolean),
    [keranjang, barangById, sumber]
  )

  const totalPcs = keranjangDetailed.reduce((sum, r) => sum + (Number(r.qty) || 0), 0)
  const adaErrorKeranjang = keranjangDetailed.some(
    (r) => !Number.isInteger(r.qtyNum) || r.qtyNum <= 0 || r.melebihi
  )

  function tambahKeKeranjang(item) {
    setError('')
    setSuccess('')
    const maks = getStokSumber(item)
    if (maks <= 0) return
    setKeranjang((prev) => {
      const idx = prev.findIndex((p) => String(p.id) === String(item.id))
      if (idx >= 0) {
        const next = [...prev]
        const curQty = Number(next[idx].qty || 0)
        next[idx] = { ...next[idx], qty: String(Math.min(maks, curQty + 1)) }
        return next
      }
      return [...prev, { id: item.id, qty: '1' }]
    })
  }

  function ubahQty(id, value) {
    setError('')
    setKeranjang((prev) =>
      prev.map((p) => (String(p.id) === String(id) ? { ...p, qty: value } : p))
    )
  }

  function stepQty(id, delta, maks) {
    setError('')
    setKeranjang((prev) =>
      prev.map((p) => {
        if (String(p.id) !== String(id)) return p
        const nextQty = Math.max(1, Math.min(maks, (Number(p.qty) || 0) + delta))
        return { ...p, qty: String(nextQty) }
      })
    )
  }

  function hapusDariKeranjang(id) {
    setKeranjang((prev) => prev.filter((p) => String(p.id) !== String(id)))
  }

  async function syncRiwayat() {
    if (typeof setRiwayat !== 'function') return
    try {
      const data = await getRiwayat()
      if (Array.isArray(data)) setRiwayat(data)
    } catch (err) {
      console.warn('Gagal menyinkronkan riwayat:', err.message)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (keranjangDetailed.length === 0) {
      setError('Tambahkan minimal satu barang ke daftar pengeluaran.')
      return
    }
    if (adaErrorKeranjang) {
      setError('Periksa jumlah qty pada daftar barang (tidak boleh kosong atau melebihi stok tersedia).')
      return
    }
    if (!tanggal || tanggal > todayISOString()) {
      setError('Tanggal wajib diisi dan tidak boleh melebihi hari ini.')
      return
    }

    setSubmitting(true)
    try {
      const res = await simpanReturBatch({
        kategori,
        sumber,
        tanggal_retur: tanggal,
        catatan: catatan.trim() || undefined,
        items: keranjangDetailed.map((r) => ({
          id_barang: Number(r.item.id),
          qty: Number(r.qtyNum),
        })),
      })
      await muatDataBarang()
      await syncRiwayat()
      setKeranjang([])
      setCatatan('')
      setSuccess(
        res?.message ||
          `${kategori} berhasil dicatat: ${keranjangDetailed.length} barang (-${totalPcs} pcs).`
      )
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Gagal menyimpan data.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleImportSuccess(resData) {
    await muatDataBarang()
    await syncRiwayat()
    if (resData) {
      setSuccess(
        `Import ${resData.kategori} ("${resData.nama_file}") berhasil: ${resData.jumlah_sku} SKU (${resData.jumlah_kloter} kloter FIFO), total -${Number(resData.total_qty || 0).toLocaleString('id-ID')} pcs.`
      )
    }
  }

  const todayIso = todayISOString()
  const labelSumber = sumber === 'display' ? 'Display' : 'Gudang'

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Retur &amp; Barang Rusak</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Keluarkan barang retur ke distributor/supplier atau barang rusak/pecah secara manual maupun import Excel (FIFO otomatis).
          </p>
        </div>

        <Button type="button" onClick={() => setModalImportOpen(true)}>
          <FileSpreadsheet size={16} className="mr-1.5" />
          Import Excel
        </Button>
      </header>

      {success && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 size={17} className="shrink-0 text-emerald-600" />
            <span>{success}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccess('')}
            aria-label="Tutup pesan sukses"
            className="rounded-md p-1 text-emerald-600 hover:bg-emerald-100"
          >
            <X size={15} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-800">
                Pilih Barang ({filteredBarang.length.toLocaleString('id-ID')} tersedia di {labelSumber})
              </h2>
              {(search || brandFilter || varianFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setBrandFilter('')
                    setVarianFilter('')
                    setListPage(1)
                  }}
                  className="text-xs font-medium text-rose-600 hover:text-rose-700"
                >
                  Reset Filter
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setListPage(1)
                  }}
                  placeholder="Cari SKU / nama..."
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE]"
                />
              </div>
              <input
                type="text"
                value={brandFilter}
                onChange={(e) => {
                  setBrandFilter(e.target.value)
                  setListPage(1)
                }}
                placeholder="Filter brand..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE]"
              />
              <input
                type="text"
                value={varianFilter}
                onChange={(e) => {
                  setVarianFilter(e.target.value)
                  setListPage(1)
                }}
                placeholder="Filter varian..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE]"
              />
            </div>
          </div>

          <div className="flex-1 divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400">
                <Loader2 size={18} className="animate-spin text-[#5B528D]" />
                <span>Memuat daftar stok...</span>
              </div>
            ) : paginatedBarang.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Tidak ada barang dengan stok {labelSumber} tersedia.
              </div>
            ) : (
              paginatedBarang.map((item) => {
                const stokLokasi = getStokSumber(item)
                const diKeranjang = keranjang.find((k) => String(k.id) === String(item.id))
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800 truncate">
                        {item.nama}
                        {item.varian ? ` (${item.varian})` : ''}
                      </p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono">{item.sku}</span>
                        {item.brand ? ` • ${item.brand}` : ''} •{' '}
                        <span className="font-semibold text-slate-700 tabular-nums">
                          {labelSumber}: {stokLokasi} pcs
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => tambahKeKeranjang(item)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        diKeranjang
                          ? 'border-[#8A7CD9] bg-[#EDEAFF] text-[#5B528D]'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-[#8A7CD9] hover:text-[#5B528D]'
                      }`}
                    >
                      <Plus size={14} />
                      {diKeranjang ? `Dipilih (${diKeranjang.qty})` : 'Tambah'}
                    </button>
                  </div>
                )
              })
            )}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
              <span>
                Halaman {safePage} dari {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setListPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-slate-200 bg-white p-1.5 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setListPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-md border border-slate-200 bg-white p-1.5 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <RotateCcw size={18} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-800">
                Form Pengeluaran Retur &amp; Barang Rusak
              </h2>
              <p className="text-xs text-slate-500">
                {keranjangDetailed.length} barang • Total -{totalPcs.toLocaleString('id-ID')} pcs
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="retur-kategori" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kategori
                </label>
                <select
                  id="retur-kategori"
                  value={kategori}
                  onChange={(e) => setKategori(e.target.value)}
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
                <label htmlFor="retur-sumber" className="block text-xs font-semibold text-slate-700 mb-1">
                  Sumber Stok
                </label>
                <select
                  id="retur-sumber"
                  value={sumber}
                  onChange={(e) => {
                    setSumber(e.target.value)
                    setListPage(1)
                    setError('')
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE]"
                >
                  {SUMBER_STOK_RETUR.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="retur-tanggal" className="block text-xs font-semibold text-slate-700 mb-1">
                Tanggal Pengeluaran
              </label>
              <div className="relative">
                <CalendarDays size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="retur-tanggal"
                  type="date"
                  max={todayIso}
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm text-slate-800 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  Daftar Barang ({keranjangDetailed.length})
                </span>
                {keranjangDetailed.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setKeranjang([])}
                    className="text-xs text-rose-600 hover:text-rose-700 font-medium"
                  >
                    Kosongkan
                  </button>
                )}
              </div>

              {keranjangDetailed.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
                  <Package size={24} className="mx-auto text-slate-300 mb-1.5" />
                  <p className="text-xs text-slate-500">
                    Pilih barang di sebelah kiri atau gunakan tombol Import Excel.
                  </p>
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {keranjangDetailed.map((row) => (
                    <div key={row.id} className="p-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-800 truncate">
                            {row.item.nama}
                            {row.item.varian ? ` (${row.item.varian})` : ''}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {row.item.sku} • Tersedia ({labelSumber}): {row.maks} pcs
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => hapusDariKeranjang(row.id)}
                          aria-label={`Hapus ${row.item.nama}`}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => stepQty(row.id, -1, row.maks)}
                          className="rounded-md border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                        >
                          <Minus size={13} />
                        </button>
                        <input
                          type="number"
                          min="1"
                          max={row.maks}
                          value={row.qty}
                          onChange={(e) => ubahQty(row.id, e.target.value)}
                          className={`w-20 rounded-md border px-2 py-1 text-center text-xs font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2B6FE] ${
                            row.melebihi ? 'border-rose-400 bg-rose-50 text-rose-700' : 'border-slate-300'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => stepQty(row.id, 1, row.maks)}
                          className="rounded-md border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                        >
                          <Plus size={13} />
                        </button>
                        {row.melebihi && (
                          <span className="text-[11px] font-medium text-rose-600">
                            Melebihi stok {labelSumber} ({row.maks})
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="retur-catatan" className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Tambahan (Opsional)
              </label>
              <div className="relative">
                <FileText size={16} className="absolute left-3 top-2.5 text-slate-400" />
                <textarea
                  id="retur-catatan"
                  rows={2}
                  maxLength={500}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Nama distributor, nomor nota retur, atau kondisi barang rusak."
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm resize-none focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE]"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button
              type="submit"
              variant="danger"
              disabled={submitting || keranjangDetailed.length === 0 || adaErrorKeranjang}
              className="w-full justify-center"
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="mr-1.5 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                `Keluarkan ${keranjangDetailed.length} Barang (-${totalPcs} pcs)`
              )}
            </Button>
          </form>
        </section>
      </div>

      <ImportReturModal
        isOpen={modalImportOpen}
        onClose={() => setModalImportOpen(false)}
        onSuccess={handleImportSuccess}
      />
    </div>
  )
}
