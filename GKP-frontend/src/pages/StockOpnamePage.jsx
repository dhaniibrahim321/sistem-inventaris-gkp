import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, ClipboardCheck, Info, Download, Search, X } from 'lucide-react'
import { Button, Input, Card, Badge, Table } from '../components/common'
import * as opnameService from '../services/opnameService'
import { setStokKloter } from '../services/barangService'
import { buatEntriRiwayat, tambahRiwayat } from '../services/riwayatService'
import { todayISOString } from '../utils/dateHelpers'
import { getKloterList } from '../utils/kloterHelpers'
import { cocokPencarian } from '../utils/brandHelpers'
import { downloadStyledReportExcel } from '../utils/styledExcel'

function cocokFilterTeks(nilaiField, kataKunci) {
  const cleaned = String(kataKunci ?? '').trim().toLowerCase()
  if (!cleaned) return true
  const teksField = String(nilaiField ?? '').toLowerCase()
  return cleaned
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => teksField.includes(term))
}

function getStatus(selisih) {
  if (selisih === 0) return 'sesuai'
  if (selisih < 0) return 'kurang'
  return 'lebih'
}

function hitungStokBaruOpname(gudangLama, displayLama, selisih, lokasi = 'display') {
  if (selisih < 0) {
    const kekurangan = Math.abs(selisih)
    if (lokasi === 'gudang') {
      const potongGudang = Math.min(gudangLama, kekurangan)
      const gudangBaru = gudangLama - potongGudang
      const sisaKekurangan = kekurangan - potongGudang
      const displayBaru = Math.max(0, displayLama - sisaKekurangan)
      return { stokGudang: gudangBaru, stokDisplay: displayBaru }
    }
    const potongDisplay = Math.min(displayLama, kekurangan)
    const displayBaru = displayLama - potongDisplay
    const sisaKekurangan = kekurangan - potongDisplay
    const gudangBaru = Math.max(0, gudangLama - sisaKekurangan)
    return { stokGudang: gudangBaru, stokDisplay: displayBaru }
  }
  if (selisih > 0) {
    if (lokasi === 'gudang') {
      return { stokGudang: gudangLama + selisih, stokDisplay: displayLama }
    }
    return { stokGudang: gudangLama, stokDisplay: displayLama + selisih }
  }
  return { stokGudang: gudangLama, stokDisplay: displayLama }
}

const statusBadge = {
  sesuai: <Badge variant="success">Sesuai</Badge>,
  kurang: <Badge variant="danger">Kurang</Badge>,
  lebih: <Badge variant="warning">Lebih</Badge>,
}

const rowClass = {
  kurang: 'bg-rose-50/60',
  lebih: 'bg-amber-50/60',
  sesuai: '',
}

const focusClass =
  'focus:outline-none focus:ring-2 focus:ring-[#8A7CD9] focus:border-[#8A7CD9]'

const OPSI_KETERANGAN_OPNAME = [
  'Terjual',
  'Retur Pembeli',
  'Hilang',
  'Rusak / Pecah',
  'Tester / Hadiah',
  'Salah Catat',
  'Lainnya',
]

export default function StockOpnamePage({ barang = [], setBarang, setRiwayat }) {
  const [dbBarang, setDbBarang] = useState(null)
  const [totalDb, setTotalDb] = useState(0)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorSubmit, setErrorSubmit] = useState('')
  const [barangCache, setBarangCache] = useState({})
  const filterParamsRef = useRef({})

  const [tanggal, setTanggal] = useState(todayISOString())
  const [searchSku, setSearchSku] = useState('')
  const [brandFilter, setBrandFilter] = useState('')
  const [varianFilter, setVarianFilter] = useState('')

  const muatDataOpname = useCallback(async (paramsOverride = null) => {
    try {
      setLoading(true)
      const params = paramsOverride ?? filterParamsRef.current ?? {}
      const res = await opnameService.getOpnameFormResponse({
        ...params,
        limit: opnameService.OPNAME_RENDER_LIMIT,
      })
      const data = res?.data
      if (Array.isArray(data)) {
        const mapped = data.map((b) => ({
          id: b.id_barang,
          sku: b.sku,
          nama: b.nama_barang,
          varian: b.varian || '',
          brand: b.brand || '',
          satuan: b.satuan || 'pcs',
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
            jumlahAwal: Number(k.jumlah_awal || (k.stok_gudang + k.stok_display) || 0),
          })),
        }))
        setBarangCache((prev) => {
          const next = { ...prev }
          for (const item of mapped) next[String(item.id)] = item
          return next
        })
        setDbBarang(mapped)
        setTotalDb(Number(res?.meta?.total ?? mapped.length))
      }
    } catch (err) {
      console.warn('Gagal memuat data opname dari backend:', err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const nextParams = {
      ...(searchSku.trim() ? { search: searchSku.trim() } : {}),
      ...(brandFilter.trim() ? { brand: brandFilter.trim() } : {}),
      ...(varianFilter.trim() ? { varian: varianFilter.trim() } : {}),
    }
    filterParamsRef.current = nextParams
    const timer = setTimeout(() => {
      muatDataOpname(nextParams)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchSku, brandFilter, varianFilter, muatDataOpname])

  const [pilihanKloter, setPilihanKloter] = useState({})
  const [stokFisik, setStokFisik] = useState({})

  const barangAktif = useMemo(() => {
    const base = dbBarang ?? (barang || [])
    const existingIds = new Set(base.map((item) => String(item.id)))
    const extras = []
    for (const [key, val] of Object.entries(stokFisik)) {
      if (val !== undefined && val !== '' && !existingIds.has(String(key))) {
        const cached = barangCache[String(key)]
        if (cached) {
          extras.push(cached)
          existingIds.add(String(key))
        }
      }
    }
    return extras.length > 0 ? [...base, ...extras] : base
  }, [dbBarang, barang, stokFisik, barangCache])
  // Lokasi penyesuaian saat ada selisih: { [idBarang]: 'display' | 'gudang' }
  const [lokasiPenyesuaian, setLokasiPenyesuaian] = useState({})
  // Keterangan dropdown & detail catatan opsional per barang
  const [alasanOpname, setAlasanOpname] = useState({})
  const [keteranganOpname, setKeteranganOpname] = useState({})
  const [successSummary, setSuccessSummary] = useState(null)

  function handleFisikChange(inputKey, value) {
    setSuccessSummary(null)
    setStokFisik((prev) => ({ ...prev, [inputKey]: value }))
  }

  function handleLokasiChange(inputKey, value) {
    setLokasiPenyesuaian((prev) => ({ ...prev, [inputKey]: value }))
  }

  function handleAlasanChange(inputKey, value) {
    setAlasanOpname((prev) => ({ ...prev, [inputKey]: value }))
  }

  function handleKeteranganChange(inputKey, value) {
    setKeteranganOpname((prev) => ({ ...prev, [inputKey]: value }))
  }

  /* =========================================
     BARIS TABEL
     Stok gudang & display dijumlahkan per barang (lintas kloter) sebagai
     total stok sistem. Kloter hanya dipilih apabila hasil input fisik
     memiliki selisih terhadap total stok sistem barang.
  ========================================== */

  const rows = useMemo(() => {
    return barangAktif.map((item) => {
      const kloterList = getKloterList(item, { sertakanKosongJikaSemuaHabis: true })
      const kloter =
        kloterList.find(
          (k) => String(k.id) === String(pilihanKloter[item.id])
        ) ??
        kloterList[0] ??
        null

      const inputKey = kloterList.length > 0 ? String(item.id) : null
      const rawValue = inputKey ? stokFisik[inputKey] : undefined
      const angka = rawValue === undefined || rawValue === '' ? null : Number(rawValue)
      const valid = angka !== null && Number.isInteger(angka) && angka >= 0
      const invalid = angka !== null && !valid

      const gudang =
        kloterList.length > 0
          ? kloterList.reduce((sum, k) => sum + Number(k.stokGudang || 0), 0)
          : Number(item.stokGudang || 0)
      const display =
        kloterList.length > 0
          ? kloterList.reduce((sum, k) => sum + Number(k.stokDisplay || 0), 0)
          : Number(item.stokDisplay || 0)
      const totalStok = gudang + display
      const masukAwal =
        kloterList.length > 0
          ? kloterList.reduce((sum, k) => sum + Number(k.jumlahAwal || 0), 0)
          : 0
      const satuan = item.satuan || 'pcs'
      const fisik = valid ? angka : null
      const selisih = valid ? fisik - totalStok : null
      const kloterTotal = kloter ? Number(kloter.stokGudang || 0) + Number(kloter.stokDisplay || 0) : 0
      const kloterKurangCukup = Boolean(
        valid && selisih < 0 && kloter && Math.abs(selisih) > kloterTotal
      )
      const lokasi = inputKey ? lokasiPenyesuaian[inputKey] ?? 'display' : 'display'
      const alasan = inputKey ? String(alasanOpname[inputKey] ?? '').trim() : ''
      const detail = inputKey ? String(keteranganOpname[inputKey] ?? '').trim() : ''
      const catatan = [alasan, detail].filter(Boolean).join(' — ')

      return {
        ...item,
        satuan,
        kloterList,
        kloter,
        inputKey,
        gudang,
        masukAwal,
        display,
        totalStok,
        fisik,
        selisih,
        lokasi,
        kloterKurangCukup,
        catatan,
        status: valid ? getStatus(selisih) : null,
        hasInput: valid,
        invalid,
      }
    })
  }, [barangAktif, pilihanKloter, stokFisik, lokasiPenyesuaian, alasanOpname, keteranganOpname])

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      const matchSku = cocokPencarian(row, searchSku)
      const matchBrand = cocokFilterTeks(row.brand, brandFilter)
      const matchVarian = cocokFilterTeks(row.varian, varianFilter)
      return matchSku && matchBrand && matchVarian
    })
  }, [rows, searchSku, brandFilter, varianFilter])

  const filterAktif = Boolean(
    searchSku.trim() || brandFilter.trim() || varianFilter.trim()
  )

  const jumlahDiisi = rows.filter((r) => r.hasInput).length
  const jumlahSesuai = rows.filter((r) => r.status === 'sesuai').length
  const jumlahKurang = rows.filter((r) => r.status === 'kurang').length
  const jumlahLebih = rows.filter((r) => r.status === 'lebih').length

  async function handleSubmit(e) {
    e.preventDefault()
    if (jumlahDiisi === 0) return

    const rowsDiisi = rows.filter((row) => row.hasInput)
    const kloterTidakCukup = rowsDiisi.find((row) => row.kloterKurangCukup)
    if (kloterTidakCukup) {
      const totalKloter =
        Number(kloterTidakCukup.kloter.stokGudang || 0) +
        Number(kloterTidakCukup.kloter.stokDisplay || 0)
      setErrorSubmit(
        `Stok Kloter ${kloterTidakCukup.kloter.nomor} untuk "${kloterTidakCukup.nama}" hanya ${totalKloter} ${kloterTidakCukup.satuan}, tidak cukup untuk selisih ${kloterTidakCukup.selisih}. Silakan pilih kloter lain.`
      )
      return
    }

    setSubmitting(true)
    setErrorSubmit('')

    try {
      const payload = {
        tanggal_opname: tanggal,
        items: rowsDiisi.map((row) => ({
          id_kloter: Number(row.kloter.id),
          stok_fisik: Number(row.fisik),
          stok_sistem_total: Number(row.totalStok),
          target_lokasi: row.lokasi,
          catatan: row.catatan ? String(row.catatan).trim() : null,
        })),
      }
      await opnameService.simpanOpname(payload)
      await muatDataOpname()
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Gagal menyimpan stok opname.'
      setErrorSubmit(msg)
      setSubmitting(false)
      return
    } finally {
      setSubmitting(false)
    }

    if (setBarang) {
      setBarang((prev) => {
        let next = prev
        rowsDiisi.forEach((row) => {
          const hasil = hitungStokBaruOpname(
            row.kloter.stokGudang,
            row.kloter.stokDisplay,
            row.selisih,
            row.lokasi
          )
          next = setStokKloter(next, row.id, row.kloter.id, hasil)
        })
        return next
      })
    }

    if (setRiwayat) {
      setRiwayat((prev) => {
        let next = prev
        rowsDiisi.forEach((row) => {
          const satuan = row.satuan || 'pcs'
          const tandaSelisih = row.selisih > 0 ? `+${row.selisih}` : row.selisih
          const namaLog = row.varian ? `${row.nama} (${row.varian})` : row.nama

          next = tambahRiwayat(
            next,
            buatEntriRiwayat({
              jenis: 'opname',
              sku: row.sku,
              nama: namaLog,
              tanggalTransaksi: tanggal,
              kloter: row.kloter.nomor,
              keterangan:
                `Kloter ${row.kloter.nomor}: total stok sistem ${row.totalStok} → stok fisik ${row.fisik}. ` +
                `Selisih opname: ${tandaSelisih} ${satuan} (${row.status}${row.selisih !== 0 ? ` — ke ${row.lokasi === 'gudang' ? 'Gudang' : 'Display'}` : ''}). ` +
                `Tanggal opname: ${tanggal}.` +
                (row.catatan ? ` Keterangan: ${row.catatan}` : ''),
            })
          )
        })
        return next
      })
    }

    setSuccessSummary({
      total: jumlahDiisi,
      sesuai: jumlahSesuai,
      kurang: jumlahKurang,
      lebih: jumlahLebih,
    })

    // Hapus hanya isian yang baru disimpan.
    setStokFisik((prev) => {
      const sisa = { ...prev }
      rowsDiisi.forEach((row) => delete sisa[row.inputKey])
      return sisa
    })
    setLokasiPenyesuaian((prev) => {
      const sisa = { ...prev }
      rowsDiisi.forEach((row) => delete sisa[row.inputKey])
      return sisa
    })
    setAlasanOpname((prev) => {
      const sisa = { ...prev }
      rowsDiisi.forEach((row) => delete sisa[row.inputKey])
      return sisa
    })
    setKeteranganOpname((prev) => {
      const sisa = { ...prev }
      rowsDiisi.forEach((row) => delete sisa[row.inputKey])
      return sisa
    })
  }

  async function handleDownloadExcel() {
    if (filteredRows.length === 0) {
      alert('Tidak ada data yang sesuai filter untuk diunduh.')
      return
    }

    const headers = [
      'No',
      'SKU',
      'Nama Barang',
      'Varian',
      'Brand',
      'Kloter',
      'Stok Gudang (Sistem)',
      'Stok Display (Sistem)',
      'Total Stok',
      'Stok Fisik',
      'Jumlah Selisih',
      'Status',
      'Keterangan',
    ]

    const dataRows = filteredRows.map((r, idx) => {
      const statusText =
        r.status === 'sesuai'
          ? 'Sesuai'
          : r.status === 'kurang'
          ? 'Kurang'
          : r.status === 'lebih'
          ? 'Lebih'
          : '-'
      return [
        idx + 1,
        r.sku || '',
        r.nama || '',
        r.varian || '-',
        r.brand || '-',
        r.kloterList.length === 0
          ? '-'
          : r.hasInput && r.selisih === 0
          ? 'Klop'
          : r.hasInput && r.selisih !== 0 && r.kloter
          ? `Kloter ${r.kloter.nomor}`
          : '-',
        r.gudang ?? 0,
        r.display ?? 0,
        r.totalStok ?? (r.gudang ?? 0) + (r.display ?? 0),
        r.fisik !== null ? r.fisik : '-',
        r.selisih !== null ? r.selisih : '-',
        statusText,
        r.catatan || '-',
      ]
    })

    const infoFilter = [
      searchSku.trim() ? `SKU/Nama: "${searchSku.trim()}"` : null,
      brandFilter.trim() ? `Brand: "${brandFilter.trim()}"` : null,
      varianFilter.trim() ? `Varian: "${varianFilter.trim()}"` : null,
    ]
      .filter(Boolean)
      .join(' | ')

    const brandSlug = brandFilter
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
    const namaFile = brandSlug
      ? `Laporan_Stok_Opname_${brandSlug}_${tanggal}.xlsx`
      : `Laporan_Stok_Opname_${tanggal}.xlsx`

    await downloadStyledReportExcel({
      fileName: namaFile,
      sheetName: 'Hasil Stok Opname',
      title: 'LAPORAN HASIL STOK OPNAME GUDANG & DISPLAY',
      subtitle: `Tanggal Opname: ${tanggal} • Diunduh ${new Date().toLocaleString('id-ID')}${infoFilter ? ` • Filter: ${infoFilter}` : ''}`,
      headers,
      rows: dataRows,
      colWidths: [6, 18, 32, 18, 18, 12, 16, 16, 13, 13, 14, 12, 26],
      alignments: ['center', 'left', 'left', 'left', 'left', 'center', 'right', 'right', 'right', 'right', 'right', 'center', 'left'],
      numberCols: [0, 6, 7, 8, 9],
      signedCols: [10],
      textCols: [1],
      boldCols: [8, 10],
      statusColIndex: 11,
    })
  }

  /* =========================================
     KOLOM
     No | SKU | Nama Barang | Varian | Brand | Kloter | Stok Gudang (Sistem) |
     Stok Display | Total Stok | Stok Fisik | Selisih | Status | Keterangan
  ========================================== */

  const columns = [
    {
      key: 'no',
      label: 'No',
      render: (_, __, index) => index + 1,
    },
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
    {
      key: 'kloter',
      label: 'Kloter',
      render: (_, row) => {
        if (row.kloterList.length === 0) {
          return <span className="text-xs text-slate-400">Belum ada kloter</span>
        }
        if (!row.hasInput) {
          return (
            <span className="text-xs text-slate-400">
              Otomatis jika ada selisih
            </span>
          )
        }
        if (row.selisih === 0) {
          return (
            <span className="text-xs font-medium text-emerald-600">
              Klop (tanpa pilih kloter)
            </span>
          )
        }
        return (
          <div className="space-y-1">
            <select
              value={String(row.kloter.id)}
              onChange={(e) =>
                setPilihanKloter((prev) => ({
                  ...prev,
                  [row.id]: e.target.value,
                }))
              }
              aria-label={`Pilih kloter ${row.nama}`}
              className={`rounded-lg border bg-white px-2.5 py-1.5 text-sm text-slate-700 ${focusClass} ${
                row.kloterKurangCukup ? 'border-red-500' : 'border-slate-300'
              }`}
            >
              {row.kloterList.map((k) => (
                <option key={k.id} value={String(k.id)}>
                  Kloter {k.nomor} (G:{k.stokGudang}, D:{k.stokDisplay})
                </option>
              ))}
            </select>
            {row.kloterKurangCukup && (
              <p className="text-[11px] text-red-600">
                Stok kloter kurang dari selisih ({row.selisih}). Pilih kloter lain.
              </p>
            )}
          </div>
        )
      },
    },
    {
      key: 'gudang',
      label: 'Stok Gudang (Sistem)',
      render: (_, row) =>
        row.kloter ? (
          <div>
            <p className="font-medium text-slate-800">
              {row.gudang} {row.satuan}
            </p>
            <p className="text-[11px] text-slate-400">
              dari {row.masukAwal} masuk
            </p>
          </div>
        ) : (
          <span className="text-slate-300">-</span>
        ),
    },
    {
      key: 'display',
      label: 'Stok Display',
      render: (_, row) =>
        row.kloter ? (
          `${row.display} ${row.satuan}`
        ) : (
          <span className="text-slate-300">-</span>
        ),
    },
    {
      key: 'totalStok',
      label: 'Total Stok',
      render: (_, row) =>
        row.kloter ? (
          <span className="font-semibold text-slate-800">
            {row.totalStok} {row.satuan}
          </span>
        ) : (
          <span className="text-slate-300">-</span>
        ),
    },
    {
      key: 'fisik',
      label: 'Stok Fisik',
      render: (_, row) => (
        <div className="flex items-center gap-2">
          <input
            type="number"
            min="0"
            step="1"
            value={row.inputKey ? stokFisik[row.inputKey] ?? '' : ''}
            onChange={(e) => handleFisikChange(row.inputKey, e.target.value)}
            placeholder="0"
            disabled={!row.kloter}
            aria-label={`Stok fisik ${row.nama}`}
            aria-invalid={row.invalid}
            className={`w-20 px-2.5 py-1.5 rounded-lg border text-sm disabled:bg-slate-100 disabled:cursor-not-allowed ${focusClass} ${
              row.invalid ? 'border-red-500' : 'border-slate-300'
            }`}
          />
          {row.hasInput && row.selisih !== 0 && (
            <div
              className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs"
              role="group"
              aria-label={`Lokasi penyesuaian ${row.nama}`}
            >
              <button
                type="button"
                onClick={() => handleLokasiChange(row.inputKey, 'gudang')}
                className={`px-2 py-1 rounded-md font-medium transition ${
                  row.lokasi === 'gudang'
                    ? 'bg-[#8A7CD9] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Gudang
              </button>
              <button
                type="button"
                onClick={() => handleLokasiChange(row.inputKey, 'display')}
                className={`px-2 py-1 rounded-md font-medium transition ${
                  row.lokasi === 'display'
                    ? 'bg-[#8A7CD9] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Display
              </button>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'selisih',
      label: 'Jumlah Selisih',
      render: (_, row) =>
        row.hasInput ? (
          <span
            className={`font-medium ${
              row.selisih === 0
                ? 'text-emerald-600'
                : row.selisih < 0
                ? 'text-red-600'
                : 'text-amber-700'
            }`}
          >
            {row.selisih > 0 ? `+${row.selisih}` : row.selisih} {row.satuan}
          </span>
        ) : (
          <span className="text-slate-300">-</span>
        ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (_, row) =>
        row.hasInput ? (
          statusBadge[row.status]
        ) : (
          <span className="text-slate-300">-</span>
        ),
    },
    {
      key: 'catatan',
      label: 'Keterangan',
      render: (_, row) => {
        const alasan = row.inputKey ? alasanOpname[row.inputKey] ?? '' : ''
        const detail = row.inputKey ? keteranganOpname[row.inputKey] ?? '' : ''
        return (
          <div className="space-y-1.5 min-w-[190px]">
            <select
              value={alasan}
              onChange={(e) => handleAlasanChange(row.inputKey, e.target.value)}
              disabled={!row.kloter}
              aria-label={`Pilih keterangan ${row.nama}`}
              className={`w-full px-2.5 py-1.5 rounded-lg border text-sm bg-white disabled:bg-slate-100 disabled:cursor-not-allowed ${focusClass} border-slate-300`}
            >
              <option value="">-- Pilih Keterangan --</option>
              {OPSI_KETERANGAN_OPNAME.map((opsi) => (
                <option key={opsi} value={opsi}>
                  {opsi}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={detail}
              onChange={(e) => handleKeteranganChange(row.inputKey, e.target.value)}
              placeholder={
                alasan === 'Lainnya'
                  ? 'Tulis keterangan...'
                  : 'Detail / no. nota (opsional)...'
              }
              disabled={!row.kloter}
              aria-label={`Catatan tambahan ${row.nama}`}
              className={`w-full px-2.5 py-1 rounded-lg border text-xs disabled:bg-slate-100 disabled:cursor-not-allowed ${focusClass} border-slate-300`}
            />
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Stok Opname</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Hitung total stok fisik (gudang + display) per barang. Kloter hanya
            dipilih apabila terdapat selisih.
          </p>
        </div>
        <Button
          type="button"
          variant="outlineBrand"
          onClick={handleDownloadExcel}
        >
          <Download size={16} className="mr-1.5" />
          Unduh Hasil Excel
        </Button>
      </header>

      {errorSubmit && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorSubmit}
        </div>
      )}

      {successSummary && (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 text-emerald-700 px-4 py-3 text-sm">
          <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
          <p>
            Hasil opname untuk {successSummary.total} barang berhasil disimpan
            &mdash; {successSummary.sesuai} sesuai, {successSummary.kurang}{' '}
            kurang, {successSummary.lebih} lebih. Total stok sistem telah
            disesuaikan dengan hasil hitung fisik.
          </p>
        </div>
      )}

      {totalDb > opnameService.OPNAME_RENDER_LIMIT && (
        <p className="text-xs text-slate-500">
          Menampilkan maksimal {opnameService.OPNAME_RENDER_LIMIT.toLocaleString('id-ID')} dari{' '}
          {totalDb.toLocaleString('id-ID')} barang demi performa server. Gunakan pencarian atau filter untuk menemukan barang lainnya.
        </p>
      )}

      {barangAktif.length === 0 && !loading && !filterAktif ? (
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-10 text-center text-sm text-slate-400">
          Belum ada data barang. Tambahkan barang lewat halaman Kelola Data
          Barang terlebih dahulu.
        </section>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <section aria-label="Tanggal opname">
            <Card>
              <div className="flex flex-wrap items-end gap-6">
                <div className="w-full max-w-xs">
                  <Input
                    label="Tanggal Opname"
                    name="tanggal"
                    type="date"
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                  />
                </div>

                <p className="flex items-start gap-2 text-xs text-slate-500 max-w-md pb-2">
                  <Info size={14} className="mt-0.5 shrink-0" />
                  Total stok sistem adalah gabungan stok gudang dan stok display.
                  Selisih dihitung dari stok fisik dikurangi total stok sistem.
                </p>
              </div>
            </Card>
          </section>

          <section aria-label="Pencarian dan filter stok opname">
            <Card>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="opname-filter-sku"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Filter SKU / Nama Barang
                  </label>
                  <div className="relative">
                    <Search
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="opname-filter-sku"
                      type="text"
                      value={searchSku}
                      onChange={(e) => setSearchSku(e.target.value)}
                      placeholder="Cari SKU atau nama barang..."
                      className={`w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 text-sm bg-white ${focusClass}`}
                    />
                    {searchSku && (
                      <button
                        type="button"
                        onClick={() => setSearchSku('')}
                        aria-label="Hapus filter SKU atau nama barang"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="opname-filter-brand"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Filter Brand
                  </label>
                  <div className="relative">
                    <Search
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="opname-filter-brand"
                      type="text"
                      value={brandFilter}
                      onChange={(e) => setBrandFilter(e.target.value)}
                      placeholder="Ketik nama brand..."
                      className={`w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 text-sm bg-white ${focusClass}`}
                    />
                    {brandFilter && (
                      <button
                        type="button"
                        onClick={() => setBrandFilter('')}
                        aria-label="Hapus filter brand"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="opname-filter-varian"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Filter Varian
                  </label>
                  <div className="relative">
                    <Search
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="opname-filter-varian"
                      type="text"
                      value={varianFilter}
                      onChange={(e) => setVarianFilter(e.target.value)}
                      placeholder="Ketik varian produk..."
                      className={`w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 text-sm bg-white ${focusClass}`}
                    />
                    {varianFilter && (
                      <button
                        type="button"
                        onClick={() => setVarianFilter('')}
                        aria-label="Hapus filter varian"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Menampilkan {filteredRows.length} dari {rows.length} barang
                </span>
                {filterAktif && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchSku('')
                      setBrandFilter('')
                      setVarianFilter('')
                    }}
                    className="font-medium text-[#5B528D] hover:underline"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            </Card>
          </section>

          <section aria-label="Tabel hitung stok fisik">
            <Table
              columns={columns}
              data={filteredRows}
              rowClassName={(row) => (row.hasInput ? rowClass[row.status] : '')}
            />
          </section>

          <div className="flex flex-wrap items-center justify-between gap-4 bg-white rounded-xl border border-slate-200 shadow-sm px-5 py-4">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-500">
                {jumlahDiisi} dari {rows.length} barang diisi
              </span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 font-medium">
                {jumlahSesuai} sesuai
              </span>
              <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 font-medium">
                {jumlahKurang} kurang
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 font-medium">
                {jumlahLebih} lebih
              </span>
            </div>
            <Button type="submit" disabled={jumlahDiisi === 0 || submitting}>
              <ClipboardCheck size={16} className="mr-1.5" />
              {submitting ? 'Menyimpan...' : 'Simpan Hasil Opname'}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
