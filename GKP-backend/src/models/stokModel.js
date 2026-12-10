const pool = require('../config/db')
const AppError = require('../utils/AppError')
const { withTransaction, escapeLike } = require('../utils/helpers')

// jumlah_awal = total yang pernah dicatat masuk untuk kloter tsb (log_barang_masuk).
// Fallback ke stok saat ini jika kloter belum punya log masuk.
const KLOTER_SELECT = `
  SELECT k.id_kloter, k.id_barang, k.nama_kloter, k.tanggal_kedaluwarsa,
         k.stok_gudang, k.stok_display,
         COALESCE(m.total_masuk, k.stok_gudang + k.stok_display) AS jumlah_awal,
         DATEDIFF(k.tanggal_kedaluwarsa, CURDATE()) AS sisa_hari
  FROM kloter_stok k
  LEFT JOIN (
    SELECT id_kloter, SUM(jumlah) AS total_masuk FROM log_barang_masuk GROUP BY id_kloter
  ) m ON m.id_kloter = k.id_kloter
`

function hitungStatus(total, batas) {
  if (total === 0) return 'Habis'
  if (total <= batas) return 'Menipis'
  return 'Tersedia'
}

function olahKloter(k) {
  return {
    id_kloter: k.id_kloter,
    nama_kloter: k.nama_kloter,
    tanggal_kedaluwarsa: k.tanggal_kedaluwarsa,
    sisa_hari: k.sisa_hari,
    jumlah_awal: Number(k.jumlah_awal),
    stok_gudang: k.stok_gudang,
    stok_display: k.stok_display,
  }
}

async function ambilKloterUntukBarang(idBarangList) {
  if (idBarangList.length === 0) return new Map()
  const [rows] = await pool.query(
    `${KLOTER_SELECT} WHERE k.id_barang IN (?) AND k.is_deleted = 0 ORDER BY (k.tanggal_kedaluwarsa IS NULL) ASC, k.tanggal_kedaluwarsa ASC, k.id_kloter ASC`,
    [idBarangList]
  )
  const peta = new Map()
  rows.forEach((k) => {
    if (!peta.has(k.id_barang)) peta.set(k.id_barang, [])
    peta.get(k.id_barang).push(olahKloter(k))
  })
  return peta
}

async function daftar({
  search = '',
  brand = '',
  varian = '',
  status = '',
  lokasi = '',
  mode = '',
  hasStock = false,
  hasGudang = false,
  hasDisplay = false,
  batas = 10,
  limit = 500,
  offset = 0,
}) {
  const where = ['b.is_deleted = 0']
  const params = []

  const searchTerms = String(search || '').trim().split(/\s+/).filter(Boolean)
  for (const term of searchTerms) {
    const like = `%${escapeLike(term)}%`
    where.push('(b.sku LIKE ? OR b.nama_barang LIKE ? OR b.varian LIKE ? OR b.brand LIKE ?)')
    params.push(like, like, like, like)
  }

  const brandTerms = String(brand || '').trim().split(/\s+/).filter(Boolean)
  for (const term of brandTerms) {
    where.push('b.brand LIKE ?')
    params.push(`%${escapeLike(term)}%`)
  }

  const varianTerms = String(varian || '').trim().split(/\s+/).filter(Boolean)
  for (const term of varianTerms) {
    where.push('b.varian LIKE ?')
    params.push(`%${escapeLike(term)}%`)
  }

  const having = []
  const havingParams = []
  const statusCol =
    lokasi === 'gudang'
      ? 'stok_gudang'
      : lokasi === 'display'
        ? 'stok_display'
        : 'total'

  if (status === 'habis') having.push(`${statusCol} = 0`)
  if (status === 'menipis') {
    having.push(`${statusCol} > 0 AND ${statusCol} <= ?`)
    havingParams.push(batas)
  }
  if (status === 'tersedia') {
    having.push(`${statusCol} > ?`)
    havingParams.push(batas)
  }

  if (mode === 'kedaluwarsa') {
    having.push('kedaluwarsa_terdekat IS NOT NULL')
  }
  if (hasStock) {
    having.push('total > 0')
  }
  if (hasGudang) {
    having.push('stok_gudang > 0')
  }
  if (hasDisplay) {
    having.push('stok_display > 0')
  }

  const base = `
    SELECT b.id_barang, b.sku, b.nama_barang, b.varian, b.brand,
           COALESCE(SUM(k.stok_gudang), 0)  AS stok_gudang,
           COALESCE(SUM(k.stok_display), 0) AS stok_display,
           COALESCE(SUM(k.stok_gudang + k.stok_display), 0) AS total,
           COUNT(k.id_kloter) AS jumlah_kloter,
           MIN(CASE WHEN k.stok_gudang + k.stok_display > 0 THEN k.tanggal_kedaluwarsa END) AS kedaluwarsa_terdekat
    FROM barang b
    LEFT JOIN kloter_stok k ON k.id_barang = b.id_barang AND k.is_deleted = 0
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    GROUP BY b.id_barang, b.sku, b.nama_barang, b.varian, b.brand
    ${having.length ? 'HAVING ' + having.join(' AND ') : ''}
  `
  const allParams = [...params, ...havingParams]
  const orderSql =
    mode === 'kedaluwarsa'
      ? 'ORDER BY kedaluwarsa_terdekat ASC, b.nama_barang ASC'
      : 'ORDER BY b.nama_barang ASC'

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM (${base}) x`, allParams)
  const [rows] = await pool.query(`${base} ${orderSql} LIMIT ? OFFSET ?`, [
    ...allParams,
    limit,
    offset,
  ])

  const kloterMap = await ambilKloterUntukBarang(rows.map((r) => r.id_barang))
  const data = rows.map((r) => ({
    id_barang: r.id_barang,
    sku: r.sku,
    nama_barang: r.nama_barang,
    varian: r.varian || '',
    brand: r.brand || '',
    stok_gudang: Number(r.stok_gudang),
    stok_display: Number(r.stok_display),
    total: Number(r.total),
    jumlah_kloter: Number(r.jumlah_kloter),
    kedaluwarsa_terdekat: r.kedaluwarsa_terdekat,
    status: hitungStatus(Number(r.total), batas),
    kloter: kloterMap.get(r.id_barang) || [],
  }))
  return { data, total: Number(total) }
}

async function detailBarang(idBarang, batas) {
  const [[b]] = await pool.query(
    'SELECT id_barang, sku, nama_barang, varian, brand, foto_url FROM barang WHERE id_barang = ? AND is_deleted = 0',
    [idBarang]
  )
  if (!b) throw new AppError('Barang tidak ditemukan.', 404)
  const kloter = (await ambilKloterUntukBarang([idBarang])).get(idBarang) || []
  const stokGudang = kloter.reduce((s, k) => s + k.stok_gudang, 0)
  const stokDisplay = kloter.reduce((s, k) => s + k.stok_display, 0)
  return {
    ...b,
    stok_gudang: stokGudang,
    stok_display: stokDisplay,
    total: stokGudang + stokDisplay,
    status: hitungStatus(stokGudang + stokDisplay, batas),
    kloter,
  }
}

// Kunci baris kloter (FOR UPDATE) di dalam transaksi supaya update stok aman dari race condition.
async function kunciKloter(conn, idKloter) {
  const [rows] = await conn.query(
    `${KLOTER_SELECT} WHERE k.id_kloter = ? FOR UPDATE`,
    [idKloter]
  )
  if (rows.length === 0) throw new AppError('Kloter tidak ditemukan.', 404)
  return rows[0]
}

async function simpanLog(conn, { idKloter, jenis, lama, baru, catatan, idUser }) {
  await conn.query(
    `INSERT INTO log_stok
       (id_kloter, jenis, stok_gudang_lama, stok_display_lama, stok_gudang_baru, stok_display_baru, catatan, id_user)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [idKloter, jenis, lama.stok_gudang, lama.stok_display, baru.stok_gudang, baru.stok_display, catatan, idUser]
  )
}

// Penyesuaian manual stok gudang & display satu kloter.
async function sesuaikan(idKloter, { stokGudang, stokDisplay, tanggalKedaluwarsa, catatan, idUser }) {
  return withTransaction(async (conn) => {
    const k = await kunciKloter(conn, idKloter)
    const jumlahAwal = Number(k.jumlah_awal)
    if (stokGudang + stokDisplay > jumlahAwal) {
      throw new AppError(
        `Gudang + display (${stokGudang + stokDisplay}) tidak boleh melebihi jumlah masuk awal kloter ${k.nama_kloter} (${jumlahAwal}).`,
        400
      )
    }
    if (tanggalKedaluwarsa !== undefined) {
      await conn.query(
        'UPDATE kloter_stok SET stok_gudang = ?, stok_display = ?, tanggal_kedaluwarsa = ? WHERE id_kloter = ?',
        [stokGudang, stokDisplay, tanggalKedaluwarsa, idKloter]
      )
    } else {
      await conn.query('UPDATE kloter_stok SET stok_gudang = ?, stok_display = ? WHERE id_kloter = ?', [
        stokGudang, stokDisplay, idKloter,
      ])
    }
    const edBerubah = tanggalKedaluwarsa !== undefined && tanggalKedaluwarsa !== (k.tanggal_kedaluwarsa ? String(k.tanggal_kedaluwarsa).slice(0, 10) : null)
    if (stokGudang !== k.stok_gudang || stokDisplay !== k.stok_display || edBerubah) {
      const catatanFinal = edBerubah
        ? [catatan, `ED diperbarui: ${tanggalKedaluwarsa || 'Belum diisi'}`].filter(Boolean).join('. ')
        : catatan
      await simpanLog(conn, {
        idKloter, jenis: 'penyesuaian', catatan: catatanFinal, idUser,
        lama: k, baru: { stok_gudang: stokGudang, stok_display: stokDisplay },
      })
    }
    return {
      ...olahKloter(k),
      stok_gudang: stokGudang,
      stok_display: stokDisplay,
      ...(tanggalKedaluwarsa !== undefined ? { tanggal_kedaluwarsa: tanggalKedaluwarsa } : {}),
    }
  })
}

// Kurangi stok display (barang laku / rusak / keluar dari display). Gudang tidak berubah.
async function kurangiDisplay(idKloter, { jumlah, catatan, idUser }) {
  return withTransaction(async (conn) => {
    const k = await kunciKloter(conn, idKloter)
    if (jumlah > k.stok_display) {
      throw new AppError(
        `Jumlah melebihi stok display kloter ${k.nama_kloter} (${k.stok_display}).`,
        400
      )
    }
    const displayBaru = k.stok_display - jumlah
    await conn.query('UPDATE kloter_stok SET stok_display = ? WHERE id_kloter = ?', [displayBaru, idKloter])
    await simpanLog(conn, {
      idKloter, jenis: 'pengurangan', catatan, idUser,
      lama: k, baru: { stok_gudang: k.stok_gudang, stok_display: displayBaru },
    })
    return { ...olahKloter(k), stok_display: displayBaru }
  })
}

async function kurangiGudang(idKloter, { jumlah, catatan, idUser }) {
  return withTransaction(async (conn) => {
    const k = await kunciKloter(conn, idKloter)
    if (jumlah > k.stok_gudang) {
      throw new AppError(
        `Jumlah melebihi stok gudang kloter ${k.nama_kloter} (${k.stok_gudang}).`,
        400
      )
    }
    const gudangBaru = k.stok_gudang - jumlah
    await conn.query('UPDATE kloter_stok SET stok_gudang = ? WHERE id_kloter = ?', [gudangBaru, idKloter])
    await simpanLog(conn, {
      idKloter, jenis: 'pengurangan', catatan, idUser,
      lama: k, baru: { stok_gudang: gudangBaru, stok_display: k.stok_display },
    })
    return { ...olahKloter(k), stok_gudang: gudangBaru }
  })
}

async function tarikKloter(itemsOrIds, { alasan: defaultAlasan = 'Retur ke Supplier', catatan, idUser, oleh } = {}) {
  const normalizedItems = (Array.isArray(itemsOrIds) ? itemsOrIds : []).map((entry) =>
    typeof entry === 'object' && entry !== null
      ? { id_kloter: Number(entry.id_kloter), alasan: String(entry.alasan || defaultAlasan).trim() }
      : { id_kloter: Number(entry), alasan: String(defaultAlasan).trim() }
  )

  const alasanMap = new Map(normalizedItems.map((it) => [it.id_kloter, it.alasan]))
  const sortedIds = [...alasanMap.keys()].sort((a, b) => a - b)

  const CHUNK_SIZE = 500

  return withTransaction(async (conn) => {
    let jumlahKloter = 0
    let totalGudang = 0
    let totalDisplay = 0
    let firstItemInfo = null
    const rekapAlasan = new Map()

    for (let i = 0; i < sortedIds.length; i += CHUNK_SIZE) {
      const chunk = sortedIds.slice(i, i + CHUNK_SIZE)
      const [rows] = await conn.query(
        `SELECT k.id_kloter, k.stok_gudang, k.stok_display, b.sku, b.nama_barang, b.varian
         FROM kloter_stok k
         JOIN barang b ON b.id_barang = k.id_barang
         WHERE k.id_kloter IN (?) AND k.is_deleted = 0
         ORDER BY k.id_kloter ASC
         FOR UPDATE`,
        [chunk]
      )

      const aktif = rows.filter(
        (k) => Number(k.stok_gudang || 0) + Number(k.stok_display || 0) > 0
      )
      if (aktif.length === 0) continue

      const aktifIds = aktif.map((k) => k.id_kloter)
      await conn.query(
        'UPDATE kloter_stok SET stok_gudang = 0, stok_display = 0 WHERE id_kloter IN (?)',
        [aktifIds]
      )

      const logValues = aktif.map((k) => {
        const g = Number(k.stok_gudang || 0)
        const d = Number(k.stok_display || 0)
        const pcs = g + d
        const alasanItem = alasanMap.get(k.id_kloter) || defaultAlasan
        const catatanItem = [
          `Tarik Barang Kedaluwarsa (${alasanItem})`,
          catatan,
        ]
          .filter(Boolean)
          .join(' — ')

        jumlahKloter += 1
        totalGudang += g
        totalDisplay += d

        if (!firstItemInfo) {
          firstItemInfo = {
            sku: k.sku,
            namaLengkap: k.varian ? `${k.nama_barang} (${k.varian})` : k.nama_barang,
          }
        }

        const prevRekap = rekapAlasan.get(alasanItem) || { kloter: 0, pcs: 0 }
        rekapAlasan.set(alasanItem, {
          kloter: prevRekap.kloter + 1,
          pcs: prevRekap.pcs + pcs,
        })

        return [k.id_kloter, 'pengurangan', g, d, 0, 0, catatanItem, idUser]
      })

      await conn.query(
        `INSERT INTO log_stok
         (id_kloter, jenis, stok_gudang_lama, stok_display_lama, stok_gudang_baru, stok_display_baru, catatan, id_user)
         VALUES ?`,
        [logValues]
      )
    }

    if (jumlahKloter === 0) {
      throw new AppError('Tidak ada stok tersisa pada kloter yang dipilih untuk ditarik.', 400)
    }

    const totalPcs = totalGudang + totalDisplay
    const ringkasanTujuan = [...rekapAlasan.entries()]
      .map(([tujuan, stat]) => `${tujuan}: ${stat.kloter} kloter (${stat.pcs} pcs)`)
      .join('; ')
    const ringkasanAlasan =
      rekapAlasan.size === 1 ? [...rekapAlasan.keys()][0] : `${rekapAlasan.size} tujuan`

    const skuLog = jumlahKloter === 1 && firstItemInfo ? firstItemInfo.sku : '-'
    const namaLog =
      jumlahKloter === 1 && firstItemInfo
        ? firstItemInfo.namaLengkap
        : `Penarikan ${jumlahKloter} Kloter Kedaluwarsa`
    const keteranganBatch =
      `Tarik ${jumlahKloter} kloter kedaluwarsa (total ${totalPcs} pcs: ` +
      `Gudang ${totalGudang}, Display ${totalDisplay}). ` +
      `Tujuan: ${ringkasanTujuan}.` +
      (catatan ? ` Catatan: ${catatan}` : '')

    await conn.query(
      `INSERT INTO log_aktivitas (jenis, sku, nama_barang, keterangan, oleh)
       VALUES ('retur', ?, ?, ?, ?)`,
      [skuLog, namaLog, keteranganBatch, oleh || 'Admin']
    )

    return {
      jumlah_kloter: jumlahKloter,
      total_gudang: totalGudang,
      total_display: totalDisplay,
      total_pcs: totalPcs,
      ringkasan_alasan: ringkasanAlasan,
    }
  })
}

async function hapusKloter(idKloter, { oleh }) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      `SELECT k.id_kloter, k.id_barang, k.nama_kloter, k.tanggal_kedaluwarsa,
              k.stok_gudang, k.stok_display, k.is_deleted,
              b.sku, b.nama_barang, b.varian
       FROM kloter_stok k
       JOIN barang b ON b.id_barang = k.id_barang
       WHERE k.id_kloter = ?
       FOR UPDATE`,
      [idKloter]
    )
    if (rows.length === 0 || rows[0].is_deleted === 1) {
      throw new AppError('Kloter tidak ditemukan atau sudah dihapus.', 404)
    }
    const k = rows[0]

    await conn.query(
      'UPDATE kloter_stok SET is_deleted = 1 WHERE id_kloter = ?',
      [idKloter]
    )

    const namaLengkap = k.varian
      ? `${k.nama_barang} (${k.varian})`
      : k.nama_barang
    const tglEd = k.tanggal_kedaluwarsa
      ? new Date(k.tanggal_kedaluwarsa).toISOString().slice(0, 10)
      : 'Belum diisi'
    const keterangan =
      `${k.nama_kloter} dihapus dari Stok Barang. ` +
      `Tanggal kedaluwarsa: ${tglEd}. ` +
      `Stok yang ikut terhapus: Gudang ${k.stok_gudang}, Display ${k.stok_display}.`

    await conn.query(
      `INSERT INTO log_aktivitas (jenis, sku, nama_barang, keterangan, oleh)
       VALUES ('stok', ?, ?, ?, ?)`,
      [k.sku, namaLengkap, keterangan, oleh || 'Admin']
    )

    return { id_kloter: k.id_kloter, nama_kloter: k.nama_kloter }
  })
}

module.exports = { daftar, detailBarang, sesuaikan, kurangiDisplay, kurangiGudang, tarikKloter, hapusKloter }
