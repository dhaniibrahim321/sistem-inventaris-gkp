const pool = require('../config/db')
const AppError = require('../utils/AppError')
const { escapeLike, withTransaction } = require('../utils/helpers')

const CHUNK_SIZE = 500

async function findImportByHash(hashFile, db = pool, { forUpdate = false } = {}) {
  const lockSql = forUpdate ? ' FOR UPDATE' : ''
  const [rows] = await db.query(
    `SELECT i.id_import, i.jenis, i.nama_file, i.hash_file,
            i.jumlah_baris, i.jumlah_kloter, i.total_qty,
            i.created_at, u.nama AS nama_user
     FROM log_import i
     JOIN users u ON u.id_user = i.id_user
     WHERE i.hash_file = ? AND i.jenis = 'pergerakan'
     LIMIT 1${lockSql}`,
    [hashFile]
  )
  return rows[0] || null
}

function sortKloterFifo(kloters) {
  return [...kloters].sort((a, b) => {
    const aNull = !a.tanggal_kedaluwarsa ? 1 : 0
    const bNull = !b.tanggal_kedaluwarsa ? 1 : 0
    if (aNull !== bNull) return aNull - bNull
    if (a.tanggal_kedaluwarsa && b.tanggal_kedaluwarsa) {
      const cmp = String(a.tanggal_kedaluwarsa).localeCompare(String(b.tanggal_kedaluwarsa))
      if (cmp !== 0) return cmp
    }
    return Number(a.id_kloter) - Number(b.id_kloter)
  })
}

async function checkImportPreview({ hashFile, tanggalPindah, items }) {
  const existingImport = hashFile ? await findImportByHash(hashFile) : null
  const uniqueSkus = [...new Set(items.map((it) => it.sku))]
  const barangBySku = new Map()
  const kloterByBarang = new Map()

  if (uniqueSkus.length > 0) {
    const [barangRows] = await pool.query(
      'SELECT id_barang, sku, nama_barang, varian, brand FROM barang WHERE is_deleted = 0 AND sku IN (?)',
      [uniqueSkus]
    )
    const barangIds = []
    for (const b of barangRows) {
      barangBySku.set(String(b.sku).trim().toLowerCase(), b)
      barangIds.push(Number(b.id_barang))
    }

    if (barangIds.length > 0) {
      const [kloterRows] = await pool.query(
        `SELECT id_kloter, id_barang, nama_kloter, tanggal_kedaluwarsa, stok_gudang, stok_display
         FROM kloter_stok
         WHERE is_deleted = 0 AND stok_gudang > 0 AND id_barang IN (?)
           AND (tanggal_kedaluwarsa IS NULL OR tanggal_kedaluwarsa >= ?)`,
        [barangIds, tanggalPindah]
      )
      for (const k of kloterRows) {
        const idB = Number(k.id_barang)
        if (!kloterByBarang.has(idB)) kloterByBarang.set(idB, [])
        kloterByBarang.get(idB).push(k)
      }
    }
  }

  let skuSiap = 0
  let skuTidakTerdaftar = 0
  let skuStokKurang = 0
  let totalQtySiap = 0

  const itemsStatus = items.map((it) => {
    const b = barangBySku.get(it.sku.toLowerCase())
    if (!b) {
      skuTidakTerdaftar += 1
      return {
        sku: it.sku,
        nama_barang: it.nama_barang || '-',
        brand: it.brand || '',
        varian: it.varian || '',
        qty: it.qty,
        stok_gudang_tersedia: 0,
        status: 'tidak_terdaftar',
        alasan: 'SKU tidak terdaftar di sistem.',
      }
    }
    const kloters = kloterByBarang.get(Number(b.id_barang)) || []
    const tersedia = kloters.reduce((s, k) => s + Number(k.stok_gudang || 0), 0)
    if (tersedia < it.qty) {
      skuStokKurang += 1
      return {
        sku: b.sku,
        nama_barang: b.nama_barang,
        brand: b.brand || '',
        varian: b.varian || '',
        qty: it.qty,
        stok_gudang_tersedia: tersedia,
        status: 'stok_kurang',
        alasan: `Stok gudang aktif tidak cukup (tersedia ${tersedia}, butuh ${it.qty}).`,
      }
    }
    skuSiap += 1
    totalQtySiap += it.qty
    return {
      sku: b.sku,
      nama_barang: b.nama_barang,
      brand: b.brand || '',
      varian: b.varian || '',
      qty: it.qty,
      stok_gudang_tersedia: tersedia,
      status: 'siap',
      alasan: 'Siap dipindahkan ke display (FIFO).',
    }
  })

  return {
    already_imported: Boolean(existingImport),
    import_info: existingImport,
    summary: {
      total_sku: items.length,
      sku_siap: skuSiap,
      sku_tidak_terdaftar: skuTidakTerdaftar,
      sku_stok_kurang: skuStokKurang,
      total_qty_siap: totalQtySiap,
    },
    items: itemsStatus,
  }
}

async function importBatch({ namaFile, hashFile, tanggalPindah, catatan, items, idUser, userNama }) {
  return withTransaction(async (conn) => {
    const existingImport = await findImportByHash(hashFile, conn, { forUpdate: true })
    if (existingImport) {
      throw new AppError(
        `File ini sudah pernah di-import sebagai Pergerakan (${existingImport.nama_file}) oleh ${existingImport.nama_user}.`,
        409,
        { existing_import: existingImport }
      )
    }

    const uniqueSkus = [...new Set(items.map((it) => it.sku))]
    const [barangRows] = await conn.query(
      'SELECT id_barang, sku, nama_barang, varian, brand FROM barang WHERE is_deleted = 0 AND sku IN (?)',
      [uniqueSkus]
    )
    const barangBySku = new Map()
    const barangIds = []
    for (const b of barangRows) {
      barangBySku.set(String(b.sku).trim().toLowerCase(), b)
      barangIds.push(Number(b.id_barang))
    }

    const kloterByBarang = new Map()
    if (barangIds.length > 0) {
      const [kloterRows] = await conn.query(
        `SELECT id_kloter, id_barang, nama_kloter, tanggal_kedaluwarsa, stok_gudang, stok_display
         FROM kloter_stok
         WHERE is_deleted = 0 AND stok_gudang > 0 AND id_barang IN (?)
           AND (tanggal_kedaluwarsa IS NULL OR tanggal_kedaluwarsa >= ?)
         ORDER BY id_kloter ASC
         FOR UPDATE`,
        [barangIds, tanggalPindah]
      )
      for (const k of kloterRows) {
        const idB = Number(k.id_barang)
        if (!kloterByBarang.has(idB)) kloterByBarang.set(idB, [])
        kloterByBarang.get(idB).push({ ...k, sisa_gudang: Number(k.stok_gudang || 0) })
      }
      for (const [idB, list] of kloterByBarang.entries()) {
        kloterByBarang.set(idB, sortKloterFifo(list))
      }
    }

    const dilewatiTidakTerdaftar = []
    const dilewatiStokKurang = []
    const eligible = []

    for (const it of items) {
      const b = barangBySku.get(it.sku.toLowerCase())
      if (!b) {
        dilewatiTidakTerdaftar.push({ sku: it.sku, qty: it.qty })
        continue
      }
      const kloters = kloterByBarang.get(Number(b.id_barang)) || []
      const tersedia = kloters.reduce((s, k) => s + k.sisa_gudang, 0)
      if (tersedia < it.qty) {
        dilewatiStokKurang.push({
          sku: b.sku,
          nama_barang: b.nama_barang,
          varian: b.varian || '',
          butuh: it.qty,
          tersedia,
        })
        continue
      }
      eligible.push({ barang: b, kloters, qty: it.qty })
    }

    if (eligible.length === 0) {
      throw new AppError(
        dilewatiStokKurang.length > 0
          ? `Tidak ada SKU yang dapat dipindahkan karena ${dilewatiStokKurang.length} SKU memiliki stok gudang kurang.`
          : 'Tidak ada SKU terdaftar yang dapat dipindahkan pada file ini.',
        400,
        { dilewati_stok_kurang: dilewatiStokKurang.slice(0, 50) }
      )
    }

    const [importRes] = await conn.query(
      `INSERT INTO log_import
         (jenis, nama_file, hash_file, jumlah_baris, jumlah_barang_baru, jumlah_kloter, total_qty, id_user)
       VALUES ('pergerakan', ?, ?, 0, 0, 0, 0, ?)`,
      [namaFile, hashFile, idUser]
    )
    const idImport = importRes.insertId

    const kloterMoves = new Map()
    const logPergerakanValues = []
    let totalQty = 0
    const catatanFinal = [`[Import #${idImport}] ${namaFile}`, catatan].filter(Boolean).join(' — ').slice(0, 1000)

    for (const entry of eligible) {
      let remaining = entry.qty
      for (const kloter of entry.kloters) {
        if (remaining <= 0) break
        if (kloter.sisa_gudang <= 0) continue
        const take = Math.min(remaining, kloter.sisa_gudang)
        kloter.sisa_gudang -= take
        remaining -= take
        totalQty += take

        kloterMoves.set(kloter.id_kloter, (kloterMoves.get(kloter.id_kloter) || 0) + take)
        logPergerakanValues.push([
          kloter.id_kloter,
          take,
          tanggalPindah,
          null,
          catatanFinal,
          idUser,
        ])
      }
      if (remaining > 0) {
        throw new AppError(`Stok gudang SKU ${entry.barang.sku} tidak mencukupi saat alokasi FIFO.`, 409)
      }
    }

    for (const [idKloter, jumlahPindah] of kloterMoves.entries()) {
      const [upd] = await conn.query(
        `UPDATE kloter_stok
         SET stok_gudang = stok_gudang - ?, stok_display = stok_display + ?
         WHERE id_kloter = ? AND is_deleted = 0 AND stok_gudang >= ?`,
        [jumlahPindah, jumlahPindah, idKloter, jumlahPindah]
      )
      if (upd.affectedRows !== 1) {
        throw new AppError('Stok kloter berubah saat diproses. Silakan coba lagi.', 409)
      }
    }

    for (let i = 0; i < logPergerakanValues.length; i += CHUNK_SIZE) {
      const chunk = logPergerakanValues.slice(i, i + CHUNK_SIZE)
      await conn.query(
        `INSERT INTO log_pergerakan
           (id_kloter, jumlah_pindah, tanggal_pindah, letak_rak, catatan, id_user)
         VALUES ?`,
        [chunk]
      )
    }

    const jumlahKloter = kloterMoves.size
    await conn.query(
      `UPDATE log_import
       SET jumlah_baris = ?, jumlah_kloter = ?, total_qty = ?
       WHERE id_import = ?`,
      [eligible.length, jumlahKloter, totalQty, idImport]
    )

    const keteranganBatch =
      `Import Pergerakan "${namaFile}": ${eligible.length} SKU (${jumlahKloter} kloter FIFO), ` +
      `total +${totalQty} pcs dipindahkan dari Gudang ke Display.` +
      (dilewatiStokKurang.length > 0 ? ` ${dilewatiStokKurang.length} SKU dilewati karena stok gudang kurang.` : '') +
      (catatan ? ` Catatan: ${catatan}` : '')

    await conn.query(
      `INSERT INTO log_aktivitas (jenis, sku, nama_barang, keterangan, oleh)
       VALUES ('pergerakan', 'IMPORT', ?, ?, ?)`,
      [namaFile.slice(0, 150), keteranganBatch, userNama || 'Admin']
    )

    return {
      id_import: idImport,
      nama_file: namaFile,
      tanggal_pindah: tanggalPindah,
      jumlah_sku: eligible.length,
      jumlah_kloter: jumlahKloter,
      total_qty: totalQty,
      dilewati_tidak_terdaftar: dilewatiTidakTerdaftar,
      dilewati_stok_kurang: dilewatiStokKurang,
    }
  })
}

async function create(conn, { idKloter, jumlahPindah, tanggalPindah, letakRak, catatan, idUser }) {
  const [result] = await conn.query(
    `INSERT INTO log_pergerakan (id_kloter, jumlah_pindah, tanggal_pindah, letak_rak, catatan, id_user)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [idKloter, jumlahPindah, tanggalPindah, letakRak, catatan, idUser]
  )
  return result.insertId
}

function buildFilter({ idBarang, idKloter, dari, sampai, search }) {
  const where = []
  const params = []
  if (idBarang) {
    where.push('k.id_barang = ?')
    params.push(idBarang)
  }
  if (idKloter) {
    where.push('p.id_kloter = ?')
    params.push(idKloter)
  }
  if (dari) {
    where.push('p.tanggal_pindah >= ?')
    params.push(dari)
  }
  if (sampai) {
    where.push('p.tanggal_pindah <= ?')
    params.push(sampai)
  }
  if (search) {
    const like = `%${escapeLike(search)}%`
    where.push('(b.sku LIKE ? OR b.nama_barang LIKE ? OR k.nama_kloter LIKE ? OR p.letak_rak LIKE ?)')
    params.push(like, like, like, like)
  }
  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params }
}

const FROM_JOIN = `
  FROM log_pergerakan p
  JOIN kloter_stok k ON k.id_kloter = p.id_kloter
  JOIN barang b      ON b.id_barang = k.id_barang
  JOIN users u       ON u.id_user   = p.id_user`

async function findAll(filters, { limit, offset }, db = pool) {
  const { clause, params } = buildFilter(filters)

  const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total ${FROM_JOIN} ${clause}`, params)

  const [rows] = await db.query(
    `SELECT p.id_pergerakan, p.id_kloter, k.nama_kloter, k.tanggal_kedaluwarsa,
            b.id_barang, b.sku, b.nama_barang, b.varian, b.brand,
            p.jumlah_pindah, p.tanggal_pindah, p.letak_rak, p.catatan,
            p.id_user, u.nama AS nama_user, p.created_at
     ${FROM_JOIN}
     ${clause}
     ORDER BY p.tanggal_pindah DESC, p.id_pergerakan DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  )

  return { items: rows, totalItems: Number(total) }
}

module.exports = { create, findAll, findImportByHash, checkImportPreview, importBatch }
