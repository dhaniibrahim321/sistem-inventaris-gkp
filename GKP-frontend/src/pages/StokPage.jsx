import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import * as stokService from '../services/stokService'
import {
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Minus,
  PackageMinus,
  Pencil,
  Trash2,
  X,
} from 'lucide-react'

import { Badge, Button, Table } from '../components/common'
import ImportPenjualanModal from '../components/ImportPenjualanModal'
import { getRiwayat } from '../services/api'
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
import { getStoredUser, isAdminOrAbove } from '../services/userService'
import {
  bulanKeAkhirBulanISO,
  formatBulanTahun,
  keBulanInput,
  sisaHari,
} from '../utils/dateHelpers'
import { BATAS_KEDALUWARSA_HARI } from '../utils/stokHelpers'
import { cocokPencarian } from '../utils/brandHelpers'
import {
  SEMUA_KLOTER,
  getKloterList,
  getStokView,
  kloterDefault,
} from '../utils/kloterHelpers'
import { eksporStokExcel, hitungTotalKloterAktif } from '../utils/stokExport'

const TOMBOL_AKSI_CLASS =
  'rounded-lg border p-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed'

const STATUS_BADGE = {
  Tersedia: <Badge variant="success">Tersedia</Badge>,
  Menipis: <Badge variant="warning">Menipis</Badge>,
  Habis: <Badge variant="danger">Habis</Badge>,
}

function cocokFilterTeks(nilaiField, kataKunci) {
  const q = String(kataKunci || '').trim().toLowerCase()
  if (!q) return true
  const teks = String(nilaiField || '').toLowerCase()
  return q.split(/\s+/).every((kata) => teks.includes(kata))
}

export default function StokBarangPage({
  barang = [],
  setBarang,
  setRiwayat,
}) {
  const location = useLocation()
  const mode = getStokMode(location.pathname)
  const viewMeta = STOK_VIEW_META[mode]
  const canManageStok = isAdminOrAbove(getStoredUser()?.role)
  const settings = useMemo(() => loadStokSettings(), [])

  const batasGudang = Number(settings.stokKritisGudang ?? 5)
  const batasDisplay = Number(settings.stokKritisDisplay ?? 3)
  const batasMendesak = Number(
    settings.kadaluarsaMendesakHari ?? BATAS_KEDALUWARSA_HARI
  )

  const [dbBarang, setDbBarang] = useState(null)
  const [totalDb, setTotalDb] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [modalImportPenjualan, setModalImportPenjualan] = useState(false)
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const exportMenuRef = useRef(null)
  const filterParamsRef = useRef({})

  useEffect(() => {
    if (!exportMenuOpen) return undefined
    function handleOutsideClick(e) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setExportMenuOpen(false)
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') setExportMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [exportMenuOpen])

  const muatDataStok = useCallback(async ({ withLoading = true, paramsOverride = null } = {}) => {
    try {
      if (withLoading) setLoading(true)
      const queryParams = paramsOverride ?? filterParamsRef.current ?? {}
      const res = await stokService.getDaftarStok({
        ...queryParams,
        limit: stokService.STOK_RENDER_LIMIT,
      })
      if (res && Array.isArray(res.data)) {
        let mapped = mapDaftarStokResponse(res.data)
        const fokusId = location.state?.barangId
        if (
          fokusId &&
          !mapped.some((item) => String(item.id) === String(fokusId))
        ) {
          try {
            const detail = await stokService.getDetailStokBarang(fokusId)
            if (detail) {
              const [mappedDetail] = mapDaftarStokResponse([detail])
              if (mappedDetail) mapped = [mappedDetail, ...mapped]
            }
          } catch {
            mapped = [...mapped]
          }
        }
        setDbBarang(mapped)
        setTotalDb(Number(res.meta?.total ?? mapped.length))
      }
    } catch (err) {
      console.warn('Gagal memuat daftar stok dari backend:', err.message)
    } finally {
      setLoading(false)
    }
  }, [location.state?.barangId])

  const syncRiwayat = useCallback(async () => {
    if (typeof setRiwayat !== 'function') return
    try {
      const dataRiwayat = await getRiwayat()
      if (Array.isArray(dataRiwayat)) {
        setRiwayat(dataRiwayat)
      }
    } catch (err) {
      console.warn('Gagal menyinkronkan riwayat:', err.message)
    }
  }, [setRiwayat])

  const handleImportPenjualanSuccess = useCallback(async () => {
    await muatDataStok()
    await syncRiwayat()
  }, [muatDataStok, syncRiwayat])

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

  const [brandFilter, setBrandFilter] = useState('')
  const [varianFilter, setVarianFilter] = useState('')
  const [bulanKedaluwarsa, setBulanKedaluwarsa] = useState('')
  const [statusGudangFilter, setStatusGudangFilter] = useState('semua')
  const [statusDisplayFilter, setStatusDisplayFilter] = useState('semua')
  const [presetEd, setPresetEd] = useState('semua')

  const statusServer =
    mode === STOK_MODES.GUDANG
      ? statusGudangFilter !== 'semua'
        ? statusGudangFilter.toLowerCase()
        : ''
      : mode === STOK_MODES.DISPLAY
        ? statusDisplayFilter !== 'semua'
          ? statusDisplayFilter.toLowerCase()
          : ''
        : ''
  const lokasiServer =
    mode === STOK_MODES.GUDANG
      ? 'gudang'
      : mode === STOK_MODES.DISPLAY
        ? 'display'
        : ''
  const batasServer =
    mode === STOK_MODES.GUDANG ? batasGudang : batasDisplay
  const modeServer = mode === STOK_MODES.KEDALUWARSA ? 'kedaluwarsa' : ''

  useEffect(() => {
    const nextParams = {
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(brandFilter.trim() ? { brand: brandFilter.trim() } : {}),
      ...(varianFilter.trim() ? { varian: varianFilter.trim() } : {}),
      ...(statusServer ? { status: statusServer, lokasi: lokasiServer, batas: batasServer } : {}),
      ...(modeServer ? { mode: modeServer } : {}),
    }
    filterParamsRef.current = nextParams
    const timer = setTimeout(() => {
      muatDataStok({ withLoading: false, paramsOverride: nextParams })
    }, 250)
    return () => clearTimeout(timer)
  }, [
    search,
    brandFilter,
    varianFilter,
    statusServer,
    lokasiServer,
    batasServer,
    modeServer,
    muatDataStok,
  ])

  const [modal, setModal] = useState(null)
  const [stokGudang, setStokGudang] = useState('')
  const [stokDisplay, setStokDisplay] = useState('')
  const [tanggalKedaluwarsa, setTanggalKedaluwarsa] = useState('')
  const [jumlahKurang, setJumlahKurang] = useState('')
  const [alasanKurang, setAlasanKurang] = useState('')
  const [catatan, setCatatan] = useState('')
  const [error, setError] = useState('')
  const [selectedTarikIds, setSelectedTarikIds] = useState([])
  const [tarikModal, setTarikModal] = useState(null)
  const [catatanTarik, setCatatanTarik] = useState('')
  const [errorTarik, setErrorTarik] = useState('')
  const [pesanSukses, setPesanSukses] = useState('')

  /* =========================================
     DATA TABEL (RINGKASAN / GUDANG / DISPLAY)
  ========================================== */

  const searchedItemRows = useMemo(() => {
    return barangAktif
      .filter(
        (item) =>
          cocokPencarian(item, search) &&
          cocokFilterTeks(item.brand, brandFilter) &&
          cocokFilterTeks(item.varian, varianFilter)
      )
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
  }, [barangAktif, search, brandFilter, varianFilter, pilihanKloter, fokus, batasGudang, batasDisplay])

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
      .filter(
        (item) =>
          cocokPencarian(item, search) &&
          cocokFilterTeks(item.brand, brandFilter) &&
          cocokFilterTeks(item.varian, varianFilter)
      )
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
  }, [barangAktif, search, brandFilter, varianFilter])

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

  const selectedTarikSet = useMemo(
    () => new Set(selectedTarikIds.map(String)),
    [selectedTarikIds]
  )

  const selectedTarikRows = useMemo(
    () => kedaluwarsaRows.filter((row) => selectedTarikSet.has(String(row.kloterId))),
    [kedaluwarsaRows, selectedTarikSet]
  )

  const kloterExpiredRows = useMemo(
    () => searchedKloterRows.filter((row) => row.sisa !== null && row.sisa <= 0),
    [searchedKloterRows]
  )

  const kloterMendesakRows = useMemo(
    () => searchedKloterRows.filter((row) => row.sisa !== null && row.sisa <= 90),
    [searchedKloterRows]
  )

  const maxPilihTarik = Math.min(kedaluwarsaRows.length, 5000)
  const semuaTerpilih =
    kedaluwarsaRows.length > 0 && selectedTarikRows.length >= maxPilihTarik
  const totalGudangTerpilih = selectedTarikRows.reduce(
    (sum, r) => sum + Number(r.stokGudang || 0),
    0
  )
  const totalDisplayTerpilih = selectedTarikRows.reduce(
    (sum, r) => sum + Number(r.stokDisplay || 0),
    0
  )
  const totalPcsTerpilih = totalGudangTerpilih + totalDisplayTerpilih

  function togglePilihKloter(kloterId) {
    const key = String(kloterId)
    setSelectedTarikIds((prev) => {
      if (prev.includes(key)) {
        return prev.filter((id) => id !== key)
      }
      if (prev.length >= 5000) return prev
      return [...prev, key]
    })
  }

  function togglePilihSemuaKedaluwarsa() {
    if (semuaTerpilih) {
      setSelectedTarikIds([])
      return
    }
    setSelectedTarikIds(
      kedaluwarsaRows.slice(0, 5000).map((row) => String(row.kloterId))
    )
  }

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
    setTanggalKedaluwarsa(keBulanInput(kloter?.tanggalKadaluarsa))
    setJumlahKurang('')
    setAlasanKurang('')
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
      } else if (type === 'kurangi_gudang') {
        awal =
          [...list]
            .filter((k) => k.stokGudang > 0)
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
        tanggal_kedaluwarsa: bulanKeAkhirBulanISO(tanggalKedaluwarsa) || null,
        catatan: catatan.trim() || undefined,
      })
      await muatDataStok()
    } catch (apiErr) {
      setError(
        apiErr.response?.data?.message ||
          apiErr.message ||
          'Gagal menyesuaikan stok kloter.'
      )
      return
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
    const alasanTrim = alasanKurang.trim()
    const catatanTrim = catatan.trim()
    const catatanGabungan = [alasanTrim, catatanTrim].filter(Boolean).join(' — ')

    setSubmitting(true)
    try {
      await stokService.kurangiStokDisplay(modalKloter.id, {
        jumlah,
        catatan: catatanGabungan || undefined,
      })
      await muatDataStok()
    } catch (apiErr) {
      setError(
        apiErr.response?.data?.message ||
          apiErr.message ||
          'Gagal mengurangi stok display.'
      )
      return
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
              (catatanGabungan ? `Catatan: ${catatanGabungan}` : ''),
          })
        )
      )
    }

    tutupModal()
  }

  async function simpanKurangiGudang() {
    if (!modalItem || !modalKloter || submitting) return

    const jumlah = Number(jumlahKurang)

    if (!jumlahKurang || !Number.isInteger(jumlah) || jumlah <= 0) {
      setError('Jumlah yang dikurangi harus bilangan bulat lebih dari 0.')
      return
    }

    if (jumlah > modalKloter.stokGudang) {
      setError(
        `Jumlah melebihi stok gudang Kloter ${modalKloter.nomor} (${modalKloter.stokGudang}).`
      )
      return
    }

    const alasanTrim = alasanKurang.trim()
    if (!alasanTrim) {
      setError('Pilih alasan pengurangan stok gudang terlebih dahulu.')
      return
    }

    const gudangBaru = modalKloter.stokGudang - jumlah
    const catatanTrim = catatan.trim()
    const catatanGabungan = [alasanTrim, catatanTrim].filter(Boolean).join(' — ')

    setSubmitting(true)
    try {
      await stokService.kurangiStokGudang(modalKloter.id, {
        jumlah,
        catatan: catatanGabungan || undefined,
      })
      await muatDataStok()
      await syncRiwayat()
    } catch (apiErr) {
      setError(
        apiErr.response?.data?.message ||
          apiErr.message ||
          'Gagal mengurangi stok gudang.'
      )
      return
    } finally {
      setSubmitting(false)
    }

    if (typeof setBarang === 'function') {
      setBarang((prev) =>
        setStokKloter(prev, modalItem.id, modalKloter.id, {
          stokGudang: gudangBaru,
          stokDisplay: modalKloter.stokDisplay,
        })
      )
    }

    setPesanSukses(
      `Stok gudang ${modalItem.nama} (Kloter ${modalKloter.nomor}) dikurangi ${jumlah} pcs (${alasanTrim}).`
    )
    tutupModal()
  }

  function bukaModalTarik(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return
    setTarikModal({ rows })
    setCatatanTarik('')
    setErrorTarik('')
  }

  function tutupTarikModal() {
    if (submitting) return
    setTarikModal(null)
    setErrorTarik('')
  }

  async function simpanTarik() {
    const rows = tarikModal?.rows || []
    if (rows.length === 0 || submitting) return

    if (rows.length > 5000) {
      setErrorTarik('Maksimal 5000 kloter per sekali penarikan.')
      return
    }

    const alasanTetap = 'Kedaluwarsa'
    setSubmitting(true)
    setErrorTarik('')
    try {
      const items = rows.map((r) => ({
        id_kloter: Number(r.kloterId),
        alasan: alasanTetap,
      }))
      const res = await stokService.tarikKloter({
        items,
        alasan: alasanTetap,
        catatan: catatanTarik.trim() || undefined,
      })
      await muatDataStok()
      await syncRiwayat()

      if (typeof setBarang === 'function') {
        setBarang((prev) =>
          rows.reduce(
            (acc, row) =>
              setStokKloter(acc, row.itemId, row.kloterId, {
                stokGudang: 0,
                stokDisplay: 0,
              }),
            prev
          )
        )
      }

      const ditarikIds = new Set(rows.map((r) => String(r.kloterId)))
      setSelectedTarikIds((prev) => prev.filter((id) => !ditarikIds.has(id)))
      setTarikModal(null)
      setPesanSukses(
        res?.message ||
          `${rows.length} kloter berhasil ditarik (${alasanTetap}).`
      )
    } catch (apiErr) {
      setErrorTarik(
        apiErr.response?.data?.message ||
          apiErr.message ||
          'Gagal menarik kloter kedaluwarsa.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function simpanHapus() {
    if (!modalItem || !modalKloter || submitting) return

    const kloter = modalKloter
    const item = modalItem

    setSubmitting(true)
    try {
      await stokService.hapusKloter(kloter.id)
      await muatDataStok()
    } catch (apiErr) {
      setError(
        apiErr.response?.data?.message ||
          apiErr.message ||
          'Gagal menghapus kloter.'
      )
      return
    } finally {
      setSubmitting(false)
    }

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
              `Kedaluwarsa: ${formatBulanTahun(kloter.tanggalKadaluarsa)}${status}. ` +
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
  ]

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
                onClick={() => bukaModal('kurangi_gudang', row)}
                disabled={tanpaKloter || row.view.gudang === 0}
                title={
                  tanpaKloter
                    ? 'Belum ada kloter'
                    : row.view.gudang === 0
                      ? 'Stok gudang kosong'
                      : 'Kurangi stok gudang (retur / rusak / tester)'
                }
                aria-label={`Kurangi stok gudang ${row.nama}`}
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
      {
        key: 'pilih',
        label: (
          <input
            type="checkbox"
            checked={semuaTerpilih}
            onChange={togglePilihSemuaKedaluwarsa}
            disabled={kedaluwarsaRows.length === 0}
            aria-label="Pilih semua kloter kedaluwarsa"
            className="h-4 w-4 rounded border-slate-300 text-[#5B528D] focus:ring-[#8A7CD9] cursor-pointer"
          />
        ),
        render: (_, row) => {
          const checked = selectedTarikSet.has(String(row.kloterId))
          return (
            <input
              type="checkbox"
              checked={checked}
              onChange={() => togglePilihKloter(row.kloterId)}
              aria-label={`Pilih ${row.nama} ${row.namaKloter}`}
              className="h-4 w-4 rounded border-slate-300 text-[#5B528D] focus:ring-[#8A7CD9] cursor-pointer"
            />
          )
        },
      },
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
              onClick={() => bukaModalTarik([row])}
              title="Tarik stok kloter kedaluwarsa"
              aria-label={`Tarik ${row.nama} ${row.namaKloter}`}
              className={`${TOMBOL_AKSI_CLASS} border-amber-200 text-amber-700 hover:bg-amber-50`}
            >
              <PackageMinus size={15} />
            </button>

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

  const visibleColumns = canManageStok
    ? columns
    : columns.filter((col) => col.key !== 'aksi' && col.key !== 'pilih')

  const tableData =
    mode === STOK_MODES.KEDALUWARSA ? kedaluwarsaRows : itemRows

  const totalSemuaExport = useMemo(
    () =>
      mode === STOK_MODES.KEDALUWARSA
        ? hitungTotalKloterAktif(barangAktif)
        : Math.max(totalDb, barangAktif.length),
    [mode, barangAktif, totalDb]
  )

  function handleExportStok(scope) {
    if (exporting) return
    setExportMenuOpen(false)
    setExporting(true)
    setTimeout(async () => {
      try {
        let allBarangForExport = barangAktif
        if (scope === 'semua' && totalDb > stokService.STOK_RENDER_LIMIT) {
          const chunkedRaw = await stokService.getSemuaDaftarStokChunked(
            mode === STOK_MODES.KEDALUWARSA ? { mode: 'kedaluwarsa' } : {}
          )
          allBarangForExport = mapDaftarStokResponse(chunkedRaw)
        }
        const result = await eksporStokExcel({
          mode,
          scope,
          filteredRows: tableData,
          allBarang: allBarangForExport,
          batasGudang,
          batasDisplay,
        })
        if (result.count > 0) {
          setPesanSukses(
            `Berhasil mengekspor ${result.count.toLocaleString('id-ID')} data ke ${result.fileName}.`
          )
        }
      } catch (err) {
        alert(err.message || 'Gagal mengekspor data stok ke Excel.')
      } finally {
        setExporting(false)
      }
    }, 20)
  }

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

        <div
          id="stok-header-actions"
          className="flex flex-wrap items-center gap-2.5"
        >
          {barangAktif.length > 0 && (
            <div ref={exportMenuRef} className="relative">
              <Button
                type="button"
                variant="outlineBrand"
                disabled={exporting}
                aria-expanded={exportMenuOpen}
                aria-haspopup="menu"
                onClick={() => setExportMenuOpen((prev) => !prev)}
              >
                <Download size={16} className="mr-1.5" />
                {exporting ? 'Mengekspor...' : 'Export Excel'}
                <ChevronDown size={15} className="ml-1.5" />
              </Button>

              {exportMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg z-30"
                >
                  <button
                    type="button"
                    role="menuitem"
                    disabled={tableData.length === 0}
                    onClick={() => handleExportStok('filter')}
                    className="w-full rounded-lg px-3 py-2.5 text-left transition hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <p className="text-sm font-medium text-slate-800">
                      Export Sesuai Filter
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {tableData.length.toLocaleString('id-ID')}{' '}
                      {mode === STOK_MODES.KEDALUWARSA ? 'kloter' : 'barang'} sesuai tampilan saat ini
                    </p>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    disabled={totalSemuaExport === 0}
                    onClick={() => handleExportStok('semua')}
                    className="w-full rounded-lg px-3 py-2.5 text-left transition hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <p className="text-sm font-medium text-slate-800">
                      Export Semua Data
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {totalSemuaExport.toLocaleString('id-ID')}{' '}
                      {mode === STOK_MODES.KEDALUWARSA ? 'kloter aktif' : 'barang'} (seluruh stok tanpa filter)
                    </p>
                  </button>
                </div>
              )}
            </div>
          )}

          {canManageStok && viewMeta.hasHeaderActionSlot && (
            <Button
              type="button"
              onClick={() => setModalImportPenjualan(true)}
            >
              <FileSpreadsheet size={16} className="mr-1.5" />
              Import Penjualan
            </Button>
          )}

          {canManageStok && mode === STOK_MODES.KEDALUWARSA && (
            <Button
              type="button"
              variant="danger"
              disabled={kloterExpiredRows.length === 0}
              onClick={() => bukaModalTarik(kloterExpiredRows.slice(0, 5000))}
            >
              <PackageMinus size={16} className="mr-1.5" />
              Tarik Semua Expired ({kloterExpiredRows.length})
            </Button>
          )}
        </div>
      </header>

      {barangAktif.length === 0 &&
      !loading &&
      !search.trim() &&
      !brandFilter.trim() &&
      !varianFilter.trim() &&
      !statusServer &&
      mode !== STOK_MODES.KEDALUWARSA ? (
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
            brandFilter={brandFilter}
            onBrandFilterChange={setBrandFilter}
            varianFilter={varianFilter}
            onVarianFilterChange={setVarianFilter}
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

          {totalDb > stokService.STOK_RENDER_LIMIT && (
            <p className="text-xs text-slate-500">
              Menampilkan maksimal {stokService.STOK_RENDER_LIMIT.toLocaleString('id-ID')} dari{' '}
              {totalDb.toLocaleString('id-ID')} barang demi performa server. Gunakan pencarian atau filter untuk menemukan barang lainnya.
            </p>
          )}

          {pesanSukses && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
                <span className="truncate">{pesanSukses}</span>
              </div>
              <button
                type="button"
                onClick={() => setPesanSukses('')}
                aria-label="Tutup pesan sukses"
                className="rounded-md p-1 text-emerald-600 hover:bg-emerald-100"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {canManageStok && itemFokus && kloterFokus && (
            <BannerKloterFokus
              item={itemFokus}
              kloter={kloterFokus}
              onEdit={() => bukaModalUntuk('edit', itemFokus.id, kloterFokus)}
              onHapus={() => bukaModalUntuk('hapus', itemFokus.id, kloterFokus)}
              onTutup={() => setDismissedFokusKey(location.key)}
            />
          )}

          {canManageStok && mode === STOK_MODES.KEDALUWARSA && selectedTarikRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <div className="text-sm text-amber-950 tabular-nums">
                <strong>{selectedTarikRows.length} kloter</strong> dipilih • Total{' '}
                <strong>{totalPcsTerpilih} pcs</strong> (Gudang {totalGudangTerpilih}, Display {totalDisplayTerpilih})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedTarikIds([])}
                >
                  Batal Pilihan
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  onClick={() => bukaModalTarik(selectedTarikRows)}
                >
                  <PackageMinus size={15} className="mr-1.5" />
                  Tarik Terpilih ({selectedTarikRows.length} Kloter)
                </Button>
              </div>
            </div>
          )}

          <section aria-label={`Tabel ${viewMeta.title.toLowerCase()}`}>
            <Table
              columns={visibleColumns}
              data={tableData}
              rowClassName={getRowClassName}
            />
          </section>
        </>
      )}

      {canManageStok && (
        <>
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
            alasanKurang={alasanKurang}
            setAlasanKurang={setAlasanKurang}
            catatan={catatan}
            setCatatan={setCatatan}
            error={error}
            submitting={submitting}
            simpanEdit={simpanEdit}
            simpanKurangi={simpanKurangi}
            simpanKurangiGudang={simpanKurangiGudang}
            simpanHapus={simpanHapus}
            tarikModal={tarikModal}
            tutupTarikModal={tutupTarikModal}
            catatanTarik={catatanTarik}
            setCatatanTarik={setCatatanTarik}
            errorTarik={errorTarik}
            simpanTarik={simpanTarik}
          />

          <ImportPenjualanModal
            isOpen={modalImportPenjualan}
            onClose={() => setModalImportPenjualan(false)}
            onSuccess={handleImportPenjualanSuccess}
          />
        </>
      )}
    </div>
  )
}
