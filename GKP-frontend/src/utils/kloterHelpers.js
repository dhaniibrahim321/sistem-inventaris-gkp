export const SEMUA_KLOTER = 'all'

export function normalisasiKloter(k) {
  const jumlahAwal = Number(k.jumlahAwal ?? k.jumlah ?? 0)
  return {
    ...k,
    jumlahAwal,
    jumlah: jumlahAwal,
    stokGudang: Number(k.stokGudang ?? jumlahAwal),
    stokDisplay: Number(k.stokDisplay ?? 0),
  }
}

export function urutkanKloterAktif(kloterList, { sertakanKosongJikaSemuaHabis = false } = {}) {
  if (!Array.isArray(kloterList) || kloterList.length === 0) return []
  const normalized = kloterList.map(normalisasiKloter)
  const aktif = normalized.filter((k) => k.stokGudang + k.stokDisplay > 0)

  let sumber = aktif
  if (sumber.length === 0 && sertakanKosongJikaSemuaHabis) {
    const terbaru = [...normalized].sort((a, b) => Number(b.id || 0) - Number(a.id || 0))[0]
    sumber = terbaru ? [terbaru] : []
  }

  return [...sumber]
    .sort((a, b) => {
      const expA = String(a.tanggalKadaluarsa || '9999-12-31')
      const expB = String(b.tanggalKadaluarsa || '9999-12-31')
      const cmp = expA.localeCompare(expB)
      if (cmp !== 0) return cmp
      return Number(a.id || 0) - Number(b.id || 0)
    })
    .map((k, idx) => ({
      ...k,
      namaKloterAsli: k.namaKloterAsli || k.namaKloter || `Kloter ${k.nomor || idx + 1}`,
      nomor: idx + 1,
      namaKloter: `Kloter ${idx + 1}`,
    }))
}

export function getKloterList(item, options) {
  if (!Array.isArray(item?.kloter)) return []
  return urutkanKloterAktif(item.kloter, options)
}

export function hitungAgregat(kloterList) {
  return kloterList.reduce(
    (acc, k) => {
      const gudang = Number(k.stokGudang ?? 0)
      const display = Number(k.stokDisplay ?? 0)
      return {
        stokGudang: acc.stokGudang + gudang,
        stokDisplay: acc.stokDisplay + display,
        total: acc.total + gudang + display,
      }
    },
    { stokGudang: 0, stokDisplay: 0, total: 0 }
  )
}

// Susun ulang item setelah daftar kloternya berubah: field level produk
// (stokGudang, stokDisplay, totalStok) ikut dihitung ulang dari kloter.
export function buatItemDenganKloter(item, kloterList) {
  const agregat = hitungAgregat(kloterList)
  return {
    ...item,
    kloter: kloterList,
    stokGudang: agregat.stokGudang,
    stokDisplay: agregat.stokDisplay,
    totalStok: agregat.total,
    stok_gudang: agregat.stokGudang,
    stok_display: agregat.stokDisplay,
  }
}

// Tanggal kedaluwarsa terdekat dari kloter yang masih punya stok.
export function kadaluarsaTerdekat(kloterList) {
  const tanggal = kloterList
    .filter((k) => k.stokGudang + k.stokDisplay > 0 && k.tanggalKadaluarsa)
    .map((k) => k.tanggalKadaluarsa)
    .sort()
  return tanggal[0] ?? ''
}

// Kloter yang dipakai otomatis saat user belum memilih: FIFO berdasarkan
// kedaluwarsa terdekat, hanya yang masih punya stok.
export function kloterDefault(kloterList) {
  const aktif = kloterList.filter((k) => k.stokGudang + k.stokDisplay > 0)
  const sumber = aktif.length > 0 ? aktif : kloterList
  return (
    [...sumber].sort((a, b) =>
      String(a.tanggalKadaluarsa || '9999').localeCompare(
        String(b.tanggalKadaluarsa || '9999')
      )
    )[0] ?? null
  )
}

export function cariKloter(item, kloterKey) {
  if (!kloterKey || kloterKey === SEMUA_KLOTER) return null
  return getKloterList(item).find((k) => String(k.id) === String(kloterKey)) ?? null
}

// Angka stok yang ditampilkan untuk sebuah produk pada pilihan kloter tertentu.
// kloterKey = SEMUA_KLOTER -> jumlah seluruh kloter.
export function getStokView(item, kloterKey = SEMUA_KLOTER) {
  const list = getKloterList(item)

  if (kloterKey === SEMUA_KLOTER) {
    const agregat = hitungAgregat(list)
    return {
      kloter: null,
      gudang: agregat.stokGudang,
      display: agregat.stokDisplay,
      total: agregat.total,
      kadaluarsa: kadaluarsaTerdekat(list),
    }
  }

  const kloter = list.find((k) => String(k.id) === String(kloterKey))
  if (!kloter) {
    return { kloter: null, gudang: 0, display: 0, total: 0, kadaluarsa: '' }
  }

  return {
    kloter,
    gudang: kloter.stokGudang,
    display: kloter.stokDisplay,
    total: kloter.stokGudang + kloter.stokDisplay,
    kadaluarsa: kloter.tanggalKadaluarsa || '',
  }
}

export function labelKloter(k) {
  return `Kloter ${k.nomor}`
}

export function nomorKloterBerikutnya(item) {
  return getKloterList(item).length + 1
}
