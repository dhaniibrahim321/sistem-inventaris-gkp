const crypto = require('crypto')
const pool = require('../config/db')
const AppError = require('../utils/AppError')
const { withTransaction } = require('../utils/helpers')

const CHUNK_SIZE = 500

const KATEGORI_VALID = ['Retur ke Supplier', 'Barang Rusak / Pecah']
const SUMBER_VALID = ['gudang', 'display']

async function findImportByHash(hashFile, db = pool, { forUpdate = false } = {}) {
  const lockSql = forUpdate ? ' FOR UPDATE' : ''
  const [rows] = await db.query(
    `SELECT i.id_import, i.jenis, i.nama_file, i.hash_file,
            i.jumlah_baris, i.jumlah_kloter, i.total_qty,
            i.created_at, u.nama AS nama_user
     FROM log_import i
     JOIN users u ON u.id_user = i.id_user
     WHERE i.hash_file = ? AND i.jenis = 'retur_rusak'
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

function allocateFifoBySumber(kloters, qty, sumber) {
  let remaining = qty
  const allocations = []
  let dariGudangTotal = 0
  let dariDisplayTotal = 0

  for (const k of kloters) {
    if (remaining <= 0) break
    const available = sumber === 'display' ? k.sisa_display : k.sisa_gudang
    if (available <= 0) continue
    const take = Math.min(remaining, available)
    if (sumber === 'display') {
      k.sisa_display -= take
      dariDisplayTotal += take
      allocations.push({ kloter: k, dariGudang: 0, dariDisplay: take })
    } else {
      k.sisa_gudang -= take
      dariGudangTotal += take
      allocations.push({ kloter: k, dariGudang: take, dariDisplay: 0 })
    }
    remaining -= take
  }

  return { remaining, dariGudangTotal, dariDisplayTotal, allocations }
}

async function checkImportPreview({ hashFile, sumber = 'gudang', items }) {
  const existingImport = hashFile ? await findImportByHash(hashFile) : null
  const uniqueSkus = [...new Set(items.map((it) => it.sku))]
  const barangBySku = new Map()
  const stokByBarang = new Map()

  for (let i = 0; i < uniqueSkus.length; i += CHUNK_SIZE) {
    const chunk = uniqueSkus.slice(i, i + CHUNK_SIZE)
    const [rows] = await pool.query(
      `SELECT b.id_barang, b.sku, b.nama_barang, b.varian, b.brand,
              COALESCE(SUM(k.stok_gudang), 0) AS stok_gudang,
              COALESCE(SUM(k.stok_display), 0) AS stok_display
       FROM barang b
       LEFT JOIN kloter_stok k ON k.id_barang = b.id_barang AND k.is_deleted = 0
       WHERE b.is_deleted = 0 AND b.sku IN (?)
       GROUP BY b.id_barang, b.sku, b.nama_barang, b.varian, b.brand`,
      [chunk]
    )
    for (const r of rows) {
      const key = String(r.sku).trim().toLowerCase()
      barangBySku.set(key, r)
      stokByBarang.set(Number(r.id_barang), {
        gudang: Number(r.stok_gudang || 0),
        display: Number(r.stok_display || 0),
      })
    }
  }

  const labelSumber = sumber === 'display' ? 'Display' : 'Gudang'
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
        stok_gudang: 0,
        stok_display: 0,
        stok_tersedia: 0,
        status: 'tidak_terdaftar',
        alasan: 'SKU tidak terdaftar di sistem.',
      }
    }

    const s = stokByBarang.get(Number(b.id_barang)) || { gudang: 0, display: 0 }
    const tersedia = sumber === 'display' ? s.display : s.gudang

    if (tersedia < it.qty) {
      skuStokKurang += 1
      return {
        sku: b.sku,
        nama_barang: b.nama_barang,
        brand: b.brand || '',
        varian: b.varian || '',
        qty: it.qty,
        stok_gudang: s.gudang,
        stok_display: s.display,
        stok_tersedia: tersedia,
        status: 'stok_kurang',
        alasan: `Stok ${labelSumber} tidak cukup (tersedia ${tersedia}, butuh ${it.qty}).`,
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
      stok_gudang: s.gudang,
      stok_display: s.display,
      stok_tersedia: tersedia,
      status: 'siap',
      alasan: `Diambil dari stok ${labelSumber} (FIFO).`,
    }
  })

  return {
    already_imported: Boolean(existingImport),
    import_info: existingImport,
    sumber,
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

async function returBatch({ kategori, sumber, tanggalRetur, catatan, items, idUser, userNama }) {
  return withTransaction(async (conn) => {
    const barangIds = items.map((it) => it.id_barang)
    const [barangRows] = await conn.query(
      'SELECT id_barang, sku, nama_barang, varian, brand FROM barang WHERE is_deleted = 0 AND id_barang IN (?)',
      [barangIds]
    )
    const barangById = new Map()
    for (const b of barangRows) {
      barangById.set(Number(b.id_barang), b)
    }

    for (const it of items) {
      if (!barangById.has(it.id_barang)) {
        throw new AppError(`Barang ID ${it.id_barang} tidak ditemukan atau sudah dihapus.`, 404)
      }
    }

    const colKondisi = sumber === 'display' ? 'stok_display > 0' : 'stok_gudang > 0'
    const [kloterRows] = await conn.query(
      `SELECT id_kloter, id_barang, nama_kloter, tanggal_kedaluwarsa, stok_gudang, stok_display
       FROM kloter_stok
       WHERE is_deleted = 0 AND ${colKondisi} AND id_barang IN (?)
       ORDER BY id_kloter ASC
       FOR UPDATE`,
      [barangIds]
    )

    const kloterByBarang = new Map()
    for (const k of kloterRows) {
      const idB = Number(k.id_barang)
      if (!kloterByBarang.has(idB)) kloterByBarang.set(idB, [])
      kloterByBarang.get(idB).push({
        id_kloter: Number(k.id_kloter),
        id_barang: idB,
        nama_kloter: k.nama_kloter,
        tanggal_kedaluwarsa: k.tanggal_kedaluwarsa,
        stok_gudang_awal: Number(k.stok_gudang || 0),
        stok_display_awal: Number(k.stok_display || 0),
        sisa_gudang: Number(k.stok_gudang || 0),
        sisa_display: Number(k.stok_display || 0),
      })
    }
    for (const [idB, list] of kloterByBarang.entries()) {
      kloterByBarang.set(idB, sortKloterFifo(list))
    }

    const labelSumber = sumber === 'display' ? 'Display' : 'Gudang'
    const kloterUpdates = new Map()
    const hasilItems = []
    let totalQty = 0
    let totalDariGudang = 0
    let totalDariDisplay = 0

    for (const it of items) {
      const b = barangById.get(it.id_barang)
      const kloters = kloterByBarang.get(it.id_barang) || []
      const tersedia = kloters.reduce(
        (s, k) => s + (sumber === 'display' ? k.sisa_display : k.sisa_gudang),
        0
      )
      if (tersedia < it.qty) {
        throw new AppError(
          `Stok ${labelSumber} ${b.nama_barang} (${b.sku}) tidak mencukupi (tersedia ${tersedia}, diminta ${it.qty}).`,
          400
        )
      }

      const alloc = allocateFifoBySumber(kloters, it.qty, sumber)
      if (alloc.remaining > 0) {
        throw new AppError(`Stok ${b.sku} tidak mencukupi saat alokasi FIFO.`, 409)
      }

      totalQty += it.qty
      totalDariGudang += alloc.dariGudangTotal
      totalDariDisplay += alloc.dariDisplayTotal

      for (const a of alloc.allocations) {
        const k = a.kloter
        const prev = kloterUpdates.get(k.id_kloter) || {
          kloter: k,
          kurangGudang: 0,
          kurangDisplay: 0,
        }
        prev.kurangGudang += a.dariGudang
        prev.kurangDisplay += a.dariDisplay
        kloterUpdates.set(k.id_kloter, prev)
      }

      hasilItems.push({
        id_barang: b.id_barang,
        sku: b.sku,
        nama_barang: b.nama_barang,
        varian: b.varian || '',
        qty: it.qty,
        dari_gudang: alloc.dariGudangTotal,
        dari_display: alloc.dariDisplayTotal,
      })
    }

    let idImport = null
    if (hasilItems.length > 1) {
      const batchHash = crypto
        .createHash('sha256')
        .update(`manual-retur|${idUser}|${Date.now()}|${Math.random()}`)
        .digest('hex')
      const namaBatch = `${kategori} (${labelSumber} — ${tanggalRetur})`
      const [importRes] = await conn.query(
        `INSERT INTO log_import
           (jenis, nama_file, hash_file, jumlah_baris, jumlah_barang_baru, jumlah_kloter, total_qty, id_user)
         VALUES ('retur_rusak', ?, ?, ?, 0, ?, ?, ?)`,
        [namaBatch.slice(0, 255), batchHash, hasilItems.length, kloterUpdates.size, totalQty, idUser]
      )
      idImport = importRes.insertId
    }

    const catatanLogStok = idImport
      ? [`[Import #${idImport}] ${kategori} (${labelSumber}) — ${tanggalRetur}`, catatan]
          .filter(Boolean)
          .join(' — ')
          .slice(0, 1000)
      : [`[Retur & Rusak] ${kategori} (${labelSumber}) — ${tanggalRetur}`, catatan]
          .filter(Boolean)
          .join(' — ')
          .slice(0, 1000)

    const logStokValues = []
    for (const [idKloter, upd] of kloterUpdates.entries()) {
      const [res] = await conn.query(
        `UPDATE kloter_stok
         SET stok_gudang = stok_gudang - ?, stok_display = stok_display - ?
         WHERE id_kloter = ? AND is_deleted = 0 AND stok_gudang >= ? AND stok_display >= ?`,
        [upd.kurangGudang, upd.kurangDisplay, idKloter, upd.kurangGudang, upd.kurangDisplay]
      )
      if (res.affectedRows !== 1) {
        throw new AppError('Stok kloter berubah saat diproses. Silakan muat ulang lalu coba lagi.', 409)
      }

      const k = upd.kloter
      logStokValues.push([
        idKloter,
        'pengurangan',
        k.stok_gudang_awal,
        k.stok_display_awal,
        k.stok_gudang_awal - upd.kurangGudang,
        k.stok_display_awal - upd.kurangDisplay,
        catatanLogStok,
        idUser,
      ])
    }

    for (let i = 0; i < logStokValues.length; i += CHUNK_SIZE) {
      const chunk = logStokValues.slice(i, i + CHUNK_SIZE)
      await conn.query(
        `INSERT INTO log_stok
           (id_kloter, jenis, stok_gudang_lama, stok_display_lama, stok_gudang_baru, stok_display_baru, catatan, id_user)
         VALUES ?`,
        [chunk]
      )
    }

    const single = hasilItems.length === 1 ? hasilItems[0] : null
    const skuAktivitas = idImport ? 'IMPORT' : single.sku
    const namaAktivitas = idImport
      ? `${kategori} (${labelSumber})`
      : `${single.nama_barang}${single.varian ? ` (${single.varian})` : ''}`

    const keterangan =
      `${kategori} dari ${labelSumber}: ${hasilItems.length} barang (${kloterUpdates.size} kloter FIFO), ` +
      `total -${totalQty} pcs. Tanggal: ${tanggalRetur}.` +
      (catatan ? ` Catatan: ${catatan}` : '')

    await conn.query(
      `INSERT INTO log_aktivitas (jenis, sku, nama_barang, keterangan, oleh)
       VALUES ('retur', ?, ?, ?, ?)`,
      [skuAktivitas.slice(0, 50), namaAktivitas.slice(0, 150), keterangan, userNama || 'Admin']
    )

    return {
      id_import: idImport,
      kategori,
      sumber,
      tanggal_retur: tanggalRetur,
      jumlah_barang: hasilItems.length,
      jumlah_kloter: kloterUpdates.size,
      total_qty: totalQty,
      total_dari_gudang: totalDariGudang,
      total_dari_display: totalDariDisplay,
      items: hasilItems,
    }
  })
}

async function importBatch({
  namaFile,
  hashFile,
  kategori,
  sumber,
  tanggalRetur,
  catatan,
  items,
  idUser,
  userNama,
}) {
  return withTransaction(async (conn) => {
    const existingImport = await findImportByHash(hashFile, conn, { forUpdate: true })
    if (existingImport) {
      throw new AppError(
        `File ini sudah pernah di-import sebagai Retur & Barang Rusak (${existingImport.nama_file}) oleh ${existingImport.nama_user}.`,
        409,
        { existing_import: existingImport }
      )
    }

    const uniqueSkus = [...new Set(items.map((it) => it.sku))]
    const barangBySku = new Map()
    const barangIds = []

    for (let i = 0; i < uniqueSkus.length; i += CHUNK_SIZE) {
      const chunk = uniqueSkus.slice(i, i + CHUNK_SIZE)
      const [rows] = await conn.query(
        'SELECT id_barang, sku, nama_barang, varian, brand FROM barang WHERE is_deleted = 0 AND sku IN (?)',
        [chunk]
      )
      for (const b of rows) {
        const key = String(b.sku).trim().toLowerCase()
        if (!barangBySku.has(key)) {
          barangBySku.set(key, b)
          barangIds.push(Number(b.id_barang))
        }
      }
    }

    const colKondisi = sumber === 'display' ? 'stok_display > 0' : 'stok_gudang > 0'
    const kloterByBarang = new Map()
    for (let i = 0; i < barangIds.length; i += CHUNK_SIZE) {
      const chunk = barangIds.slice(i, i + CHUNK_SIZE)
      const [kloterRows] = await conn.query(
        `SELECT id_kloter, id_barang, nama_kloter, tanggal_kedaluwarsa, stok_gudang, stok_display
         FROM kloter_stok
         WHERE is_deleted = 0 AND ${colKondisi} AND id_barang IN (?)
         ORDER BY id_kloter ASC
         FOR UPDATE`,
        [chunk]
      )
      for (const k of kloterRows) {
        const idB = Number(k.id_barang)
        if (!kloterByBarang.has(idB)) kloterByBarang.set(idB, [])
        kloterByBarang.get(idB).push({
          id_kloter: Number(k.id_kloter),
          id_barang: idB,
          nama_kloter: k.nama_kloter,
          tanggal_kedaluwarsa: k.tanggal_kedaluwarsa,
          stok_gudang_awal: Number(k.stok_gudang || 0),
          stok_display_awal: Number(k.stok_display || 0),
          sisa_gudang: Number(k.stok_gudang || 0),
          sisa_display: Number(k.stok_display || 0),
        })
      }
    }
    for (const [idB, list] of kloterByBarang.entries()) {
      kloterByBarang.set(idB, sortKloterFifo(list))
    }

    const labelSumber = sumber === 'display' ? 'Display' : 'Gudang'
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
      const tersedia = kloters.reduce(
        (s, k) => s + (sumber === 'display' ? k.sisa_display : k.sisa_gudang),
        0
      )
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
          ? `Tidak ada SKU yang dapat dikeluarkan karena ${dilewatiStokKurang.length} SKU memiliki stok ${labelSumber} kurang.`
          : 'Tidak ada SKU terdaftar yang dapat dikeluarkan pada file ini.',
        400,
        { dilewati_stok_kurang: dilewatiStokKurang.slice(0, 50) }
      )
    }

    const [importRes] = await conn.query(
      `INSERT INTO log_import
         (jenis, nama_file, hash_file, jumlah_baris, jumlah_barang_baru, jumlah_kloter, total_qty, id_user)
       VALUES ('retur_rusak', ?, ?, 0, 0, 0, 0, ?)`,
      [namaFile, hashFile, idUser]
    )
    const idImport = importRes.insertId

    const kloterUpdates = new Map()
    let totalQty = 0
    let totalDariGudang = 0
    let totalDariDisplay = 0

    for (const entry of eligible) {
      const alloc = allocateFifoBySumber(entry.kloters, entry.qty, sumber)
      if (alloc.remaining > 0) {
        throw new AppError(`Stok SKU ${entry.barang.sku} tidak mencukupi saat alokasi FIFO.`, 409)
      }
      totalQty += entry.qty
      totalDariGudang += alloc.dariGudangTotal
      totalDariDisplay += alloc.dariDisplayTotal

      for (const a of alloc.allocations) {
        const k = a.kloter
        const prev = kloterUpdates.get(k.id_kloter) || {
          kloter: k,
          kurangGudang: 0,
          kurangDisplay: 0,
        }
        prev.kurangGudang += a.dariGudang
        prev.kurangDisplay += a.dariDisplay
        kloterUpdates.set(k.id_kloter, prev)
      }
    }

    const catatanLogStok = [
      `[Import #${idImport}] ${kategori} (${labelSumber}) — ${tanggalRetur}`,
      catatan,
    ]
      .filter(Boolean)
      .join(' — ')
      .slice(0, 1000)

    const logStokValues = []
    for (const [idKloter, upd] of kloterUpdates.entries()) {
      const [res] = await conn.query(
        `UPDATE kloter_stok
         SET stok_gudang = stok_gudang - ?, stok_display = stok_display - ?
         WHERE id_kloter = ? AND is_deleted = 0 AND stok_gudang >= ? AND stok_display >= ?`,
        [upd.kurangGudang, upd.kurangDisplay, idKloter, upd.kurangGudang, upd.kurangDisplay]
      )
      if (res.affectedRows !== 1) {
        throw new AppError('Stok kloter berubah saat diproses. Silakan coba lagi.', 409)
      }

      const k = upd.kloter
      logStokValues.push([
        idKloter,
        'pengurangan',
        k.stok_gudang_awal,
        k.stok_display_awal,
        k.stok_gudang_awal - upd.kurangGudang,
        k.stok_display_awal - upd.kurangDisplay,
        catatanLogStok,
        idUser,
      ])
    }

    for (let i = 0; i < logStokValues.length; i += CHUNK_SIZE) {
      const chunk = logStokValues.slice(i, i + CHUNK_SIZE)
      await conn.query(
        `INSERT INTO log_stok
           (id_kloter, jenis, stok_gudang_lama, stok_display_lama, stok_gudang_baru, stok_display_baru, catatan, id_user)
         VALUES ?`,
        [chunk]
      )
    }

    const jumlahKloter = kloterUpdates.size
    await conn.query(
      `UPDATE log_import
       SET jumlah_baris = ?, jumlah_kloter = ?, total_qty = ?
       WHERE id_import = ?`,
      [eligible.length, jumlahKloter, totalQty, idImport]
    )

    const keteranganBatch =
      `Import ${kategori} dari ${labelSumber} ("${namaFile}"): ${eligible.length} SKU (${jumlahKloter} kloter FIFO), ` +
      `total -${totalQty} pcs. Tanggal: ${tanggalRetur}.` +
      (dilewatiStokKurang.length > 0 ? ` ${dilewatiStokKurang.length} SKU dilewati karena stok kurang.` : '') +
      (catatan ? ` Catatan: ${catatan}` : '')

    await conn.query(
      `INSERT INTO log_aktivitas (jenis, sku, nama_barang, keterangan, oleh)
       VALUES ('retur', 'IMPORT', ?, ?, ?)`,
      [namaFile.slice(0, 150), keteranganBatch, userNama || 'Admin']
    )

    return {
      id_import: idImport,
      nama_file: namaFile,
      kategori,
      sumber,
      tanggal_retur: tanggalRetur,
      jumlah_sku: eligible.length,
      jumlah_kloter: jumlahKloter,
      total_qty: totalQty,
      total_dari_gudang: totalDariGudang,
      total_dari_display: totalDariDisplay,
      dilewati_tidak_terdaftar: dilewatiTidakTerdaftar,
      dilewati_stok_kurang: dilewatiStokKurang,
    }
  })
}

module.exports = {
  KATEGORI_VALID,
  SUMBER_VALID,
  findImportByHash,
  checkImportPreview,
  returBatch,
  importBatch,
}
