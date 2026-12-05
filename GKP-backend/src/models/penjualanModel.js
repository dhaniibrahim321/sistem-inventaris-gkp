const pool = require('../config/db')
const AppError = require('../utils/AppError')
const { withTransaction } = require('../utils/helpers')

const CHUNK_SIZE = 500

async function checkImportPreview({ hashFile, orderNos = [], skus = [] }) {
  let previousImports = []
  if (hashFile) {
    const [impRows] = await pool.query(
      `SELECT i.id_import, i.nama_file, i.jumlah_baris, i.jumlah_kloter, i.total_qty,
              i.created_at, u.nama AS nama_user
       FROM log_import i
       JOIN users u ON u.id_user = i.id_user
       WHERE i.hash_file = ? AND i.jenis = 'penjualan'
       ORDER BY i.created_at DESC
       LIMIT 5`,
      [hashFile]
    )
    previousImports = impRows
  }

  const existingOrderSkus = []
  const uniqueOrders = [...new Set(orderNos.filter(Boolean))]
  for (let i = 0; i < uniqueOrders.length; i += CHUNK_SIZE) {
    const chunk = uniqueOrders.slice(i, i + CHUNK_SIZE)
    const [rows] = await pool.query(
      `SELECT DISTINCT order_no, sku
       FROM log_penjualan
       WHERE order_no IN (?)`,
      [chunk]
    )
    for (const row of rows) {
      const key = `${String(row.order_no).trim().toLowerCase()}||${String(row.sku).trim().toLowerCase()}`
      existingOrderSkus.push(key)
    }
  }

  const stockBySku = {}
  const uniqueSkus = [...new Set(skus.filter(Boolean))]
  for (let i = 0; i < uniqueSkus.length; i += CHUNK_SIZE) {
    const chunk = uniqueSkus.slice(i, i + CHUNK_SIZE)
    const [rows] = await pool.query(
      `SELECT b.id_barang, b.sku, b.nama_barang, b.varian, b.brand,
              COALESCE(SUM(k.stok_gudang), 0) AS stok_gudang,
              COALESCE(SUM(k.stok_display), 0) AS stok_display,
              COUNT(k.id_kloter) AS jumlah_kloter
       FROM barang b
       LEFT JOIN kloter_stok k ON k.id_barang = b.id_barang AND k.is_deleted = 0
       WHERE b.is_deleted = 0 AND b.sku IN (?)
       GROUP BY b.id_barang, b.sku, b.nama_barang, b.varian, b.brand`,
      [chunk]
    )
    for (const row of rows) {
      const key = String(row.sku).trim().toLowerCase()
      stockBySku[key] = {
        id_barang: Number(row.id_barang),
        sku: row.sku,
        nama_barang: row.nama_barang,
        varian: row.varian || '',
        brand: row.brand || '',
        stok_gudang: Number(row.stok_gudang || 0),
        stok_display: Number(row.stok_display || 0),
        jumlah_kloter: Number(row.jumlah_kloter || 0),
      }
    }
  }

  return {
    previous_imports: previousImports,
    existing_order_skus: [...new Set(existingOrderSkus)],
    stock_by_sku: stockBySku,
  }
}

async function importBatch({ namaFile, hashFile, items, idUser, userNama }) {
  return withTransaction(async (conn) => {
    const mergedPayloadMap = new Map()
    for (const item of items) {
      const pairKey = `${item.order_no.toLowerCase()}||${item.sku.toLowerCase()}`
      const existing = mergedPayloadMap.get(pairKey)
      if (existing) {
        existing.qty += item.qty
      } else {
        mergedPayloadMap.set(pairKey, { ...item })
      }
    }
    const dedupedItems = [...mergedPayloadMap.values()]

    const uniqueOrderNos = [...new Set(dedupedItems.map((it) => it.order_no))]
    const alreadyImportedSet = new Set()
    for (let i = 0; i < uniqueOrderNos.length; i += CHUNK_SIZE) {
      const chunk = uniqueOrderNos.slice(i, i + CHUNK_SIZE)
      const [rows] = await conn.query(
        `SELECT DISTINCT order_no, sku
         FROM log_penjualan
         WHERE order_no IN (?)
         FOR UPDATE`,
        [chunk]
      )
      for (const row of rows) {
        alreadyImportedSet.add(
          `${String(row.order_no).trim().toLowerCase()}||${String(row.sku).trim().toLowerCase()}`
        )
      }
    }

    let dilewatiDuplikat = 0
    const freshItems = []
    for (const item of dedupedItems) {
      const pairKey = `${item.order_no.toLowerCase()}||${item.sku.toLowerCase()}`
      if (alreadyImportedSet.has(pairKey)) {
        dilewatiDuplikat += 1
      } else {
        freshItems.push(item)
      }
    }

    if (freshItems.length === 0) {
      throw new AppError(
        'Semua transaksi penjualan pada file ini sudah pernah di-import sebelumnya.',
        409
      )
    }

    const uniqueSkus = [...new Set(freshItems.map((it) => it.sku))]
    const barangBySkuKey = new Map()
    const barangIds = []

    for (let i = 0; i < uniqueSkus.length; i += CHUNK_SIZE) {
      const chunk = uniqueSkus.slice(i, i + CHUNK_SIZE)
      const [rows] = await conn.query(
        `SELECT id_barang, sku, nama_barang, varian, brand
         FROM barang
         WHERE is_deleted = 0 AND sku IN (?)
         FOR UPDATE`,
        [chunk]
      )
      for (const row of rows) {
        const key = String(row.sku).trim().toLowerCase()
        if (!barangBySkuKey.has(key)) {
          barangBySkuKey.set(key, {
            id_barang: Number(row.id_barang),
            sku: row.sku,
            nama_barang: row.nama_barang,
            varian: row.varian || '',
            brand: row.brand || '',
          })
          barangIds.push(Number(row.id_barang))
        }
      }
    }

    const kloterByBarang = new Map()
    for (let i = 0; i < barangIds.length; i += CHUNK_SIZE) {
      const chunk = barangIds.slice(i, i + CHUNK_SIZE)
      const [rows] = await conn.query(
        `SELECT id_kloter, id_barang, nama_kloter, tanggal_kedaluwarsa, stok_gudang, stok_display
         FROM kloter_stok
         WHERE id_barang IN (?) AND is_deleted = 0
         ORDER BY (tanggal_kedaluwarsa IS NULL) ASC, tanggal_kedaluwarsa ASC, id_kloter ASC
         FOR UPDATE`,
        [chunk]
      )
      for (const row of rows) {
        const idBarang = Number(row.id_barang)
        if (!kloterByBarang.has(idBarang)) {
          kloterByBarang.set(idBarang, [])
        }
        kloterByBarang.get(idBarang).push({
          id_kloter: Number(row.id_kloter),
          id_barang: idBarang,
          nama_kloter: row.nama_kloter,
          tanggal_kedaluwarsa: row.tanggal_kedaluwarsa,
          stok_gudang: Number(row.stok_gudang || 0),
          stok_display: Number(row.stok_display || 0),
          sisa_display: Number(row.stok_display || 0),
        })
      }
    }

    const linesBySkuKey = new Map()
    for (const item of freshItems) {
      const key = item.sku.toLowerCase()
      if (!linesBySkuKey.has(key)) {
        linesBySkuKey.set(key, [])
      }
      linesBySkuKey.get(key).push(item)
    }

    let dilewatiTidakTerdaftar = 0
    const dilewatiStokKurang = []
    const eligibleSkus = []

    for (const [skuKey, lines] of linesBySkuKey.entries()) {
      const barang = barangBySkuKey.get(skuKey)
      if (!barang) {
        dilewatiTidakTerdaftar += lines.length
        continue
      }

      const kloters = kloterByBarang.get(barang.id_barang) || []
      const totalDisplay = kloters.reduce((sum, k) => sum + k.stok_display, 0)
      const totalGudang = kloters.reduce((sum, k) => sum + k.stok_gudang, 0)
      const totalQtyNeeded = lines.reduce((sum, ln) => sum + ln.qty, 0)

      if (totalDisplay < totalQtyNeeded) {
        dilewatiStokKurang.push({
          sku: barang.sku,
          nama_barang: barang.nama_barang,
          varian: barang.varian,
          qty_terjual: totalQtyNeeded,
          stok_display: totalDisplay,
          stok_gudang: totalGudang,
          jumlah_transaksi: lines.length,
        })
        continue
      }

      lines.sort((a, b) => {
        const ta = a.waktu_order || a.tanggal_penjualan || ''
        const tb = b.waktu_order || b.tanggal_penjualan || ''
        if (ta !== tb) return ta.localeCompare(tb)
        return a.order_no.localeCompare(b.order_no)
      })

      eligibleSkus.push({ barang, kloters, lines })
    }

    if (eligibleSkus.length === 0) {
      throw new AppError(
        dilewatiStokKurang.length > 0
          ? `Tidak ada SKU yang dapat diproses karena ${dilewatiStokKurang.length} SKU memiliki stok display kurang. Pindahkan stok dari Gudang ke Display terlebih dahulu.`
          : 'Tidak ada SKU terdaftar yang dapat diproses pada file penjualan ini.',
        400,
        { dilewati_stok_kurang: dilewatiStokKurang.slice(0, 50) }
      )
    }

    const [importResult] = await conn.query(
      `INSERT INTO log_import
         (jenis, nama_file, hash_file, jumlah_baris, jumlah_barang_baru, jumlah_kloter, total_qty, id_user)
       VALUES ('penjualan', ?, ?, 0, 0, 0, 0, ?)`,
      [namaFile, hashFile, idUser]
    )
    const idImport = importResult.insertId

    const kloterDeductions = new Map()
    const logPenjualanValues = []
    let jumlahTransaksi = 0
    let totalQty = 0
    let tanggalAwal = null
    let tanggalAkhir = null

    for (const { barang, kloters, lines } of eligibleSkus) {
      let kloterIdx = 0
      for (const line of lines) {
        let remaining = line.qty
        while (remaining > 0 && kloterIdx < kloters.length) {
          const kloter = kloters[kloterIdx]
          if (kloter.sisa_display <= 0) {
            kloterIdx += 1
            continue
          }
          const take = Math.min(remaining, kloter.sisa_display)
          kloter.sisa_display -= take
          remaining -= take

          kloterDeductions.set(
            kloter.id_kloter,
            (kloterDeductions.get(kloter.id_kloter) || 0) + take
          )

          logPenjualanValues.push([
            idImport,
            line.order_no,
            barang.id_barang,
            kloter.id_kloter,
            barang.sku,
            take,
            line.tanggal_penjualan,
            line.waktu_order || null,
            idUser,
          ])

          if (kloter.sisa_display === 0) {
            kloterIdx += 1
          }
        }

        if (remaining > 0) {
          throw new AppError(
            `Stok display SKU ${barang.sku} tidak mencukupi saat alokasi FIFO.`,
            409
          )
        }

        jumlahTransaksi += 1
        totalQty += line.qty
        if (!tanggalAwal || line.tanggal_penjualan < tanggalAwal) {
          tanggalAwal = line.tanggal_penjualan
        }
        if (!tanggalAkhir || line.tanggal_penjualan > tanggalAkhir) {
          tanggalAkhir = line.tanggal_penjualan
        }
      }
    }

    for (const [idKloter, jumlahPotong] of kloterDeductions.entries()) {
      const [upd] = await conn.query(
        `UPDATE kloter_stok
         SET stok_display = stok_display - ?
         WHERE id_kloter = ? AND stok_display >= ?`,
        [jumlahPotong, idKloter, jumlahPotong]
      )
      if (upd.affectedRows !== 1) {
        throw new AppError('Gagal memperbarui stok display karena perubahan stok bersamaan.', 409)
      }
    }

    for (let i = 0; i < logPenjualanValues.length; i += CHUNK_SIZE) {
      const chunk = logPenjualanValues.slice(i, i + CHUNK_SIZE)
      await conn.query(
        `INSERT INTO log_penjualan
           (id_import, order_no, id_barang, id_kloter, sku, jumlah, tanggal_penjualan, waktu_order, id_user)
         VALUES ?`,
        [chunk]
      )
    }

    const jumlahKloterTerpotong = kloterDeductions.size

    await conn.query(
      `UPDATE log_import
       SET jumlah_baris = ?, jumlah_barang_baru = 0, jumlah_kloter = ?, total_qty = ?
       WHERE id_import = ?`,
      [jumlahTransaksi, jumlahKloterTerpotong, totalQty, idImport]
    )

    const rentangTgl =
      tanggalAwal && tanggalAkhir && tanggalAwal !== tanggalAkhir
        ? `${tanggalAwal} s.d. ${tanggalAkhir}`
        : tanggalAwal || '-'

    const keteranganImport =
      `Import Penjualan "${namaFile}" (${rentangTgl}): ` +
      `${jumlahTransaksi} transaksi (${eligibleSkus.length} SKU, ${jumlahKloterTerpotong} kloter FIFO), ` +
      `total -${totalQty} pcs dari stok display.` +
      (dilewatiStokKurang.length > 0
        ? ` ${dilewatiStokKurang.length} SKU dilewati karena stok display kurang.`
        : '')

    await conn.query(
      `INSERT INTO log_aktivitas (jenis, sku, nama_barang, keterangan, oleh)
       VALUES ('penjualan', 'IMPORT', ?, ?, ?)`,
      [namaFile.slice(0, 150), keteranganImport, userNama || 'Admin']
    )

    return {
      id_import: idImport,
      nama_file: namaFile,
      jumlah_transaksi: jumlahTransaksi,
      jumlah_sku: eligibleSkus.length,
      jumlah_kloter: jumlahKloterTerpotong,
      total_qty: totalQty,
      dilewati_duplikat: dilewatiDuplikat,
      dilewati_tidak_terdaftar: dilewatiTidakTerdaftar,
      dilewati_stok_kurang: dilewatiStokKurang,
      tanggal_awal: tanggalAwal,
      tanggal_akhir: tanggalAkhir,
    }
  })
}

module.exports = {
  checkImportPreview,
  importBatch,
}
