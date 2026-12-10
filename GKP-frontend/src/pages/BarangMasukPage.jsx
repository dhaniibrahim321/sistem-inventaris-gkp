import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  Search,
  Package,
  Warehouse,
  Store,
  ArrowRight,
  CalendarDays,
  FileText,
  CheckCircle2,
  Layers,
  Loader2,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react'

import { Button } from '../components/common'
import ImportBarangMasukModal from '../components/ImportBarangMasukModal'
import { cocokPencarian } from '../utils/brandHelpers'
import {
  buatEntriRiwayat,
  tambahRiwayat,
} from '../services/riwayatService'
import {
  tambahKloterBarang,
  setStokKloter,
} from '../services/barangService'
import {
  getStokView,
  nomorKloterBerikutnya,
  urutkanKloterAktif,
} from '../utils/kloterHelpers'
import {
  bulanKeAkhirBulanISO,
  formatBulanTahun,
  keBulanInput,
  todayISOString,
} from '../utils/dateHelpers'
import { simpanBarangMasuk } from '../services/barangMasukService'
import * as stokService from '../services/stokService'

const SUMBER_MASUK_MANUAL = ['PO Supplier', 'Retur dari Customer', 'Retur dari Cabang', 'Lainnya']

const LIST_PAGE_SIZE = 30

function cocokFilterTeks(nilaiField, kataKunci) {
  const q = String(kataKunci || '').trim().toLowerCase()
  if (!q) return true
  const teks = String(nilaiField || '').toLowerCase()
  return q.split(/\s+/).every((kata) => teks.includes(kata))
}

const inputClass =
  'w-full rounded-lg border bg-white py-2.5 text-sm outline-none transition ' +
  'focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20 ' +
  'disabled:bg-gray-50 disabled:cursor-not-allowed'

function FieldError({ children }) {
  if (!children) return null
  return <p className="mt-1 text-sm text-red-600">{children}</p>
}

export default function BarangMasukPage({
  barang = [],
  setBarang,
  setRiwayat,
  refreshData,
}) {
  const [dbBarang, setDbBarang] = useState(null)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [modalImportOpen, setModalImportOpen] = useState(false)
  const [barangCache, setBarangCache] = useState({})
  const filterParamsRef = useRef({})

  const location = useLocation()
  const barangIdAwal = location.state?.barangId ?? null

  const [search, setSearch] = useState('')
  const [brandFilter, setBrandFilter] = useState('')
  const [varianFilter, setVarianFilter] = useState('')
  const [listPage, setListPage] = useState(1)
  const [selectedId, setSelectedId] = useState(barangIdAwal)

  const mapItemBarang = useCallback(
    (b) => ({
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
      kloter: urutkanKloterAktif(
        (b.kloter || []).map((k) => ({
          id: k.id_kloter,
          nomor: String(k.nama_kloter || '').replace(/[^0-9]/g, '') || k.nama_kloter || 1,
          namaKloter: k.nama_kloter,
          tanggalKadaluarsa: k.tanggal_kedaluwarsa,
          stokGudang: Number(k.stok_gudang || 0),
          stokDisplay: Number(k.stok_display || 0),
          jumlahAwal: Number(k.jumlah_awal || (k.stok_gudang + k.stok_display) || 0),
          sisaHari: k.sisa_hari,
        }))
      ),
    }),
    []
  )

  const muatDataBarang = useCallback(
    async (paramsOverride = null) => {
      setLoading(true)
      try {
        const params = paramsOverride ?? filterParamsRef.current ?? {}
        const res = await stokService.getDaftarStok({
          ...params,
          limit: stokService.STOK_RENDER_LIMIT,
        })
        if (res?.data && Array.isArray(res.data)) {
          const mapped = res.data.map(mapItemBarang)
          if (
            barangIdAwal &&
            !mapped.some((item) => String(item.id) === String(barangIdAwal))
          ) {
            try {
              const detail = await stokService.getDetailStokBarang(barangIdAwal)
              if (detail) {
                mapped.unshift(mapItemBarang(detail))
              }
            } catch {
              mapped.splice(0, 0)
            }
          }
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
    },
    [barangIdAwal, mapItemBarang]
  )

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

  useEffect(() => {
    if (barangIdAwal && !selectedId && barangAktif.length > 0) {
      const match = barangAktif.find((item) => item.id === barangIdAwal)
      if (match) setSelectedId(match.id)
    }
  }, [barangIdAwal, barangAktif, selectedId])

  const selectedItem =
    barangAktif.find((item) => item.id === selectedId) ||
    (selectedId != null ? barangCache[String(selectedId)] : null) ||
    null

  const [jumlah, setJumlah] = useState('')
  const [sumberMasuk, setSumberMasuk] = useState('PO Supplier')
  const [tanggalKadaluarsa, setTanggalKadaluarsa] = useState('')
  const [tanggalMasuk, setTanggalMasuk] = useState(todayISOString())
  const [catatan, setCatatan] = useState('')

  // Opsi Kloter Masuk: 'baru', 'ada' (tambah ke kloter yang sudah ada), atau 'kurangi'
  const [modeKloter, setModeKloter] = useState('baru')
  const [idKloterTerpilih, setIdKloterTerpilih] = useState('')

  const [errors, setErrors] = useState({})
  const [successMessage, setSuccessMessage] = useState('')

  const kloterBerikutnya = selectedItem
    ? nomorKloterBerikutnya(selectedItem)
    : 1

  const stokView = selectedItem
    ? getStokView(selectedItem, 'all')
    : { gudang: 0, display: 0, total: 0 }

  const satuan = selectedItem?.satuan || 'pcs'

  const filteredItems = useMemo(() => {
    return barangAktif.filter(
      (item) =>
        cocokPencarian(item, search) &&
        cocokFilterTeks(item.brand, brandFilter) &&
        cocokFilterTeks(item.varian, varianFilter)
    )
  }, [barangAktif, search, brandFilter, varianFilter])

  const totalListPages = Math.max(1, Math.ceil(filteredItems.length / LIST_PAGE_SIZE))
  const safeListPage = Math.min(listPage, totalListPages)
  const paginatedItems = useMemo(() => {
    const start = (safeListPage - 1) * LIST_PAGE_SIZE
    return filteredItems.slice(start, start + LIST_PAGE_SIZE)
  }, [filteredItems, safeListPage])

  const todayIso = todayISOString()

  useEffect(() => {
    if (selectedId === null) return
    document
      .getElementById(`pilih-barang-${selectedId}`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [selectedId])

  function resetForm() {
    setJumlah('')
    setSumberMasuk('PO Supplier')
    setTanggalKadaluarsa('')
    setTanggalMasuk(todayISOString())
    setCatatan('')
    setModeKloter('baru')
    setIdKloterTerpilih('')
    setErrors({})
  }

  function handleSelectItem(item) {
    setSelectedId(item.id)
    setSuccessMessage('')
    resetForm()
  }

  function validate() {
    const errs = {}

    if (!selectedItem) {
      errs.barang = 'Pilih barang terlebih dahulu.'
    }

    if (!jumlah || Number(jumlah) <= 0) {
      errs.jumlah = 'Jumlah barang harus lebih dari 0.'
    }

    if ((modeKloter === 'ada' || modeKloter === 'kurangi') && !idKloterTerpilih) {
      errs.kloter =
        modeKloter === 'kurangi'
          ? 'Pilih kloter yang ingin dikurangi stoknya.'
          : 'Pilih kloter yang ingin ditambahkan stoknya.'
    }

    if (modeKloter === 'kurangi' && selectedItem && idKloterTerpilih && jumlah) {
      const jumlahNum = Number(jumlah)
      const kloterTarget = (selectedItem.kloter || []).find(
        (k) => String(k.id) === String(idKloterTerpilih)
      )
      if (!Number.isInteger(jumlahNum) || jumlahNum <= 0) {
        errs.jumlah = 'Jumlah pengurangan harus berupa bilangan bulat lebih dari 0.'
      } else if (kloterTarget && jumlahNum > Number(kloterTarget.stokGudang || 0)) {
        errs.jumlah = `Jumlah pengurangan (${jumlahNum}) melebihi stok gudang Kloter ${kloterTarget.nomor} (${kloterTarget.stokGudang} ${satuan}).`
      }
    }

    const expDateCek = bulanKeAkhirBulanISO(tanggalKadaluarsa)
    if (modeKloter === 'baru' && !expDateCek) {
      errs.tanggalKadaluarsa = 'Bulan & tahun kedaluwarsa wajib dipilih.'
    }

    if (!tanggalMasuk) {
      errs.tanggalMasuk = 'Tanggal masuk wajib diisi.'
    }

    if (
      modeKloter === 'baru' &&
      expDateCek &&
      tanggalMasuk &&
      expDateCek <= tanggalMasuk
    ) {
      errs.tanggalKadaluarsa =
        'Bulan kedaluwarsa harus setelah tanggal masuk.'
    }

    return errs
  }

  async function handleSubmit(e) {
    e.preventDefault()

    const errs = validate()

    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      setSuccessMessage('')
      return
    }

    const jumlahMasuk = Number(jumlah)
    setSubmitting(true)
    setErrors({})
    setSuccessMessage('')

    const isKloterKurangi = modeKloter === 'kurangi' && Boolean(idKloterTerpilih)
    const isKloterAda = modeKloter === 'ada' && Boolean(idKloterTerpilih)
    const kloterAdaObj = (isKloterAda || isKloterKurangi)
      ? (selectedItem.kloter || []).find(
          (k) => String(k.id) === String(idKloterTerpilih)
        )
      : null

    const expDate = (isKloterAda || isKloterKurangi) && kloterAdaObj?.tanggalKadaluarsa
      ? kloterAdaObj.tanggalKadaluarsa
      : bulanKeAkhirBulanISO(tanggalKadaluarsa)

    try {
      if (isKloterKurangi && kloterAdaObj) {
        const stokGudangBaru = Math.max(0, Number(kloterAdaObj.stokGudang || 0) - jumlahMasuk)
        const stokDisplayTetap = Number(kloterAdaObj.stokDisplay || 0)
        const catatanTrim = catatan.trim()

        await stokService.sesuaikanStokKloter(idKloterTerpilih, {
          stok_gudang: stokGudangBaru,
          stok_display: stokDisplayTetap,
          catatan: catatanTrim || 'Pengurangan stok kloter (koreksi pencatatan barang masuk)',
        })

        if (typeof setBarang === 'function') {
          setBarang((prev) =>
            setStokKloter(prev, Number(selectedItem.id), idKloterTerpilih, {
              stokGudang: stokGudangBaru,
              stokDisplay: stokDisplayTetap,
            })
          )
        }

        if (typeof setRiwayat === 'function') {
          const namaLog = selectedItem.varian
            ? `${selectedItem.nama} (${selectedItem.varian})`
            : selectedItem.nama
          setRiwayat((prev) =>
            tambahRiwayat(
              prev,
              buatEntriRiwayat({
                jenis: 'stok',
                sku: selectedItem.sku,
                nama: namaLog,
                tanggalTransaksi: tanggalMasuk,
                jumlah: jumlahMasuk,
                kloter: kloterAdaObj.nomor,
                keterangan:
                  `Pengurangan stok Kloter ${kloterAdaObj.nomor} (-${jumlahMasuk} ${satuan}): ` +
                  `Gudang ${kloterAdaObj.stokGudang} → ${stokGudangBaru}.` +
                  (catatanTrim ? ` Catatan: ${catatanTrim}` : ''),
              })
            )
          )
        }

        setSuccessMessage(
          `${jumlahMasuk} ${satuan} "${selectedItem.nama}" (Kloter ${kloterAdaObj.nomor}) berhasil dikurangi dari stok gudang.`
        )

        resetForm()
        await muatDataBarang()
        return
      }

      const catatanFinal = [
        sumberMasuk ? `Sumber: ${sumberMasuk}` : '',
        catatan.trim(),
      ]
        .filter(Boolean)
        .join(' — ')

      const payload = {
        id_barang: selectedItem.id,
        jumlah: jumlahMasuk,
        tanggal_masuk: tanggalMasuk,
        ...(isKloterAda
          ? { id_kloter: Number(idKloterTerpilih) }
          : { tanggal_kedaluwarsa: expDate }),
        catatan: catatanFinal || undefined,
      }
      const res = await simpanBarangMasuk(payload)

      const kloterNomor = isKloterAda
        ? kloterAdaObj?.nomor || idKloterTerpilih
        : res?.data?.nama_kloter
        ? String(res.data.nama_kloter).replace(/[^0-9]/g, '') || kloterBerikutnya
        : kloterBerikutnya

      if (typeof setBarang === 'function') {
        if (!isKloterAda) {
          const kloterBaru = {
            id: res?.data?.id_kloter || Date.now(),
            nomor: kloterNomor,
            jumlah: jumlahMasuk,
            jumlahAwal: jumlahMasuk,
            stokGudang: jumlahMasuk,
            stokDisplay: 0,
            tanggalMasuk,
            tanggalKadaluarsa: expDate,
            catatan,
          }
          setBarang((prev) =>
            tambahKloterBarang(prev, selectedItem.id, kloterBaru)
          )
        }
      }

      const catatanTrim = catatan.trim()
      if (typeof setRiwayat === 'function') {
        const namaLog = selectedItem.varian
          ? `${selectedItem.nama} (${selectedItem.varian})`
          : selectedItem.nama
        setRiwayat((prev) =>
          tambahRiwayat(
            prev,
            buatEntriRiwayat({
              jenis: 'masuk',
              sku: selectedItem.sku,
              nama: namaLog,
              tanggalTransaksi: tanggalMasuk,
              jumlah: jumlahMasuk,
              kloter: kloterNomor,
              keterangan:
                `Barang masuk +${jumlahMasuk} ${satuan} (${
                  isKloterAda ? `Penambahan ke Kloter ${kloterNomor}` : `Kloter ${kloterNomor}`
                }). ` +
                `Tanggal masuk: ${tanggalMasuk}. ` +
                `Kedaluwarsa: ${formatBulanTahun(expDate)}. ` +
                `Stok gudang ${stokView.gudang} → ${
                  stokView.gudang + jumlahMasuk
                }.` +
                (catatanTrim ? ` Catatan: ${catatanTrim}` : ''),
            })
          )
        )
      }

      setSuccessMessage(
        `${jumlahMasuk} ${satuan} "${selectedItem.nama}" (${
          isKloterAda ? `Penambahan ke Kloter ${kloterNomor}` : `Kloter Baru ${kloterNomor}`
        }) berhasil ditambahkan ke stok gudang.`
      )

      resetForm()
      await muatDataBarang()
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        'Gagal menyimpan pencatatan barang masuk.'
      setErrors({ submit: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Pencatatan Barang
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Catat barang yang masuk ke gudang per kloter.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            onClick={() => setModalImportOpen(true)}
          >
            <FileSpreadsheet size={16} className="mr-1.5" />
            Import Excel
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section
          aria-label="Pilih barang"
          className="rounded-xl border border-gray-200 bg-white shadow-sm"
        >
          <div className="border-b border-gray-200 px-5 py-4">
            <h2 className="text-lg font-semibold text-gray-800">
              Pilih Barang
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Pilih barang yang masuk ke gudang.
            </p>
          </div>

          <div className="p-5">
            <div className="space-y-2.5">
              <div className="relative">
                <Search
                  size={19}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <label htmlFor="search-barang-masuk" className="sr-only">
                  Cari nama barang atau SKU
                </label>

                <input
                  id="search-barang-masuk"
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setListPage(1)
                  }}
                  placeholder="Cari nama barang atau SKU..."
                  className={`${inputClass} border-gray-300 pl-10 pr-4`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <label htmlFor="filter-brand-masuk" className="sr-only">
                    Filter brand
                  </label>
                  <input
                    id="filter-brand-masuk"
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
                  <label htmlFor="filter-varian-masuk" className="sr-only">
                    Filter varian
                  </label>
                  <input
                    id="filter-varian-masuk"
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

            <div className="mt-4 max-h-[500px] space-y-3 overflow-y-auto">
              {loading ? (
                <div className="flex flex-col items-center justify-center p-8 text-center text-gray-500">
                  <Loader2 size={32} className="animate-spin text-[#8A7CD9]" />
                  <p className="mt-3 text-sm">Memuat data barang...</p>
                </div>
              ) : barangAktif.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center">
                  <Package size={40} className="mx-auto text-gray-300" />

                  <p className="mt-3 text-sm text-gray-500">
                    Belum ada data barang. Tambahkan barang terlebih dahulu
                    melalui halaman Kelola Data Barang.
                  </p>
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center">
                  <Package size={40} className="mx-auto text-gray-300" />

                  <p className="mt-3 text-sm text-gray-500">
                    Barang tidak ditemukan.
                  </p>
                </div>
              ) : (
                paginatedItems.map((item) => {
                  const isSelected = selectedId === item.id

                  return (
                    <button
                      key={item.id}
                      id={`pilih-barang-${item.id}`}
                      type="button"
                      onClick={() => handleSelectItem(item)}
                      className={`w-full rounded-lg border p-4 text-left transition ${
                        isSelected
                          ? 'border-[#8A7CD9] bg-[#EDEAFF]'
                          : 'border-gray-200 bg-white hover:border-[#C2B6FE] hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        {item.gambar && (
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100">
                            <img
                              src={item.gambar}
                              alt={item.nama}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-semibold text-gray-800">
                              {item.nama || 'Tanpa nama'}
                            </p>
                            {item.varian && (
                              <span className="rounded bg-[#8A7CD9]/15 px-1.5 py-0.5 text-[11px] font-medium text-[#5B528D]">
                                {item.varian}
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-xs text-gray-500">
                            SKU: {item.sku || '-'} • Brand: {item.brand || '-'}
                          </p>
                        </div>

                        {isSelected && (
                          <CheckCircle2
                            size={22}
                            className="shrink-0 text-[#5B528D]"
                          />
                        )}
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            {filteredItems.length > LIST_PAGE_SIZE && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-slate-600">
                <span className="tabular-nums">
                  {((safeListPage - 1) * LIST_PAGE_SIZE + 1).toLocaleString('id-ID')}–
                  {Math.min(safeListPage * LIST_PAGE_SIZE, filteredItems.length).toLocaleString('id-ID')} dari{' '}
                  {filteredItems.length.toLocaleString('id-ID')} barang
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
        </section>

        <section
          aria-label="Transaksi barang masuk"
          className="space-y-6"
        >
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-200 px-5 py-4">
              <h2 className="text-lg font-semibold text-gray-800">
                Transaksi Barang Masuk
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Informasi stok barang yang dipilih.
              </p>
            </div>

            <div className="p-5">
              {!selectedItem ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center">
                  <Package size={45} className="mx-auto text-gray-300" />

                  <p className="mt-3 font-medium text-gray-600">
                    Belum ada barang yang dipilih
                  </p>

                  <p className="mt-1 text-sm text-gray-400">
                    Pilih barang dari daftar di sebelah kiri.
                  </p>

                  {errors.barang && (
                    <p className="mt-3 text-sm text-red-600">
                      {errors.barang}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-4 rounded-lg bg-gray-50 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate font-semibold text-gray-800">
                            {selectedItem.nama}
                          </p>
                          {selectedItem.varian && (
                            <span className="rounded bg-[#8A7CD9]/15 px-2 py-0.5 text-[11px] font-medium text-[#5B528D]">
                              {selectedItem.varian}
                            </span>
                          )}
                        </div>

                        <p className="mt-0.5 text-xs text-gray-500">
                          SKU: {selectedItem.sku || '-'} • Brand:{' '}
                          {selectedItem.brand || '-'}
                        </p>
                      </div>

                      <span className="shrink-0 rounded-md bg-[#EDEAFF] px-2.5 py-1 text-xs font-semibold text-[#5B528D]">
                        Satuan: {satuan}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-3 border-t border-gray-200 pt-3">
                      <div className="rounded-lg bg-white p-3 text-center shadow-sm">
                        <div className="flex items-center justify-center gap-1.5 text-gray-500">
                          <Warehouse size={16} />
                          <span className="text-xs">Gudang</span>
                        </div>

                        <p className="mt-1 text-lg font-bold text-gray-800">
                          {stokView.gudang}
                        </p>

                        <p className="text-[11px] text-gray-400">{satuan}</p>
                      </div>

                      <div className="rounded-lg bg-white p-3 text-center shadow-sm">
                        <div className="flex items-center justify-center gap-1.5 text-gray-500">
                          <Store size={16} />
                          <span className="text-xs">Display</span>
                        </div>

                        <p className="mt-1 text-lg font-bold text-gray-800">
                          {stokView.display}
                        </p>

                        <p className="text-[11px] text-gray-400">{satuan}</p>
                      </div>

                      <div className="rounded-lg bg-white p-3 text-center shadow-sm">
                        <div className="flex items-center justify-center gap-1.5 text-gray-500">
                          <Package size={16} />
                          <span className="text-xs">Total</span>
                        </div>

                        <p className="mt-1 text-lg font-bold text-[#5B528D]">
                          {stokView.total}
                        </p>

                        <p className="text-[11px] text-gray-400">{satuan}</p>
                      </div>
                    </div>
                  </div>

                  <div className="my-5 flex items-center justify-center gap-3 text-sm font-medium text-gray-500">
                    <span className="rounded-lg bg-gray-100 px-4 py-2">
                      Barang Masuk
                    </span>

                    <ArrowRight size={22} className="text-[#5B528D]" />

                    <span className="rounded-lg bg-[#EDEAFF] px-4 py-2 text-[#5B528D]">
                      Gudang
                    </span>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-4">
                    {/* OPSI KLOTER: BUAT BARU ATAU TAMBAH KE KLOTER YANG SUDAH ADA */}
                    {selectedItem?.kloter?.length > 0 ? (
                      <div className="space-y-2.5 rounded-lg border border-[#C2B6FE] bg-[#EDEAFF]/40 p-3.5">
                        <label className="block text-xs font-semibold text-[#5B528D]">
                          Pilihan Kloter Masuk:
                        </label>
                        <div className="flex flex-wrap gap-4 text-sm">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="modeKloter"
                              value="baru"
                              checked={modeKloter === 'baru'}
                              onChange={() => {
                                setModeKloter('baru')
                                setIdKloterTerpilih('')
                              }}
                              className="text-[#8A7CD9] focus:ring-[#8A7CD9]"
                            />
                            <span className="font-medium text-slate-800">
                              Buat Kloter Baru (Kloter {kloterBerikutnya})
                            </span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="modeKloter"
                              value="ada"
                              checked={modeKloter === 'ada'}
                              onChange={() => {
                                setModeKloter('ada')
                                if (selectedItem?.kloter?.length > 0) {
                                  const pertama = selectedItem.kloter[0]
                                  setIdKloterTerpilih(String(pertama.id))
                                  if (pertama.tanggalKadaluarsa) {
                                    setTanggalKadaluarsa(keBulanInput(pertama.tanggalKadaluarsa))
                                  } else {
                                    setTanggalKadaluarsa('')
                                  }
                                }
                              }}
                              className="text-[#8A7CD9] focus:ring-[#8A7CD9]"
                            />
                            <span className="font-medium text-slate-800">
                              Tambah ke Kloter yang Sudah Ada
                            </span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="modeKloter"
                              value="kurangi"
                              checked={modeKloter === 'kurangi'}
                              onChange={() => {
                                setModeKloter('kurangi')
                                if (selectedItem?.kloter?.length > 0) {
                                  const pertama = selectedItem.kloter[0]
                                  setIdKloterTerpilih(String(pertama.id))
                                  if (pertama.tanggalKadaluarsa) {
                                    setTanggalKadaluarsa(keBulanInput(pertama.tanggalKadaluarsa))
                                  } else {
                                    setTanggalKadaluarsa('')
                                  }
                                }
                              }}
                              className="text-[#8A7CD9] focus:ring-[#8A7CD9]"
                            />
                            <span className="font-medium text-slate-800">
                              Kurangi ke Kloter yang Sudah Ada
                            </span>
                          </label>
                        </div>

                        {(modeKloter === 'ada' || modeKloter === 'kurangi') && (
                          <div className="pt-2">
                            <label className="block text-xs text-slate-600 mb-1">
                              {modeKloter === 'kurangi'
                                ? 'Pilih Kloter yang ingin dikurangi stoknya:'
                                : 'Pilih Kloter yang ingin ditambahkan stoknya:'}
                            </label>
                            <select
                              value={idKloterTerpilih}
                              onChange={(e) => {
                                const val = e.target.value
                                setIdKloterTerpilih(val)
                                const k = selectedItem.kloter.find(
                                  (itemK) => String(itemK.id) === val
                                )
                                if (k?.tanggalKadaluarsa) {
                                  setTanggalKadaluarsa(keBulanInput(k.tanggalKadaluarsa))
                                } else {
                                  setTanggalKadaluarsa('')
                                }
                              }}
                              className={`${inputClass} px-3 py-2 border-slate-300`}
                            >
                              {selectedItem.kloter.map((k) => (
                                <option key={k.id} value={String(k.id)}>
                                  Kloter {k.nomor} — Stok Gudang: {k.stokGudang} {satuan} — Exp: {k.tanggalKadaluarsa ? formatBulanTahun(k.tanggalKadaluarsa) : 'ED belum diisi'}
                                </option>
                              ))}
                            </select>
                            {errors.kloter && (
                              <FieldError>{errors.kloter}</FieldError>
                            )}
                            <p className="mt-1 text-xs text-[#5B528D]">
                              {modeKloter === 'kurangi'
                                ? '* Stok gudang pada kloter yang dipilih akan dikurangi sesuai jumlah yang diinput (berguna jika sebelumnya kelebihan input barang masuk).'
                                : '* Stok yang diinput akan ditambahkan ke kloter yang dipilih (berguna jika sebelumnya input barang kurang).'}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-start gap-3 rounded-lg border border-[#C2B6FE] bg-[#EDEAFF]/60 px-4 py-3">
                        <Layers
                          size={18}
                          className="mt-0.5 shrink-0 text-[#5B528D]"
                        />
                        <div>
                          <p className="text-sm font-semibold text-[#5B528D]">
                            Kloter {kloterBerikutnya}
                          </p>
                          <p className="mt-0.5 text-xs text-gray-500">
                            Setiap pencatatan barang masuk akan membuat kloter
                            baru.
                          </p>
                        </div>
                      </div>
                    )}

                    {modeKloter !== 'kurangi' && (
                      <div>
                        <label
                          htmlFor="sumber-masuk-manual"
                          className="mb-2 block text-sm font-medium text-gray-700"
                        >
                          Sumber Barang Masuk
                        </label>
                        <select
                          id="sumber-masuk-manual"
                          value={sumberMasuk}
                          onChange={(e) => setSumberMasuk(e.target.value)}
                          className={`${inputClass} border-gray-300 px-4`}
                        >
                          {SUMBER_MASUK_MANUAL.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="jumlah-masuk"
                        className="mb-2 block text-sm font-medium text-gray-700"
                      >
                        {modeKloter === 'kurangi'
                          ? 'Jumlah Pengurangan Stok Gudang'
                          : 'Jumlah Barang ke Gudang'}
                      </label>

                      <input
                        id="jumlah-masuk"
                        type="number"
                        min="1"
                        value={jumlah}
                        onChange={(e) => setJumlah(e.target.value)}
                        placeholder="Masukkan jumlah barang"
                        className={`${inputClass} px-4 ${
                          errors.jumlah ? 'border-red-400' : 'border-gray-300'
                        }`}
                      />
                      <FieldError>{errors.jumlah}</FieldError>
                    </div>

                    <div>
                      <label
                        htmlFor="tanggal-kedaluwarsa"
                        className="mb-2 block text-sm font-medium text-gray-700"
                      >
                        Bulan &amp; Tahun Kedaluwarsa {modeKloter !== 'baru' ? '(Mengikuti Kloter)' : ''}
                      </label>

                      <div className="relative">
                        <CalendarDays
                          size={18}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                        />

                        <input
                          id="tanggal-kedaluwarsa"
                          type="month"
                          value={tanggalKadaluarsa}
                          disabled={modeKloter !== 'baru'}
                          onChange={(e) =>
                            setTanggalKadaluarsa(e.target.value)
                          }
                          className={`${inputClass} pl-10 pr-4 ${
                            errors.tanggalKadaluarsa
                              ? 'border-red-400'
                              : 'border-gray-300'
                          } ${modeKloter !== 'baru' ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''}`}
                        />
                      </div>
                      <FieldError>{errors.tanggalKadaluarsa}</FieldError>
                    </div>

                    <div>
                      <label
                        htmlFor="tanggal-masuk"
                        className="mb-2 block text-sm font-medium text-gray-700"
                      >
                        Tanggal Masuk Barang
                      </label>

                      <div className="relative">
                        <CalendarDays
                          size={18}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                        />

                        <input
                          id="tanggal-masuk"
                          type="date"
                          max={todayIso}
                          value={tanggalMasuk}
                          onChange={(e) => setTanggalMasuk(e.target.value)}
                          className={`${inputClass} pl-10 pr-4 ${
                            errors.tanggalMasuk
                              ? 'border-red-400'
                              : 'border-gray-300'
                          }`}
                        />
                      </div>
                      <FieldError>{errors.tanggalMasuk}</FieldError>
                    </div>

                    <div>
                      <label
                        htmlFor="catatan-masuk"
                        className="mb-2 block text-sm font-medium text-gray-700"
                      >
                        Catatan
                      </label>

                      <div className="relative">
                        <FileText
                          size={18}
                          className="absolute left-3 top-3 text-gray-400"
                        />

                        <textarea
                          id="catatan-masuk"
                          rows="3"
                          value={catatan}
                          onChange={(e) => setCatatan(e.target.value)}
                          placeholder="Contoh: Nama supplier, nomor faktur, kondisi barang, atau catatan lainnya."
                          className={`${inputClass} resize-none border-gray-300 pl-10 pr-4`}
                        />
                      </div>
                    </div>

                    {errors.submit && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                        {errors.submit}
                      </div>
                    )}

                    {successMessage && (
                      <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                        <CheckCircle2 size={20} className="shrink-0" />
                        <span>{successMessage}</span>
                      </div>
                    )}
                    
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5B528D] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#4a4275] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={18} className="animate-spin" />
                          <span>Menyimpan...</span>
                        </>
                      ) : modeKloter === 'kurangi' ? (
                        'Simpan Pengurangan Stok'
                      ) : (
                        'Simpan Pencatatan Barang'
                      )}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </section>
      </div>

      <ImportBarangMasukModal
        isOpen={modalImportOpen}
        onClose={() => setModalImportOpen(false)}
        existingBarang={barangAktif}
        onSuccess={async () => {
          await muatDataBarang()
          if (typeof refreshData === 'function') {
            await refreshData()
          }
        }}
      />
    </div>
  )
}
