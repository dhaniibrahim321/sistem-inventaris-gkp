import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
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
  X,
} from 'lucide-react'

import { Button } from '../components/common'
import ImportPergerakanModal from '../components/ImportPergerakanModal'
import { transferKloterGudangKeDisplay } from '../services/barangService'
import { getRiwayat } from '../services/api'
import { getKloterList, kloterDefault } from '../utils/kloterHelpers'
import { formatBulanTahun, todayISOString } from '../utils/dateHelpers'
import { getDaftarStok } from '../services/stokService'
import { simpanPergerakanBatch } from '../services/pergerakanService'
import { cocokPencarian } from '../utils/brandHelpers'

const LIST_PAGE_SIZE = 30

function cocokFilterTeks(nilaiField, kataKunci) {
  const q = String(kataKunci || '').trim().toLowerCase()
  if (!q) return true
  const teks = String(nilaiField || '').toLowerCase()
  return q.split(/\s+/).every((kata) => teks.includes(kata))
}

function getKloterGudangTersedia(item) {
  return getKloterList(item).filter((k) => Number(k.stokGudang || 0) > 0)
}

function hitungStokGudangItem(item) {
  const kloter = getKloterList(item)
  if (kloter.length > 0) {
    return kloter.reduce((sum, k) => sum + Number(k.stokGudang || 0), 0)
  }
  return Number(item?.stokGudang ?? item?.stok_gudang ?? 0)
}

export default function PergerakanPage({
  barang = [],
  setBarang,
  setRiwayat,
}) {
  const [dbBarang, setDbBarang] = useState(null)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [search, setSearch] = useState('')
  const [brandFilter, setBrandFilter] = useState('')
  const [varianFilter, setVarianFilter] = useState('')
  const [listPage, setListPage] = useState(1)
  const [keranjang, setKeranjang] = useState([])

  const [tanggal, setTanggal] = useState(todayISOString())
  const [catatan, setCatatan] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [modalImportOpen, setModalImportOpen] = useState(false)

  const handledLocationIdRef = useRef(null)
  const [barangCache, setBarangCache] = useState({})
  const filterParamsRef = useRef({})

  const muatDataBarang = useCallback(async (paramsOverride = null) => {
    setLoading(true)
    try {
      const params = paramsOverride ?? filterParamsRef.current ?? {}
      const res = await getDaftarStok({
        ...params,
        has_gudang: 1,
        limit: 500,
      })
      if (res?.data && Array.isArray(res.data)) {
        const mapped = res.data.map((b) => ({
          id: b.id_barang,
          sku: b.sku,
          nama: b.nama_barang,
          varian: b.varian || '',
          brand: b.brand || '',
          satuan: b.satuan || 'pcs',
          gambar: b.foto_url || null,
          stokGudang: Number(b.stok_gudang || 0),
          stokDisplay: Number(b.stok_display || 0),
          totalStok: Number(b.total || b.total_stok || 0),
          kloter: (b.kloter || []).map((k) => ({
            id: k.id_kloter,
            nomor: String(k.nama_kloter || '').replace(/[^0-9]/g, '') || k.nama_kloter || 1,
            namaKloter: k.nama_kloter,
            tanggalKadaluarsa: k.tanggal_kedaluwarsa,
            stokGudang: Number(k.stok_gudang || 0),
            stokDisplay: Number(k.stok_display || 0),
            jumlahAwal: Number(k.jumlah_awal || k.stok_gudang + k.stok_display || 0),
            sisaHari: k.sisa_hari,
          })),
        }))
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

  const barangAktif = dbBarang ?? barang
  const location = useLocation()
  const barangIdAwal = location.state?.barangId ?? null

  const barangById = useMemo(() => {
    const map = new Map(Object.entries(barangCache))
    for (const item of barangAktif) {
      map.set(String(item.id), item)
    }
    return map
  }, [barangAktif, barangCache])

  function tambahKeKeranjang(item) {
    if (!item) return
    const kloterTersedia = getKloterGudangTersedia(item)
    if (kloterTersedia.length === 0) {
      setError(`Stok gudang untuk "${item.nama}" kosong. Catat barang masuk terlebih dahulu.`)
      return
    }

    setError('')
    setSuccess('')

    setKeranjang((prev) => {
      const idxExisting = prev.findIndex((entry) => String(entry.barangId) === String(item.id))
      if (idxExisting >= 0) {
        const target = prev[idxExisting]
        const kloterObj = kloterTersedia.find((k) => String(k.id) === String(target.kloterId)) || kloterTersedia[0]
        const maks = Number(kloterObj.stokGudang || 0)
        const nextQty = Math.min(maks, Math.max(1, Number(target.qty || 0) + 1))
        return prev.map((entry, idx) =>
          idx === idxExisting
            ? { ...entry, kloterId: String(kloterObj.id), qty: String(nextQty) }
            : entry
        )
      }

      const defaultKloter = kloterDefault(kloterTersedia) || kloterTersedia[0]
      return [
        ...prev,
        {
          barangId: item.id,
          kloterId: String(defaultKloter.id),
          qty: '1',
        },
      ]
    })
  }

  useEffect(() => {
    if (!barangIdAwal || barangAktif.length === 0) return
    if (handledLocationIdRef.current === String(barangIdAwal)) return
    const match = barangAktif.find((item) => String(item.id) === String(barangIdAwal))
    if (match) {
      handledLocationIdRef.current = String(barangIdAwal)
      tambahKeKeranjang(match)
    }
  }, [barangIdAwal, barangAktif])

  const barangTersediaGudang = useMemo(() => {
    return barangAktif.filter((item) => hitungStokGudangItem(item) > 0)
  }, [barangAktif])

  const filteredBarang = useMemo(() => {
    return barangTersediaGudang.filter(
      (item) =>
        cocokPencarian(item, search) &&
        cocokFilterTeks(item.brand, brandFilter) &&
        cocokFilterTeks(item.varian, varianFilter)
    )
  }, [barangTersediaGudang, search, brandFilter, varianFilter])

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
      const key = String(entry.barangId)
      map.set(key, (map.get(key) || 0) + (Number(entry.qty) || 0))
    }
    return map
  }, [keranjang])

  const keranjangDetail = useMemo(() => {
    return keranjang
      .map((entry) => {
        const item = barangById.get(String(entry.barangId))
        if (!item) return null
        const kloterList = getKloterGudangTersedia(item)
        const kloter =
          kloterList.find((k) => String(k.id) === String(entry.kloterId)) ||
          kloterList[0] ||
          null
        const stokGudang = kloter ? Number(kloter.stokGudang || 0) : 0
        const stokDisplay = kloter ? Number(kloter.stokDisplay || 0) : 0
        const qtyNum = Number(entry.qty)
        const isExpired = Boolean(
          kloter?.tanggalKadaluarsa && tanggal && kloter.tanggalKadaluarsa < tanggal
        )
        const qtyInvalid =
          !entry.qty ||
          !Number.isInteger(qtyNum) ||
          qtyNum <= 0 ||
          qtyNum > stokGudang

        return {
          ...entry,
          item,
          kloterList,
          kloter,
          kloterIdAktif: kloter ? String(kloter.id) : '',
          stokGudang,
          stokDisplay,
          qtyNum: Number.isFinite(qtyNum) ? qtyNum : 0,
          isExpired,
          qtyInvalid,
        }
      })
      .filter(Boolean)
  }, [keranjang, barangById, tanggal])

  const totalQtyKeranjang = useMemo(
    () => keranjangDetail.reduce((sum, row) => sum + (row.qtyNum > 0 ? row.qtyNum : 0), 0),
    [keranjangDetail]
  )

  const adaBarisBermasalah = keranjangDetail.some(
    (row) => !row.kloter || row.isExpired || row.qtyInvalid
  )

  function ubahKloterBaris(barangId, kloterIdBaru) {
    setError('')
    setKeranjang((prev) =>
      prev.map((entry) => {
        if (String(entry.barangId) !== String(barangId)) return entry
        const item = barangById.get(String(barangId))
        const k = getKloterGudangTersedia(item).find(
          (kl) => String(kl.id) === String(kloterIdBaru)
        )
        const maks = k ? Number(k.stokGudang || 0) : 0
        const curr = Number(entry.qty || 1)
        const clamped = maks > 0 ? Math.min(maks, Math.max(1, curr)) : ''
        return { ...entry, kloterId: String(kloterIdBaru), qty: String(clamped) }
      })
    )
  }

  function ubahQtyBaris(barangId, nilaiBaru) {
    setError('')
    setKeranjang((prev) =>
      prev.map((entry) =>
        String(entry.barangId) === String(barangId)
          ? { ...entry, qty: nilaiBaru }
          : entry
      )
    )
  }

  function geserQtyBaris(barangId, delta, maks) {
    setError('')
    setKeranjang((prev) =>
      prev.map((entry) => {
        if (String(entry.barangId) !== String(barangId)) return entry
        const curr = Number(entry.qty || 0)
        const next = Math.min(maks, Math.max(1, curr + delta))
        return { ...entry, qty: String(next) }
      })
    )
  }

  function hapusDariKeranjang(barangId) {
    setError('')
    setKeranjang((prev) =>
      prev.filter((entry) => String(entry.barangId) !== String(barangId))
    )
  }

  function handleSearchKeyDown(e) {
    if (e.key !== 'Enter') return
    const kw = search.trim().toLowerCase()
    if (!kw) return
    const exactMatch = barangTersediaGudang.find(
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

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (keranjangDetail.length === 0) {
      setError('Pilih minimal satu barang dari daftar sebelah kiri.')
      return
    }
    if (!tanggal) {
      setError('Tanggal pengisian wajib diisi.')
      return
    }
    if (tanggal > todayIso) {
      setError('Tanggal pengisian tidak boleh melebihi hari ini.')
      return
    }

    for (const row of keranjangDetail) {
      if (!row.kloter) {
        setError(`Stok gudang untuk "${row.item.nama}" sudah kosong.`)
        return
      }
      if (row.isExpired) {
        setError(
          `${row.item.nama} (Kloter ${row.kloter.nomor}) sudah kedaluwarsa dan tidak boleh dipindahkan ke display.`
        )
        return
      }
      if (row.qtyInvalid) {
        setError(
          `Jumlah pindah "${row.item.nama}" harus bilangan bulat antara 1 sampai ${row.stokGudang}.`
        )
        return
      }
    }

    setSubmitting(true)
    try {
      const payload = {
        tanggal_pindah: tanggal,
        catatan: catatan.trim() || undefined,
        items: keranjangDetail.map((row) => ({
          id_kloter: Number(row.kloter.id),
          jumlah_pindah: row.qtyNum,
        })),
      }

      const res = await simpanPergerakanBatch(payload)

      if (typeof setBarang === 'function') {
        setBarang((prev) => {
          let next = prev
          for (const row of keranjangDetail) {
            next = transferKloterGudangKeDisplay(
              next,
              row.item.id,
              row.kloter.id,
              row.qtyNum
            )
          }
          return next
        })
      }

      if (typeof setRiwayat === 'function') {
        try {
          const dataRiwayat = await getRiwayat()
          if (Array.isArray(dataRiwayat)) {
            setRiwayat(dataRiwayat)
          }
        } catch {
        }
      }

      setSuccess(
        res?.message ||
          `${keranjangDetail.length} barang (total ${totalQtyKeranjang} pcs) berhasil dipindahkan dari Gudang ke Display.`
      )
      setKeranjang([])
      setCatatan('')
      await muatDataBarang()
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Gagal memproses pergerakan barang.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Pergerakan Barang
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Pindahkan satu atau beberapa barang sekaligus dari gudang ke rak display.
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
            <h2 className="text-lg font-semibold text-gray-800">
              Pilih Barang
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Menampilkan {barangTersediaGudang.length.toLocaleString('id-ID')} barang yang memiliki stok di gudang. Klik barang untuk menambah ke daftar.
            </p>
          </div>

          <div className="p-5">
            <div className="space-y-2.5">
              <div className="relative">
                <Search
                  size={19}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <label htmlFor="cari-barang-pergerakan" className="sr-only">
                  Cari nama barang atau SKU
                </label>
                <input
                  id="cari-barang-pergerakan"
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
                  <label htmlFor="filter-brand-pergerakan" className="sr-only">
                    Filter brand
                  </label>
                  <input
                    id="filter-brand-pergerakan"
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
                  <label htmlFor="filter-varian-pergerakan" className="sr-only">
                    Filter varian
                  </label>
                  <input
                    id="filter-varian-pergerakan"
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
                      : 'Belum ada barang dengan stok gudang tersedia.'}
                  </p>
                </div>
              ) : (
                paginatedBarang.map((item) => {
                  const nama = item.nama || item.namaBarang || item.name || 'Tanpa nama'
                  const sku = item.sku || '-'
                  const qtyDiDaftar = qtyDiKeranjangByBarang.get(String(item.id)) || 0
                  const sudahDiDaftar = qtyDiDaftar > 0

                  return (
                    <button
                      key={item.id}
                      id={`pilih-barang-${item.id}`}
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
                              alt={nama}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-gray-800">
                              {nama}
                            </p>
                            {item.varian && (
                              <span className="rounded bg-[#8A7CD9]/15 px-1.5 py-0.5 text-[11px] font-medium text-[#5B528D]">
                                {item.varian}
                              </span>
                            )}
                          </div>

                          <p className="mt-0.5 text-xs text-gray-500 tabular-nums">
                            SKU: {sku} • Brand: {item.brand || '-'} • Gudang: {hitungStokGudangItem(item).toLocaleString('id-ID')}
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
                  Daftar Pergerakan ke Display
                </h2>
                <p className="mt-0.5 text-xs text-gray-500 tabular-nums">
                  {keranjangDetail.length === 0
                    ? 'Pilih barang di sebelah kiri untuk mulai.'
                    : `${keranjangDetail.length} barang • total ${totalQtyKeranjang.toLocaleString('id-ID')} pcs`}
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
                  Gudang
                </span>
                <ArrowRight size={20} className="text-[#5B528D]" />
                <span className="rounded-lg bg-[#EDEAFF] px-4 py-1.5 text-[#5B528D]">
                  Display
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="tanggal-pengisian-pergerakan"
                    className="mb-1.5 block text-xs font-semibold text-gray-700"
                  >
                    Tanggal Pengisian
                  </label>
                  <div className="relative">
                    <CalendarDays
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      id="tanggal-pengisian-pergerakan"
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
                    htmlFor="catatan-pergerakan"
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
                      id="catatan-pergerakan"
                      type="text"
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      placeholder="Contoh: Restock rak pagi"
                      className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20"
                    />
                  </div>
                </div>
              </div>

              {keranjangDetail.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center">
                  <Package size={40} className="mx-auto text-gray-300" />
                  <p className="mt-3 text-sm font-medium text-gray-600">
                    Daftar pergerakan masih kosong
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    Klik satu atau beberapa barang di sebelah kiri — tiap klik akan menambah jumlah secara otomatis.
                  </p>
                </div>
              ) : (
                <div className="max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
                  {keranjangDetail.map((row) => (
                    <div
                      key={row.item.id}
                      className={`rounded-lg border p-3 space-y-2 ${
                        row.isExpired || row.qtyInvalid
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
                          <p className="text-[11px] text-slate-500">
                            SKU: {row.item.sku || '-'} • Display saat ini: {row.stokDisplay}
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

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Pilih kloter ${row.item.nama}`}
                          value={row.kloterIdAktif}
                          onChange={(e) => ubahKloterBaris(row.item.id, e.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/20"
                        >
                          {row.kloterList.map((k) => (
                            <option key={k.id} value={String(k.id)}>
                              Kloter {k.nomor} — Exp. {k.tanggalKadaluarsa ? formatBulanTahun(k.tanggalKadaluarsa) : 'Belum diisi'} (Gudang: {k.stokGudang})
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => geserQtyBaris(row.item.id, -1, row.stokGudang)}
                            disabled={row.qtyNum <= 1}
                            aria-label={`Kurangi jumlah ${row.item.nama}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <Minus size={13} />
                          </button>

                          <input
                            type="number"
                            min="1"
                            max={row.stokGudang}
                            aria-label={`Jumlah pindah ${row.item.nama}`}
                            value={row.qty}
                            onChange={(e) => ubahQtyBaris(row.item.id, e.target.value)}
                            className="h-8 w-16 rounded-lg border border-slate-300 bg-white px-2 text-center text-sm font-semibold text-slate-800 tabular-nums focus:border-[#8A7CD9] focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]/20"
                          />

                          <button
                            type="button"
                            onClick={() => geserQtyBaris(row.item.id, 1, row.stokGudang)}
                            disabled={row.qtyNum >= row.stokGudang}
                            aria-label={`Tambah jumlah ${row.item.nama}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <Plus size={13} />
                          </button>

                          <span className="ml-1 text-[11px] text-slate-500 tabular-nums">
                            / {row.stokGudang}
                          </span>
                        </div>
                      </div>

                      {row.isExpired && (
                        <p className="text-[11px] font-medium text-rose-700">
                          Kloter {row.kloter.nomor} sudah kedaluwarsa ({formatBulanTahun(row.kloter.tanggalKadaluarsa)}) dan tidak dapat dipindahkan ke display.
                        </p>
                      )}
                      {!row.isExpired && row.qtyInvalid && (
                        <p className="text-[11px] font-medium text-rose-700">
                          Jumlah harus antara 1 sampai {row.stokGudang}.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || keranjangDetail.length === 0 || adaBarisBermasalah}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5B528D] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#4a4275] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Menyimpan pergerakan...</span>
                  </>
                ) : keranjangDetail.length > 0 ? (
                  <span className="tabular-nums">
                    Simpan Pergerakan ({keranjangDetail.length} Barang • {totalQtyKeranjang.toLocaleString('id-ID')} pcs)
                  </span>
                ) : (
                  'Simpan Pergerakan Barang'
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
      <ImportPergerakanModal
        isOpen={modalImportOpen}
        onClose={() => setModalImportOpen(false)}
        onSuccess={async (resData) => {
          setSuccess(
            `Import Excel "${resData.nama_file}" berhasil: ${resData.jumlah_sku} SKU (${resData.jumlah_kloter} kloter FIFO), total +${Number(resData.total_qty || 0).toLocaleString('id-ID')} pcs dipindahkan ke display.`
          )
          await muatDataBarang()
          if (typeof setRiwayat === 'function') {
            try {
              const dataRiwayat = await getRiwayat()
              if (Array.isArray(dataRiwayat)) setRiwayat(dataRiwayat)
            } catch {
            }
          }
        }}
      />
    </div>
  )
}
