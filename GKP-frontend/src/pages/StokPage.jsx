import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import * as stokService from '../services/stokService'
import { Pencil, Minus, Trash2 } from 'lucide-react'

import { Badge, Table } from '../components/common'
import {
  KadaluarsaCell,
  KadaluarsaKloterCell,
} from '../components/stok/KadaluarsaCell'
import StokFilters from '../components/stok/StokFilters'
import StokModals, { BannerKloterFokus } from '../components/stok/StokModals'
import {
  PRESET_KEDALUWARSA,
  ROW_CLASS,
  SELECT_CLASS,
  STOK_MODES,
  STOK_VIEW_META,
  cocokPresetKedaluwarsa,
  getStokMode,
  hitungStatus,
  hitungStatusLokasi,
  loadStokSettings,
  mapDaftarStokResponse,
  urutanSisaHari,
} from '../components/stok/stokViewUtils'

import {
  setStokKloter,
  kurangiStokDisplayKloter,
  hapusKloterBarang,
} from '../services/barangService'
import { buatEntriRiwayat, tambahRiwayat } from '../services/riwayatService'
import { formatTanggal, sisaHari } from '../utils/dateHelpers'
import { BATAS_KEDALUWARSA_HARI } from '../utils/stokHelpers'
import {
  SEMUA_KLOTER,
  getKloterList,
  getStokView,
  kloterDefault,
} from '../utils/kloterHelpers'

const TOMBOL_AKSI_CLASS =
  'rounded-lg border p-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed'

const STATUS_BADGE = {
  Tersedia: <Badge variant="success">Tersedia</Badge>,
  Menipis: <Badge variant="warning">Menipis</Badge>,
  Habis: <Badge variant="danger">Habis</Badge>,
}

<<<<<<< HEAD
const rowClass = {
  Tersedia: '',
  Menipis: 'bg-amber-50/60',
  Habis: 'bg-rose-50/60',
}

const selectClass =
  'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 ' +
  'focus:outline-none focus:ring-2 focus:ring-[#8A7CD9] focus:border-[#8A7CD9]'

function hitungStatus(view, stokMinimum) {
  const tersedia = view.gudang + view.display
  if (tersedia === 0) return 'Habis'
  if (tersedia <= stokMinimum) return 'Menipis'
  return 'Tersedia'
}

function KadaluarsaCell({ tanggal, kloterNomor }) {
  if (!tanggal) return <span className="text-slate-300">-</span>

  const sisa = sisaHari(tanggal)
  let warna = 'text-slate-700'
  let keterangan = null

  if (sisa !== null && sisa <= 0) {
    warna = 'text-rose-600 font-semibold'
    keterangan = 'Kedaluwarsa'
  } else if (sisa !== null && sisa <= BATAS_KEDALUWARSA_HARI) {
    warna = 'text-amber-700 font-medium'
    keterangan = `${sisa} hari lagi`
  } else if (sisa !== null) {
    keterangan = `${sisa} hari lagi`
  }

  return (
    <div>
      {kloterNomor && (
        <span className="inline-block mb-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#8A7CD9]/15 text-[#5B528D]">
          Kloter {kloterNomor}
        </span>
      )}
      <p className={warna}>{formatTanggal(tanggal)}</p>
      {keterangan && (
        <p className="text-[11px] text-slate-400">{keterangan}</p>
      )}
    </div>
  )
}

=======
>>>>>>> 890e6e5 (feat(stok): tambah submenu Stok Barang (Gudang, Display, Kedaluwarsa))
export default function StokBarangPage({
  barang = [],
  setBarang,
  setRiwayat,
}) {
  const location = useLocation()
  const mode = getStokMode(location.pathname)
  const viewMeta = STOK_VIEW_META[mode]
  const settings = useMemo(() => loadStokSettings(), [])

  const batasGudang = Number(settings.stokKritisGudang ?? 5)
  const batasDisplay = Number(settings.stokKritisDisplay ?? 3)
  const batasMendesak = Number(
    settings.kadaluarsaMendesakHari ?? BATAS_KEDALUWARSA_HARI
  )

  const [dbBarang, setDbBarang] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const muatDataStok = useCallback(async ({ withLoading = true } = {}) => {
    try {
<<<<<<< HEAD
      setLoading(true)
      const res = await stokService.getDaftarStok({ limit: 200 })
=======
      if (withLoading) setLoading(true)
      const res = await stokService.getDaftarStok({ limit: 5000 })
>>>>>>> 890e6e5 (feat(stok): tambah submenu Stok Barang (Gudang, Display, Kedaluwarsa))
      if (res && Array.isArray(res.data)) {
        setDbBarang(mapDaftarStokResponse(res.data))
      }
    } catch (err) {
      console.warn('Gagal memuat daftar stok dari backend:', err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    muatDataStok({ withLoading: false })
  }, [muatDataStok])

  const barangAktif = useMemo(() => dbBarang ?? barang, [dbBarang, barang])

  // Dashboard (Mendekati Kedaluwarsa) membawa { barangId, kloterId } lewat
  // navigasi: barang & kloter itu langsung disorot supaya bisa diedit atau
  // dihapus, baik data tersedia langsung maupun setelah muatDataStok selesai.
  const [dismissedFokusKey, setDismissedFokusKey] = useState(null)
  const [searchState, setSearchState] = useState({ key: null, value: '' })
  const [pilihanKloter, setPilihanKloter] = useState({})

  const stateBarangId = location.state?.barangId
  const stateKloterId = location.state?.kloterId

  const itemFokus = useMemo(() => {
    if (!stateBarangId || !stateKloterId || dismissedFokusKey === location.key) {
      return null
    }
    return (
      barangAktif.find((item) => String(item.id) === String(stateBarangId)) ||
      null
    )
  }, [barangAktif, stateBarangId, stateKloterId, dismissedFokusKey, location.key])

  const kloterFokus = useMemo(() => {
    if (!itemFokus) return null
    return (
      getKloterList(itemFokus).find(
        (k) => String(k.id) === String(stateKloterId)
      ) || null
    )
  }, [itemFokus, stateKloterId])

  const fokus = useMemo(
    () =>
      itemFokus && kloterFokus
        ? { barangId: itemFokus.id, kloterId: kloterFokus.id }
        : null,
    [itemFokus, kloterFokus]
  )

  const search =
    searchState.key === location.key
      ? searchState.value
      : itemFokus && kloterFokus
        ? String(itemFokus.sku || '')
        : ''

  const setSearch = (value) =>
    setSearchState({ key: location.key, value })

  // State filter per sub-tampilan
  const [bulanKedaluwarsa, setBulanKedaluwarsa] = useState('')
  const [statusGudangFilter, setStatusGudangFilter] = useState('semua')
  const [statusDisplayFilter, setStatusDisplayFilter] = useState('semua')
  const [presetEd, setPresetEd] = useState('semua')

  // Modal: { type: 'edit' | 'kurangi' | 'hapus', itemId, kloterId }
  const [modal, setModal] = useState(null)
  const [stokGudang, setStokGudang] = useState('')
  const [stokDisplay, setStokDisplay] = useState('')
  const [jumlahKurang, setJumlahKurang] = useState('')
  const [catatan, setCatatan] = useState('')
  const [error, setError] = useState('')

  /* =========================================
     DATA TABEL (RINGKASAN / GUDANG / DISPLAY)
  ========================================== */

<<<<<<< HEAD
  const rows = useMemo(() => {
    const keyword = search.toLowerCase().trim()

    const list = barangAktif
      .filter((item) => {
        if (!keyword) return true
        return (
          String(item.sku || '').toLowerCase().includes(keyword) ||
          String(item.nama || '').toLowerCase().includes(keyword) ||
          String(item.varian || '').toLowerCase().includes(keyword) ||
          String(item.brand || '').toLowerCase().includes(keyword)
        )
      })
=======
  const searchedItemRows = useMemo(() => {
    return barangAktif
      .filter((item) => cocokPencarian(item, search))
>>>>>>> 890e6e5 (feat(stok): tambah submenu Stok Barang (Gudang, Display, Kedaluwarsa))
      .map((item) => {
        const defaultKey =
          fokus && String(fokus.barangId) === String(item.id)
            ? String(fokus.kloterId)
            : SEMUA_KLOTER
        const key = pilihanKloter[item.id] ?? defaultKey
        const view = getStokView(item, key)
        const kloterList = getKloterList(item)
        const stokMinimum = Number(item.stokMinimum ?? 0)

        return {
          ...item,
          kloterList,
          kloterKey: view.kloter ? key : SEMUA_KLOTER,
          view,
          status: hitungStatus(view, stokMinimum),
          statusGudang: hitungStatusLokasi(view.gudang, batasGudang),
          statusDisplay: hitungStatusLokasi(view.display, batasDisplay),
        }
      })
  }, [barangAktif, search, pilihanKloter, fokus, batasGudang, batasDisplay])

  const statusCounts = useMemo(() => {
    const field =
      mode === STOK_MODES.GUDANG ? 'statusGudang' : 'statusDisplay'
    const counts = {
      semua: searchedItemRows.length,
      Tersedia: 0,
      Menipis: 0,
      Habis: 0,
    }
    searchedItemRows.forEach((row) => {
      if (counts[row[field]] !== undefined) {
        counts[row[field]] += 1
      }
    })
    return counts
  }, [searchedItemRows, mode])

  const itemRows = useMemo(() => {
    if (mode === STOK_MODES.GUDANG) {
      if (statusGudangFilter === 'semua') return searchedItemRows
      return searchedItemRows.filter(
        (row) => row.statusGudang === statusGudangFilter
      )
    }

    if (mode === STOK_MODES.DISPLAY) {
      if (statusDisplayFilter === 'semua') return searchedItemRows
      return searchedItemRows.filter(
        (row) => row.statusDisplay === statusDisplayFilter
      )
    }

    const filtered = searchedItemRows.filter((row) => {
      if (bulanKedaluwarsa === '') return true
      const bulan = Number(bulanKedaluwarsa)
      if (!Number.isFinite(bulan) || bulan < 0) return true
      const sisa = sisaHari(row.view.kadaluarsa)
      if (sisa === null) return false
      const maxHari = bulan === 0 ? 0 : bulan * 30
      return sisa <= maxHari
    })

    if (bulanKedaluwarsa !== '') {
      return [...filtered].sort((a, b) => {
        const sa = sisaHari(a.view.kadaluarsa) ?? 99999
        const sb = sisaHari(b.view.kadaluarsa) ?? 99999
        return sa - sb
      })
    }

    return filtered
  }, [
    mode,
    searchedItemRows,
    statusGudangFilter,
    statusDisplayFilter,
    bulanKedaluwarsa,
  ])

  /* =========================================
     DATA TABEL KHUSUS KEDALUWARSA (PER KLOTER)
  ========================================== */

  const searchedKloterRows = useMemo(() => {
    const daftar = []

    barangAktif
      .filter((item) => cocokPencarian(item, search))
      .forEach((item) => {
        getKloterList(item).forEach((kloter) => {
          if (kloter.stokGudang + kloter.stokDisplay <= 0) return

          daftar.push({
            id: `${item.id}-${kloter.id}`,
            itemId: item.id,
            kloterId: kloter.id,
            item,
            kloter,
            sku: item.sku,
            nama: item.nama,
            varian: item.varian,
            brand: item.brand,
            namaKloter: kloter.namaKloter || `Kloter ${kloter.nomor}`,
            tanggalKadaluarsa: kloter.tanggalKadaluarsa,
            sisa: sisaHari(kloter.tanggalKadaluarsa),
            stokGudang: kloter.stokGudang,
            stokDisplay: kloter.stokDisplay,
          })
        })
      })

    daftar.sort((a, b) => {
      const sa = urutanSisaHari(a.tanggalKadaluarsa)
      const sb = urutanSisaHari(b.tanggalKadaluarsa)
      if (sa !== sb) return sa - sb

      if (a.tanggalKadaluarsa && b.tanggalKadaluarsa) {
        const cmpTgl = String(a.tanggalKadaluarsa).localeCompare(
          String(b.tanggalKadaluarsa)
        )
        if (cmpTgl !== 0) return cmpTgl
      }

      const cmpNama = String(a.nama || '').localeCompare(
        String(b.nama || ''),
        'id'
      )
      if (cmpNama !== 0) return cmpNama
      return Number(a.kloter.nomor || 0) - Number(b.kloter.nomor || 0)
    })

    return daftar
  }, [barangAktif, search])

  const presetCounts = useMemo(() => {
    const counts = {}
    PRESET_KEDALUWARSA.forEach((preset) => {
      counts[preset.id] = searchedKloterRows.filter((row) =>
        cocokPresetKedaluwarsa(row.tanggalKadaluarsa, preset.id)
      ).length
    })
    return counts
  }, [searchedKloterRows])

  const kedaluwarsaRows = useMemo(() => {
    return searchedKloterRows.filter((row) =>
      cocokPresetKedaluwarsa(row.tanggalKadaluarsa, presetEd)
    )
  }, [searchedKloterRows, presetEd])

  /* =========================================
     MODAL
  ========================================== */

  const modalItem = modal
    ? barangAktif.find((item) => String(item.id) === String(modal.itemId)) ||
      null
    : null
  const modalKloterList = getKloterList(modalItem)
  const modalKloter =
    modalKloterList.find((k) => String(k.id) === String(modal?.kloterId)) ||
    null

  function isiFormDariKloter(kloter) {
    setStokGudang(kloter ? String(kloter.stokGudang) : '')
    setStokDisplay(kloter ? String(kloter.stokDisplay) : '')
<<<<<<< HEAD
=======
    setTanggalKedaluwarsa(
      kloter?.tanggalKadaluarsa
        ? String(kloter.tanggalKadaluarsa).slice(0, 10)
        : ''
    )
>>>>>>> 890e6e5 (feat(stok): tambah submenu Stok Barang (Gudang, Display, Kedaluwarsa))
    setJumlahKurang('')
    setError('')
  }

  function bukaModalUntuk(type, itemId, kloter) {
    setModal({ type, itemId, kloterId: String(kloter.id) })
    isiFormDariKloter(kloter)
    setCatatan('')
  }

  function bukaModal(type, row) {
    const list = row.kloterList
    if (list.length === 0) return

    let awal = row.view.kloter
    if (!awal) {
      if (type === 'kurangi') {
        awal =
          [...list]
            .filter((k) => k.stokDisplay > 0)
            .sort((a, b) =>
              String(a.tanggalKadaluarsa || '9999').localeCompare(
                String(b.tanggalKadaluarsa || '9999')
              )
            )[0] ?? kloterDefault(list)
      } else {
        awal = kloterDefault(list)
      }
    }

    bukaModalUntuk(type, row.id, awal)
  }

  function tutupModal() {
    setModal(null)
    setError('')
  }

  function gantiKloterModal(kloterId) {
    const kloter = modalKloterList.find((k) => String(k.id) === kloterId)
    setModal((prev) => ({ ...prev, kloterId }))
    isiFormDariKloter(kloter)
  }

  /* =========================================
     SIMPAN EDIT / KURANGI / HAPUS
  ========================================== */

  async function simpanEdit() {
    if (!modalItem || !modalKloter || submitting) return

    const gudang = Number(stokGudang)
    const display = Number(stokDisplay)

    if (
      stokGudang === '' ||
      stokDisplay === '' ||
      !Number.isInteger(gudang) ||
      !Number.isInteger(display) ||
      gudang < 0 ||
      display < 0
    ) {
      setError('Stok gudang dan display harus berupa bilangan bulat 0 atau lebih.')
      return
    }

    if (modalKloter.jumlahAwal && gudang + display > modalKloter.jumlahAwal) {
      setError(
        `Gudang + display (${gudang + display}) tidak boleh melebihi jumlah masuk awal Kloter ${modalKloter.nomor} (${modalKloter.jumlahAwal}).`
      )
      return
    }

    const gudangLama = modalKloter.stokGudang
    const displayLama = modalKloter.stokDisplay

    setSubmitting(true)
    try {
      await stokService.sesuaikanStokKloter(modalKloter.id, {
        stok_gudang: gudang,
        stok_display: display,
        catatan: catatan.trim() || undefined,
      })
      await muatDataStok()
    } catch (apiErr) {
      if (apiErr.response?.data?.message) {
        setError(apiErr.response.data.message)
        setSubmitting(false)
        return
      }
      console.warn('Backend sesuaikan stok error, fallback lokal:', apiErr.message)
    } finally {
      setSubmitting(false)
    }

    if (setBarang) {
      setBarang((prev) =>
        setStokKloter(prev, modalItem.id, modalKloter.id, {
          stokGudang: gudang,
          stokDisplay: display,
        })
      )
    }

    if (setRiwayat && (gudang !== gudangLama || display !== displayLama)) {
      const namaLog = modalItem.varian
        ? `${modalItem.nama} (${modalItem.varian})`
        : modalItem.nama
      setRiwayat((prev) =>
        tambahRiwayat(
          prev,
          buatEntriRiwayat({
            jenis: 'stok',
            sku: modalItem.sku,
            nama: namaLog,
            kloter: modalKloter.nomor,
            keterangan:
              `Stok Kloter ${modalKloter.nomor} disesuaikan manual. ` +
              `Gudang ${gudangLama} → ${gudang}, ` +
              `Display ${displayLama} → ${display}.`,
          })
        )
      )
    }

    tutupModal()
  }

  async function simpanKurangi() {
    if (!modalItem || !modalKloter || submitting) return

    const jumlah = Number(jumlahKurang)

    if (!jumlahKurang || !Number.isInteger(jumlah) || jumlah <= 0) {
      setError('Jumlah yang dikurangi harus bilangan bulat lebih dari 0.')
      return
    }

    if (jumlah > modalKloter.stokDisplay) {
      setError(
        `Jumlah melebihi stok display Kloter ${modalKloter.nomor} (${modalKloter.stokDisplay}).`
      )
      return
    }

    const displayBaru = modalKloter.stokDisplay - jumlah
    const satuan = modalItem.satuan || 'pcs'
    const catatanTrim = catatan.trim()

    setSubmitting(true)
    try {
      await stokService.kurangiStokDisplay(modalKloter.id, {
        jumlah,
        catatan: catatanTrim || undefined,
      })
      await muatDataStok()
    } catch (apiErr) {
      if (apiErr.response?.data?.message) {
        setError(apiErr.response.data.message)
        setSubmitting(false)
        return
      }
      console.warn('Backend kurangi stok error, fallback lokal:', apiErr.message)
    } finally {
      setSubmitting(false)
    }

    if (setBarang) {
      setBarang((prev) =>
        kurangiStokDisplayKloter(prev, modalItem.id, modalKloter.id, jumlah)
      )
    }

    if (setRiwayat) {
      const namaLog = modalItem.varian
        ? `${modalItem.nama} (${modalItem.varian})`
        : modalItem.nama
      setRiwayat((prev) =>
        tambahRiwayat(
          prev,
          buatEntriRiwayat({
            jenis: 'stok',
            sku: modalItem.sku,
            nama: namaLog,
            kloter: modalKloter.nomor,
            keterangan:
              `Stok Kloter ${modalKloter.nomor} dikurangi -${jumlah} ${satuan}. ` +
              `Display ${modalKloter.stokDisplay} → ${displayBaru}. ` +
              (catatanTrim ? `Catatan: ${catatanTrim}` : ''),
          })
        )
      )
    }

    tutupModal()
  }

  function simpanHapus() {
    if (!modalItem || !modalKloter) return

    const kloter = modalKloter
    const item = modalItem

    if (typeof setBarang === 'function') {
      setBarang((prev) => hapusKloterBarang(prev, item.id, kloter.id))
    }
    setDbBarang((prev) =>
      Array.isArray(prev) ? hapusKloterBarang(prev, item.id, kloter.id) : prev
    )

    setPilihanKloter((prev) => ({ ...prev, [item.id]: SEMUA_KLOTER }))

    if (
      fokus &&
      String(fokus.barangId) === String(item.id) &&
      String(fokus.kloterId) === String(kloter.id)
    ) {
      setDismissedFokusKey(location.key)
    }

    if (setRiwayat) {
      const sisa = sisaHari(kloter.tanggalKadaluarsa)
      const status =
        sisa === null
          ? ''
          : sisa <= 0
            ? ' (sudah kedaluwarsa)'
            : ` (${sisa} hari lagi kedaluwarsa)`

      setRiwayat((prev) =>
        tambahRiwayat(
          prev,
          buatEntriRiwayat({
            jenis: 'stok',
            sku: item.sku,
            nama: item.nama,
            kloter: kloter.nomor,
            keterangan:
              `Kloter ${kloter.nomor} dihapus dari Stok Barang. ` +
              `Tanggal kedaluwarsa: ${formatTanggal(kloter.tanggalKadaluarsa)}${status}. ` +
              `Stok yang ikut terhapus: Gudang ${kloter.stokGudang}, Display ${kloter.stokDisplay}.`,
          })
        )
      )
    }

    tutupModal()
  }

  /* =========================================
     KOLOM TABEL SESUAI TAMPILAN AKTIF
  ========================================== */

  const identitasColumns = [
    { key: 'sku', label: 'SKU' },
    {
      key: 'nama',
      label: 'Nama Barang',
      render: (_, row) => (
        <p className="font-medium text-slate-800">{row.nama}</p>
      ),
    },
    {
      key: 'varian',
      label: 'Varian',
      render: (value) =>
        value ? (
          <Badge variant="purple">{value}</Badge>
        ) : (
          <span className="text-slate-400 text-xs">-</span>
        ),
    },
    {
      key: 'brand',
      label: 'Brand',
      render: (value) => <Badge variant="default">{value || '-'}</Badge>,
    },
<<<<<<< HEAD
    {
      key: 'kloter',
      label: 'Kloter',
      render: (_, row) =>
        row.kloterList.length === 0 ? (
          <span className="text-xs text-slate-400">Belum ada kloter</span>
        ) : (
          <select
            value={row.kloterKey}
            onChange={(e) =>
              setPilihanKloter((prev) => ({
                ...prev,
                [row.id]: e.target.value,
              }))
            }
            aria-label={`Pilih kloter ${row.nama}`}
            className={selectClass}
          >
            <option value={SEMUA_KLOTER}>Semua kloter</option>
            {row.kloterList.map((k) => (
              <option key={k.id} value={String(k.id)}>
                Kloter {k.nomor}
              </option>
            ))}
          </select>
        ),
    },
    {
      key: 'kadaluarsa',
      label: 'Kedaluwarsa',
      render: (_, row) => {
        const kloterNomor = row.view.kloter
          ? row.view.kloter.nomor
          : row.kloterList.find((k) => k.tanggalKadaluarsa === row.view.kadaluarsa)?.nomor ||
            (row.kloterList[0]?.nomor ?? null)
        return (
          <KadaluarsaCell
            tanggal={row.view.kadaluarsa}
            kloterNomor={kloterNomor}
          />
        )
      },
    },
    {
      key: 'stokGudang',
      label: 'Stok Gudang',
      render: (_, row) => row.view.gudang,
    },
    {
      key: 'stokDisplay',
      label: 'Stok Display',
      render: (_, row) => row.view.display,
    },
    {
      key: 'total',
      label: 'Total',
      render: (_, row) => (
        <span className="font-semibold text-slate-800">{row.view.total}</span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (_, row) => statusBadge[row.status],
    },
    {
      key: 'aksi',
      label: 'Aksi',
      render: (_, row) => {
        const tanpaKloter = row.kloterList.length === 0
        const tombol =
          'rounded-lg border p-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed'
=======
  ]
>>>>>>> 890e6e5 (feat(stok): tambah submenu Stok Barang (Gudang, Display, Kedaluwarsa))

  const kloterSelectColumn = {
    key: 'kloter',
    label: 'Kloter',
    render: (_, row) =>
      row.kloterList.length === 0 ? (
        <span className="text-xs text-slate-400">Belum ada kloter</span>
      ) : (
        <select
          value={row.kloterKey}
          onChange={(e) =>
            setPilihanKloter((prev) => ({
              ...prev,
              [row.id]: e.target.value,
            }))
          }
          aria-label={`Pilih kloter ${row.nama}`}
          className={SELECT_CLASS}
        >
          <option value={SEMUA_KLOTER}>Semua kloter</option>
          {row.kloterList.map((k) => (
            <option key={k.id} value={String(k.id)}>
              Kloter {k.nomor}
            </option>
          ))}
        </select>
      ),
  }

  const kadaluarsaViewColumn = {
    key: 'kadaluarsa',
    label: 'Kedaluwarsa',
    render: (_, row) => {
      const kloterNomor = row.view.kloter
        ? row.view.kloter.nomor
        : row.kloterList.find(
            (k) => k.tanggalKadaluarsa === row.view.kadaluarsa
          )?.nomor || (row.kloterList[0]?.nomor ?? null)
      return (
        <KadaluarsaCell
          tanggal={row.view.kadaluarsa}
          kloterNomor={kloterNomor}
          punyaKloter={row.kloterList.length > 0}
        />
      )
    },
  }

  let columns
  if (mode === STOK_MODES.GUDANG) {
    columns = [
      ...identitasColumns,
      kloterSelectColumn,
      kadaluarsaViewColumn,
      {
        key: 'stokGudang',
        label: 'Stok Gudang',
        render: (_, row) => (
          <span className="font-semibold text-slate-800">{row.view.gudang}</span>
        ),
      },
      {
        key: 'status',
        label: 'Status',
        render: (_, row) => STATUS_BADGE[row.statusGudang],
      },
      {
        key: 'aksi',
        label: 'Aksi',
        render: (_, row) => {
          const tanpaKloter = row.kloterList.length === 0
          return (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => bukaModal('edit', row)}
                disabled={tanpaKloter}
                title={tanpaKloter ? 'Belum ada kloter' : 'Edit stok & ED'}
                aria-label={`Edit stok ${row.nama}`}
                className={`${TOMBOL_AKSI_CLASS} border-slate-200 text-slate-600 hover:bg-slate-50`}
              >
                <Pencil size={15} />
              </button>

              <button
                type="button"
                onClick={() => bukaModal('hapus', row)}
                disabled={tanpaKloter}
                title={tanpaKloter ? 'Belum ada kloter' : 'Hapus kloter'}
                aria-label={`Hapus kloter ${row.nama}`}
                className={`${TOMBOL_AKSI_CLASS} border-red-200 text-red-600 hover:bg-red-50`}
              >
                <Trash2 size={15} />
              </button>
            </div>
          )
        },
      },
    ]
  } else if (mode === STOK_MODES.DISPLAY) {
    columns = [
      ...identitasColumns,
      kloterSelectColumn,
      kadaluarsaViewColumn,
      {
        key: 'stokDisplay',
        label: 'Stok Display',
        render: (_, row) => (
          <div>
            <span className="font-semibold text-slate-800">
              {row.view.display}
            </span>
            <p className="text-[11px] text-slate-400">
              Gudang: {row.view.gudang}
            </p>
          </div>
        ),
      },
      {
        key: 'status',
        label: 'Status Display',
        render: (_, row) => STATUS_BADGE[row.statusDisplay],
      },
      {
        key: 'aksi',
        label: 'Aksi',
        render: (_, row) => {
          const tanpaKloter = row.kloterList.length === 0
          return (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => bukaModal('edit', row)}
                disabled={tanpaKloter}
                title={tanpaKloter ? 'Belum ada kloter' : 'Edit stok & ED'}
                aria-label={`Edit stok ${row.nama}`}
                className={`${TOMBOL_AKSI_CLASS} border-slate-200 text-slate-600 hover:bg-slate-50`}
              >
                <Pencil size={15} />
              </button>

              <button
                type="button"
                onClick={() => bukaModal('kurangi', row)}
                disabled={tanpaKloter}
                title={tanpaKloter ? 'Belum ada kloter' : 'Kurangi stok display'}
                aria-label={`Kurangi stok ${row.nama}`}
                className={`${TOMBOL_AKSI_CLASS} border-rose-200 text-rose-600 hover:bg-rose-50`}
              >
                <Minus size={15} />
              </button>
            </div>
          )
        },
      },
    ]
  } else if (mode === STOK_MODES.KEDALUWARSA) {
    columns = [
      ...identitasColumns,
      {
        key: 'namaKloter',
        label: 'Nama Kloter',
        render: (value) => (
          <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-[#8A7CD9]/15 text-[#5B528D]">
            {value}
          </span>
        ),
      },
      {
        key: 'tanggalKadaluarsa',
        label: 'Tanggal Kedaluwarsa',
        render: (value) => (
          <KadaluarsaKloterCell
            tanggal={value}
            batasMendesak={batasMendesak}
          />
        ),
      },
      {
        key: 'stokGudang',
        label: 'Stok Gudang',
      },
      {
        key: 'stokDisplay',
        label: 'Stok Display',
      },
      {
        key: 'aksi',
        label: 'Aksi',
        render: (_, row) => (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => bukaModalUntuk('edit', row.item.id, row.kloter)}
              title="Edit tanggal kedaluwarsa & stok kloter"
              aria-label={`Edit ${row.nama} ${row.namaKloter}`}
              className={`${TOMBOL_AKSI_CLASS} border-slate-200 text-slate-600 hover:bg-slate-50`}
            >
              <Pencil size={15} />
            </button>

            <button
              type="button"
              onClick={() => bukaModalUntuk('hapus', row.item.id, row.kloter)}
              title="Hapus kloter"
              aria-label={`Hapus ${row.nama} ${row.namaKloter}`}
              className={`${TOMBOL_AKSI_CLASS} border-red-200 text-red-600 hover:bg-red-50`}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ),
      },
    ]
  } else {
    columns = [
      ...identitasColumns,
      kloterSelectColumn,
      kadaluarsaViewColumn,
      {
        key: 'stokGudang',
        label: 'Stok Gudang',
        render: (_, row) => row.view.gudang,
      },
      {
        key: 'stokDisplay',
        label: 'Stok Display',
        render: (_, row) => row.view.display,
      },
      {
        key: 'total',
        label: 'Total',
        render: (_, row) => (
          <span className="font-semibold text-slate-800">{row.view.total}</span>
        ),
      },
      {
        key: 'status',
        label: 'Status',
        render: (_, row) => STATUS_BADGE[row.status],
      },
      {
        key: 'aksi',
        label: 'Aksi',
        render: (_, row) => {
          const tanpaKloter = row.kloterList.length === 0
          return (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => bukaModal('edit', row)}
                disabled={tanpaKloter}
                title={tanpaKloter ? 'Belum ada kloter' : 'Edit stok'}
                aria-label={`Edit stok ${row.nama}`}
                className={`${TOMBOL_AKSI_CLASS} border-slate-200 text-slate-600 hover:bg-slate-50`}
              >
                <Pencil size={15} />
              </button>

              <button
                type="button"
                onClick={() => bukaModal('kurangi', row)}
                disabled={tanpaKloter}
                title={tanpaKloter ? 'Belum ada kloter' : 'Kurangi stok display'}
                aria-label={`Kurangi stok ${row.nama}`}
                className={`${TOMBOL_AKSI_CLASS} border-rose-200 text-rose-600 hover:bg-rose-50`}
              >
                <Minus size={15} />
              </button>

              <button
                type="button"
                onClick={() => bukaModal('hapus', row)}
                disabled={tanpaKloter}
                title={tanpaKloter ? 'Belum ada kloter' : 'Hapus kloter'}
                aria-label={`Hapus kloter ${row.nama}`}
                className={`${TOMBOL_AKSI_CLASS} border-red-200 text-red-600 hover:bg-red-50`}
              >
                <Trash2 size={15} />
              </button>
            </div>
          )
        },
      },
    ]
  }

  const tableData =
    mode === STOK_MODES.KEDALUWARSA ? kedaluwarsaRows : itemRows

  const getRowClassName = (row) => {
    let baseClass = ''
    let isFokusRow = false

    if (mode === STOK_MODES.KEDALUWARSA) {
      if (row.sisa !== null && row.sisa <= 0) {
        baseClass = 'bg-rose-50/60'
      } else if (row.sisa !== null && row.sisa <= batasMendesak) {
        baseClass = 'bg-amber-50/60'
      }
      isFokusRow =
        !!fokus &&
        String(row.itemId) === String(fokus.barangId) &&
        String(row.kloterId) === String(fokus.kloterId)
    } else {
      const statusKey =
        mode === STOK_MODES.GUDANG
          ? row.statusGudang
          : mode === STOK_MODES.DISPLAY
            ? row.statusDisplay
            : row.status
      baseClass = ROW_CLASS[statusKey] || ''
      isFokusRow = !!fokus && String(row.id) === String(fokus.barangId)
    }

    return `${baseClass} ${
      isFokusRow
        ? 'bg-[#EDEAFF]/70 outline outline-2 -outline-offset-2 outline-[#8A7CD9]'
        : ''
    }`
  }

  /* =========================================
     RENDER
  ========================================== */

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">{viewMeta.title}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{viewMeta.subtitle}</p>
        </div>

        {viewMeta.hasHeaderActionSlot && (
          /* Area tombol aksi pojok kanan atas untuk tombol Import Penjualan pada /stok dan /stok/display */
          <div
            id="stok-header-actions"
            className="flex flex-wrap items-center gap-2.5 empty:hidden"
          />
        )}
      </header>

      {barangAktif.length === 0 && !loading ? (
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-10 text-center text-sm text-slate-400">
          Belum ada data barang. Tambahkan barang lewat halaman Kelola Data
          Barang terlebih dahulu.
        </section>
      ) : (
        <>
          <StokFilters
            mode={mode}
            search={search}
            onSearchChange={setSearch}
            bulanKedaluwarsa={bulanKedaluwarsa}
            onBulanChange={setBulanKedaluwarsa}
            statusFilter={
              mode === STOK_MODES.GUDANG
                ? statusGudangFilter
                : statusDisplayFilter
            }
            onStatusFilterChange={
              mode === STOK_MODES.GUDANG
                ? setStatusGudangFilter
                : setStatusDisplayFilter
            }
            statusCounts={statusCounts}
            batasLokasi={
              mode === STOK_MODES.GUDANG ? batasGudang : batasDisplay
            }
            presetEd={presetEd}
            onPresetEdChange={setPresetEd}
            presetCounts={presetCounts}
          />

          {itemFokus && kloterFokus && (
            <BannerKloterFokus
              item={itemFokus}
              kloter={kloterFokus}
              onEdit={() => bukaModalUntuk('edit', itemFokus.id, kloterFokus)}
              onHapus={() => bukaModalUntuk('hapus', itemFokus.id, kloterFokus)}
              onTutup={() => setDismissedFokusKey(location.key)}
            />
          )}

          <section aria-label={`Tabel ${viewMeta.title.toLowerCase()}`}>
            <Table
              columns={columns}
              data={tableData}
              rowClassName={getRowClassName}
            />
          </section>
        </>
      )}

<<<<<<< HEAD
      {/* =====================================
          MODAL EDIT
      ====================================== */}

      <Modal
        isOpen={modal?.type === 'edit' && !!modalItem}
        onClose={tutupModal}
        title="Edit Stok Kloter"
        size="sm"
      >
        {modalItem && modalKloter && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">{modalItem.nama}</p>

            <KloterSelect
              list={modalKloterList}
              value={String(modalKloter.id)}
              onChange={gantiKloterModal}
            />

            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 flex items-start gap-2">
              <Info size={14} className="mt-0.5 shrink-0" />
              <p>
                Total Kloter {modalKloter.nomor} tetap{' '}
                <strong>{modalKloter.jumlahAwal}</strong> (jumlah masuk awal).
                Gudang + display tidak boleh melebihi angka ini.
              </p>
            </div>

            <Input
              label="Stok Gudang"
              name="edit-stok-gudang"
              type="number"
              min="0"
              value={stokGudang}
              onChange={(e) => setStokGudang(e.target.value)}
            />

            <Input
              label="Stok Display"
              name="edit-stok-display"
              type="number"
              min="0"
              value={stokDisplay}
              onChange={(e) => setStokDisplay(e.target.value)}
            />

            {error && <p className="text-sm text-red-600">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={tutupModal}>
                Batal
              </Button>
              <Button onClick={simpanEdit}>Simpan</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* =====================================
          MODAL KURANGI
      ====================================== */}

      <Modal
        isOpen={modal?.type === 'kurangi' && !!modalItem}
        onClose={tutupModal}
        title="Kurangi Stok Display"
        size="sm"
      >
        {modalItem && modalKloter && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">{modalItem.nama}</p>

            <KloterSelect
              list={modalKloterList}
              value={String(modalKloter.id)}
              onChange={gantiKloterModal}
            />

            <div className="rounded-lg bg-slate-50 p-3 text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Stok display kloter ini</span>
                <strong className="text-slate-800">
                  {modalKloter.stokDisplay}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total kloter (tetap)</span>
                <strong className="text-slate-800">
                  {modalKloter.jumlahAwal}
                </strong>
              </div>
            </div>

            {modalKloter.stokDisplay === 0 ? (
              <p className="text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
                Stok display Kloter {modalKloter.nomor} kosong. Pindahkan dulu
                dari gudang lewat halaman Pergerakan Barang.
              </p>
            ) : (
              <>
                <Input
                  label="Jumlah yang Dikurangi"
                  name="jumlah-kurang"
                  type="number"
                  min="1"
                  value={jumlahKurang}
                  onChange={(e) => setJumlahKurang(e.target.value)}
                  placeholder={`Maksimal ${modalKloter.stokDisplay}`}
                />

                <Textarea
                  label="Catatan"
                  name="catatan-kurang"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Terjual, rusak, atau hilang."
                />
              </>
            )}

            {error && <p className="text-sm text-red-600">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={tutupModal}>
                Batal
              </Button>
              <Button
                variant="danger"
                onClick={simpanKurangi}
                disabled={modalKloter.stokDisplay === 0}
              >
                Kurangi Stok
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* =====================================
          MODAL HAPUS KLOTER
      ====================================== */}

      <Modal
        isOpen={modal?.type === 'hapus' && !!modalItem}
        onClose={tutupModal}
        title="Hapus Kloter"
        size="sm"
      >
        {modalItem && modalKloter && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">{modalItem.nama}</p>

            <KloterSelect
              list={modalKloterList}
              value={String(modalKloter.id)}
              onChange={gantiKloterModal}
            />

            <div className="flex items-start gap-3">
              <div className="shrink-0 w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                <AlertTriangle size={20} />
              </div>
              <p className="text-sm font-medium text-slate-800">
                Apakah benar akan menghapus Kloter {modalKloter.nomor}? Stok
                kloter ini akan ikut terhapus dari sistem.
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 p-3 text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Tanggal kedaluwarsa</span>
                <strong className="text-slate-800">
                  {formatTanggal(modalKloter.tanggalKadaluarsa)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Stok gudang</span>
                <strong className="text-slate-800">
                  {modalKloter.stokGudang}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Stok display</span>
                <strong className="text-slate-800">
                  {modalKloter.stokDisplay}
                </strong>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={tutupModal}>
                Batal
              </Button>
              <Button variant="danger" onClick={simpanHapus}>
                Hapus Kloter
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

// Pemberitahuan di atas tabel saat datang dari Dashboard (Mendekati
// Kedaluwarsa): menunjukkan kloter yang dimaksud beserta aksi cepatnya.
function BannerKloterFokus({ item, kloter, onEdit, onHapus, onTutup }) {
  const sisa = sisaHari(kloter.tanggalKadaluarsa)
  const sudahLewat = sisa !== null && sisa <= 0

  return (
    <section
      aria-label="Kloter yang perlu ditangani"
      className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 ${
        sudahLewat
          ? 'border-rose-200 bg-rose-50'
          : 'border-amber-200 bg-amber-50'
      }`}
    >
      <AlertTriangle
        size={18}
        className={sudahLewat ? 'text-rose-500' : 'text-amber-500'}
=======
      <StokModals
        modal={modal}
        modalItem={modalItem}
        modalKloter={modalKloter}
        modalKloterList={modalKloterList}
        gantiKloterModal={gantiKloterModal}
        tutupModal={tutupModal}
        stokGudang={stokGudang}
        setStokGudang={setStokGudang}
        stokDisplay={stokDisplay}
        setStokDisplay={setStokDisplay}
        tanggalKedaluwarsa={tanggalKedaluwarsa}
        setTanggalKedaluwarsa={setTanggalKedaluwarsa}
        jumlahKurang={jumlahKurang}
        setJumlahKurang={setJumlahKurang}
        catatan={catatan}
        setCatatan={setCatatan}
        error={error}
        submitting={submitting}
        simpanEdit={simpanEdit}
        simpanKurangi={simpanKurangi}
        simpanHapus={simpanHapus}
>>>>>>> 890e6e5 (feat(stok): tambah submenu Stok Barang (Gudang, Display, Kedaluwarsa))
      />
    </div>
  )
}
