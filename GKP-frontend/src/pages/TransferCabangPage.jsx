import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Search,
  Package,
  ArrowRight,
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
  Truck,
  X,
} from 'lucide-react'

import { Button } from '../components/common'
import ImportTransferModal from '../components/ImportTransferModal'
import { getRiwayat } from '../services/api'
import { getDaftarStok } from '../services/stokService'
import { CABANG_GKP, simpanTransferBatch } from '../services/transferService'
import { todayISOString } from '../utils/dateHelpers'
import { cocokPencarian } from '../utils/brandHelpers'

const LIST_PAGE_SIZE = 30

function cocokFilterTeks(nilaiField, kataKunci) {
  const q = String(kataKunci || '').trim().toLowerCase()
  if (!q) return true
  const teks = String(nilaiField || '').toLowerCase()
  return q.split(/\s+/).every((kata) => teks.includes(kata))
}

export default function TransferCabangPage({ barang = [], setRiwayat }) {
  const [dbBarang, setDbBarang] = useState(null)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [search, setSearch] = useState('')
  const [brandFilter, setBrandFilter] = useState('')
  const [varianFilter, setVarianFilter] = useState('')
  const [listPage, setListPage] = useState(1)
  const [keranjang, setKeranjang] = useState([])

  const [cabang, setCabang] = useState('')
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
        has_stock: 1,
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
    }
    filterParamsRef.current = nextParams
    const timer = setTimeout(() => {
      muatDataBarang(nextParams)
    }, 250)
    return () => clearTimeout(timer)
  }, [search, brandFilter, varianFilter, muatDataBarang])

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

  const barangTersedia = useMemo(
    () => barangAktif.filter((item) => item.totalStok > 0),
    [barangAktif]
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

  const totalListPages = Math.max(1, Math.ceil(filteredBarang.length / LIST_PAGE_SIZE))
  const safeListPage = Math.min(listPage, totalListPages)
  const paginatedBarang = useMemo(() => {
    const start = (safeListPage - 1) * LIST_PAGE_SIZE
    return filteredBarang.slice(start, start + LIST_PAGE_SIZE)
  }, [filteredBarang, safeListPage])

  const todayIso = todayISOString()

  const qtyDiKeranjangByBarang = useMemo(() => {
    const map = new Map()
    for (const entry of keranjang) {
      map.set(String(entry.barangId), Number(entry.qty) || 0)
    }
    return map
  }, [keranjang])

  const keranjangDetail = useMemo(() => {
    return keranjang
      .map((entry) => {
        const item = barangById.get(String(entry.barangId))
        if (!item) return null
        const qtyNum = Number(entry.qty)
        const qtyInvalid =
          !entry.qty ||
          !Number.isInteger(qtyNum) ||
          qtyNum <= 0 ||
          qtyNum > item.totalStok
        const pakaiDisplay = !qtyInvalid && qtyNum > item.stokGudang
        const dariGudang = !qtyInvalid ? Math.min(qtyNum, item.stokGudang) : 0
        const dariDisplay = !qtyInvalid ? Math.max(0, qtyNum - item.stokGudang) : 0

        return {
          ...entry,
          item,
          qtyNum: Number.isFinite(qtyNum) ? qtyNum : 0,
          qtyInvalid,
          pakaiDisplay,
          dariGudang,
          dariDisplay,
        }
      })
      .filter(Boolean)
  }, [keranjang, barangById])

  const totalQtyKeranjang = useMemo(
    () => keranjangDetail.reduce((sum, row) => sum + (row.qtyNum > 0 ? row.qtyNum : 0), 0),
    [keranjangDetail]
  )

  const adaBarisBermasalah = keranjangDetail.some((row) => row.qtyInvalid)

  function tambahKeKeranjang(item) {
    if (!item || item.totalStok <= 0) return
    setError('')
    setSuccess('')
    setKeranjang((prev) => {
      const idx = prev.findIndex((e) => String(e.barangId) === String(item.id))
      if (idx >= 0) {
        const nextQty = Math.min(item.totalStok, Math.max(1, Number(prev[idx].qty || 0) + 1))
        return prev.map((e, i) => (i === idx ? { ...e, qty: String(nextQty) } : e))
      }
      return [...prev, { barangId: item.id, qty: '1' }]
    })
  }

  function ubahQtyBaris(barangId, nilaiBaru) {
    setError('')
    setKeranjang((prev) =>
      prev.map((e) => (String(e.barangId) === String(barangId) ? { ...e, qty: nilaiBaru } : e))
    )
  }

  function geserQtyBaris(barangId, delta, maks) {
    setError('')
    setKeranjang((prev) =>
      prev.map((e) => {
        if (String(e.barangId) !== String(barangId)) return e
        const curr = Number(e.qty || 0)
        const next = Math.min(maks, Math.max(1, curr + delta))
        return { ...e, qty: String(next) }
      })
    )
  }

  function hapusDariKeranjang(barangId) {
    setError('')
    setKeranjang((prev) => prev.filter((e) => String(e.barangId) !== String(barangId)))
  }

  function handleSearchKeyDown(e) {
    if (e.key !== 'Enter') return
    const kw = search.trim().toLowerCase()
    if (!kw) return
    const exactMatch = barangTersedia.find(
      (item) => String(item.sku || '').trim().toLowerCase() === kw
    )
    if (exactMatch) {
      e.preventDefault()
      tambahKeKeranjang(exactMatch)
      setSearch('')
      setListPage(1)
    } else if (filteredBarang.length === 1) {
      e.preventDefault()
      tambahKeKeranjang(filteredBarang[0])
      setSearch('')
      setListPage(1)
    }
  }

  async function sinkronRiwayat() {
    if (typeof setRiwayat === 'function') {
      try {
        const dataRiwayat = await getRiwayat()
        if (Array.isArray(dataRiwayat)) setRiwayat(dataRiwayat)
      } catch {
      }
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!cabang) {
      setError('Pilih cabang tujuan terlebih dahulu.')
      return
    }
    if (keranjangDetail.length === 0) {
      setError('Pilih minimal satu barang dari daftar sebelah kiri.')
      return
    }
    if (!tanggal || tanggal > todayIso) {
      setError('Tanggal transfer wajib diisi dan tidak boleh melebihi hari ini.')
      return
    }

    for (const row of keranjangDetail) {
      if (row.qtyInvalid) {
        setError(
          `Jumlah transfer "${row.item.nama}" harus bilangan bulat antara 1 sampai ${row.item.totalStok}.`
        )
        return
      }
    }

    setSubmitting(true)
    try {
      const payload = {
        cabang,
        tanggal_transfer: tanggal,
        catatan: catatan.trim() || undefined,
        items: keranjangDetail.map((row) => ({
          id_barang: Number(row.item.id),
          qty: row.qtyNum,
        })),
      }

      const res = await simpanTransferBatch(payload)
      setSuccess(
        res?.message ||
          `Transfer ke ${cabang} berhasil: ${keranjangDetail.length} barang (total -${totalQtyKeranjang} pcs).`
      )
      setKeranjang([])
      setCatatan('')
      await muatDataBarang()
      await sinkronRiwayat()
    } catch (err) {
      setError(
        err.response?.data?.message || err.message || 'Gagal memproses transfer cabang.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Transfer Cabang</h1>
          <p className="mt-1 text-sm text-gray-500">
            Kirim stok dari pusat ke cabang GKP. Pengurangan otomatis mengambil stok Gudang dulu (FIFO), lalu Display bila Gudang kurang.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setModalImportOpen(true)}
        >
          <FileSpreadsheet size={16} className="mr-1.5" />
          Import Excel
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle size={20} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 size={20} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 px-5 py-4">
            <h2 className="text-lg font-semibold text-gray-800">Pilih Barang</h2>
            <p className="mt-1 text-sm text-gray-500">
              Menampilkan {barangTersedia.length.toLocaleString('id-ID')} barang yang memiliki stok aktif. Klik barang untuk menambah ke daftar transfer.
            </p>
          </div>

          <div className="p-5">
            <div className="space-y-2.5">
              <div className="relative">
                <Search
                  size={19}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <label htmlFor="cari-barang-transfer" className="sr-only">
                  Cari nama barang atau SKU
                </label>
                <input
                  id="cari-barang-transfer"
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setListPage(1)
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Cari nama barang atau scan/ketik SKU lalu Enter..."
                  className="w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <label htmlFor="filter-brand-transfer" className="sr-only">
                    Filter brand
                  </label>
                  <input
                    id="filter-brand-transfer"
                    type="text"
                    value={brandFilter}
                    onChange={(e) => {
                      setBrandFilter(e.target.value)
                      setListPage(1)
                    }}
                    placeholder="Filter brand (ketik manual)..."
                    className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-8 text-sm outline-none transition focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20"
                  />
                  {brandFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setBrandFilter('')
                        setListPage(1)
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      aria-label="Hapus filter brand"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className="relative">
                  <label htmlFor="filter-varian-transfer" className="sr-only">
                    Filter varian
                  </label>
                  <input
                    id="filter-varian-transfer"
                    type="text"
                    value={varianFilter}
                    onChange={(e) => {
                      setVarianFilter(e.target.value)
                      setListPage(1)
                    }}
                    placeholder="Filter varian (ketik manual)..."
                    className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-8 text-sm outline-none transition focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20"
                  />
                  {varianFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setVarianFilter('')
                        setListPage(1)
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      aria-label="Hapus filter varian"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-4 max-h-[520px] space-y-2.5 overflow-y-auto">
              {loading ? (
                <div className="flex flex-col items-center justify-center p-8 text-center text-gray-500">
                  <Loader2 size={32} className="animate-spin text-[#8A7CD9]" />
                  <p className="mt-3 text-sm">Memuat data barang...</p>
                </div>
              ) : filteredBarang.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center">
                  <Package size={40} className="mx-auto text-gray-300" />
                  <p className="mt-3 text-sm text-gray-500">
                    {search.trim()
                      ? 'Barang tidak ditemukan.'
                      : 'Belum ada barang dengan stok tersedia.'}
                  </p>
                </div>
              ) : (
                paginatedBarang.map((item) => {
                  const qtyDiDaftar = qtyDiKeranjangByBarang.get(String(item.id)) || 0
                  const sudahDiDaftar = qtyDiDaftar > 0

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => tambahKeKeranjang(item)}
                      className={`w-full rounded-lg border p-3.5 text-left transition ${
                        sudahDiDaftar
                          ? 'border-[#8A7CD9] bg-[#EDEAFF]/70'
                          : 'border-gray-200 bg-white hover:border-[#C2B6FE] hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        {item.gambar && (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100">
                            <img
                              src={item.gambar}
                              alt={item.nama}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-gray-800">
                              {item.nama}
                            </p>
                            {item.varian && (
                              <span className="rounded bg-[#8A7CD9]/15 px-1.5 py-0.5 text-[11px] font-medium text-[#5B528D]">
                                {item.varian}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-gray-500 tabular-nums">
                            SKU: {item.sku || '-'} • Gudang: {item.stokGudang.toLocaleString('id-ID')} • Display: {item.stokDisplay.toLocaleString('id-ID')}
                          </p>
                        </div>

                        {sudahDiDaftar ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#5B528D] px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
                            <Plus size={12} />
                            {qtyDiDaftar}
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600">
                            <Plus size={13} />
                            Tambah
                          </span>
                        )}
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            {filteredBarang.length > LIST_PAGE_SIZE && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-slate-600">
                <span className="tabular-nums">
                  {((safeListPage - 1) * LIST_PAGE_SIZE + 1).toLocaleString('id-ID')}–
                  {Math.min(safeListPage * LIST_PAGE_SIZE, filteredBarang.length).toLocaleString('id-ID')} dari{' '}
                  {filteredBarang.length.toLocaleString('id-ID')} barang
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setListPage((p) => Math.max(1, p - 1))}
                    disabled={safeListPage <= 1}
                    aria-label="Halaman barang sebelumnya"
                    className="rounded-md border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span className="px-1 font-medium tabular-nums">
                    {safeListPage} / {totalListPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setListPage((p) => Math.min(totalListPages, p + 1))}
                    disabled={safeListPage >= totalListPages}
                    aria-label="Halaman barang berikutnya"
                    className="rounded-md border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-800">
                  Daftar Transfer ke Cabang
                </h2>
                <p className="mt-0.5 text-xs text-gray-500 tabular-nums">
                  {keranjangDetail.length === 0
                    ? 'Pilih barang di sebelah kiri untuk mulai.'
                    : `${keranjangDetail.length} barang • total -${totalQtyKeranjang.toLocaleString('id-ID')} pcs`}
                </p>
              </div>

              {keranjangDetail.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setKeranjang([])
                    setError('')
                  }}
                  className="text-xs font-medium text-rose-600 hover:text-rose-700"
                >
                  Kosongkan Daftar
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div className="flex items-center justify-center gap-3 text-sm font-medium text-gray-500">
                <span className="rounded-lg bg-gray-100 px-4 py-1.5">
                  Pusat (Gudang → Display)
                </span>
                <ArrowRight size={20} className="text-[#5B528D]" />
                <span className="rounded-lg bg-[#EDEAFF] px-4 py-1.5 text-[#5B528D]">
                  {cabang || 'Cabang Tujuan'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="cabang-tujuan-transfer"
                    className="mb-1.5 block text-xs font-semibold text-gray-700"
                  >
                    Cabang Tujuan <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Truck
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <select
                      id="cabang-tujuan-transfer"
                      value={cabang}
                      onChange={(e) => {
                        setCabang(e.target.value)
                        setError('')
                      }}
                      className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20"
                    >
                      <option value="">-- Pilih Cabang GKP --</option>
                      {CABANG_GKP.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="tanggal-transfer-cabang"
                    className="mb-1.5 block text-xs font-semibold text-gray-700"
                  >
                    Tanggal Transfer
                  </label>
                  <div className="relative">
                    <CalendarDays
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      id="tanggal-transfer-cabang"
                      type="date"
                      max={todayIso}
                      value={tanggal}
                      onChange={(e) => setTanggal(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="catatan-transfer-cabang"
                    className="mb-1.5 block text-xs font-semibold text-gray-700"
                  >
                    Catatan (Opsional)
                  </label>
                  <div className="relative">
                    <FileText
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      id="catatan-transfer-cabang"
                      type="text"
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      placeholder="Contoh: Pengiriman rutin"
                      className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20"
                    />
                  </div>
                </div>
              </div>

              {keranjangDetail.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center">
                  <Package size={40} className="mx-auto text-gray-300" />
                  <p className="mt-3 text-sm font-medium text-gray-600">
                    Daftar transfer masih kosong
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    Klik barang di sebelah kiri atau gunakan tombol Import Excel di kanan atas.
                  </p>
                </div>
              ) : (
                <div className="max-h-[360px] space-y-2.5 overflow-y-auto pr-1">
                  {keranjangDetail.map((row) => (
                    <div
                      key={row.item.id}
                      className={`rounded-lg border p-3 space-y-2 ${
                        row.qtyInvalid
                          ? 'border-rose-200 bg-rose-50/50'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-slate-800">
                              {row.item.nama}
                            </p>
                            {row.item.varian && (
                              <span className="rounded bg-[#8A7CD9]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#5B528D]">
                                {row.item.varian}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            SKU: {row.item.sku || '-'} • Gudang: {row.item.stokGudang} • Display: {row.item.stokDisplay}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => hapusDariKeranjang(row.item.id)}
                          aria-label={`Hapus ${row.item.nama} dari daftar`}
                          className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">
                          {row.pakaiDisplay ? (
                            <span className="font-medium text-amber-700">
                              Ambil Gudang ({row.dariGudang}) + Display ({row.dariDisplay})
                            </span>
                          ) : (
                            'Diambil dari Gudang (FIFO)'
                          )}
                        </span>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => geserQtyBaris(row.item.id, -1, row.item.totalStok)}
                            disabled={row.qtyNum <= 1}
                            aria-label={`Kurangi jumlah ${row.item.nama}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <Minus size={13} />
                          </button>

                          <input
                            type="number"
                            min="1"
                            max={row.item.totalStok}
                            aria-label={`Jumlah transfer ${row.item.nama}`}
                            value={row.qty}
                            onChange={(e) => ubahQtyBaris(row.item.id, e.target.value)}
                            className="h-8 w-16 rounded-lg border border-slate-300 bg-white px-2 text-center text-sm font-semibold text-slate-800 tabular-nums focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/20"
                          />

                          <button
                            type="button"
                            onClick={() => geserQtyBaris(row.item.id, 1, row.item.totalStok)}
                            disabled={row.qtyNum >= row.item.totalStok}
                            aria-label={`Tambah jumlah ${row.item.nama}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <Plus size={13} />
                          </button>

                          <span className="ml-1 text-[11px] text-slate-500 tabular-nums">
                            / {row.item.totalStok}
                          </span>
                        </div>
                      </div>

                      {row.qtyInvalid && (
                        <p className="text-[11px] font-medium text-rose-700">
                          Jumlah harus antara 1 sampai {row.item.totalStok}.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !cabang || keranjangDetail.length === 0 || adaBarisBermasalah}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5B528D] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#4a4275] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Menyimpan transfer cabang...</span>
                  </>
                ) : keranjangDetail.length > 0 ? (
                  <span className="tabular-nums">
                    Simpan Transfer ({keranjangDetail.length} Barang • -{totalQtyKeranjang.toLocaleString('id-ID')} pcs)
                  </span>
                ) : (
                  'Simpan Transfer Cabang'
                )}
              </button>
            </form>
          </div>
        </div>
      </div>

      <ImportTransferModal
        isOpen={modalImportOpen}
        onClose={() => setModalImportOpen(false)}
        onSuccess={async (resData) => {
          setSuccess(
            `Import Transfer ke ${resData.cabang} ("${resData.nama_file}") berhasil: ${resData.jumlah_sku} SKU (${resData.jumlah_kloter} kloter FIFO), total -${Number(resData.total_qty || 0).toLocaleString('id-ID')} pcs.`
          )
          await muatDataBarang()
          await sinkronRiwayat()
        }}
      />
    </div>
  )
}
