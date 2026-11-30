const pool = require('../config/db')
const AppError = require('../utils/AppError')
const { escapeLike, withTransaction } = require('../utils/helpers')

async function create(conn, { idKloter, jumlah, tanggalMasuk, lokasiRak, catatan, idUser, idImport = null }) {
  const [result] = await conn.query(
    `INSERT INTO log_barang_masuk (id_kloter, jumlah, tanggal_masuk, lokasi_rak, catatan, id_user, id_import)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [idKloter, jumlah, tanggalMasuk, lokasiRak, catatan, idUser, idImport]
  )
  return result.insertId
}

async function findImportByHash(hashFile, db = pool) {
  const [rows] = await db.query(
    `SELECT i.id_import, i.jenis, i.nama_file, i.hash_file,
            i.jumlah_baris, i.jumlah_barang_baru, i.jumlah_kloter, i.total_qty,
            i.created_at, u.nama AS nama_user
     FROM log_import i
     JOIN users u ON u.id_user = i.id_user
     WHERE i.hash_file = ?
     LIMIT 1`,
    [hashFile]
  )
  return rows[0] || null
}

function formatDuplicateImportMessage(existing) {
  const jenisLabel = existing.jenis === 'penjualan' ? 'Import Penjualan' : 'Barang Masuk'
  const tanggal = existing.created_at
    ? new Intl.DateTimeFormat('id-ID', {
        timeZone: process.env.APP_TIMEZONE || 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(existing.created_at))
    : '-'
  return `File ini sudah pernah di-import sebagai ${jenisLabel} (${existing.nama_file}) oleh ${existing.nama_user} pada ${tanggal}.`
}

async function importBatch({ namaFile, hashFile, tanggalMasuk, items, idUser, userNama }) {
  return withTransaction(async (conn) => {
    const existingImport = await findImportByHash(hashFile, conn)
    if (existingImport) {
      throw new AppError(formatDuplicateImportMessage(existingImport), 409, {
        existing_import: existingImport,
      })
    }

    const [barangRows] = await conn.query(
      'SELECT id_barang, sku, nama_barang, varian, brand, is_deleted FROM barang FOR UPDATE'
    )
    const skuMap = new Map()
    const brandMap = new Map()

    for (const row of barangRows) {
      skuMap.set(String(row.sku).trim().toLowerCase(), row)
      if (row.is_deleted === 0 && row.brand) {
        const key = String(row.brand).trim().toLowerCase()
        if (key && !brandMap.has(key)) {
          brandMap.set(key, String(row.brand).trim())
        }
      }
    }

    const [kloterMaxRows] = await conn.query(
      `SELECT id_barang,
              COALESCE(MAX(CAST(SUBSTRING_INDEX(nama_kloter, ' ', -1) AS UNSIGNED)), 0) AS maks
       FROM kloter_stok
       GROUP BY id_barang`
    )
    const maxKloterMap = new Map()
    for (const row of kloterMaxRows) {
      maxKloterMap.set(Number(row.id_barang), Number(row.maks || 0))
    }

    let idImport
    try {
      const [importResult] = await conn.query(
        `INSERT INTO log_import
           (jenis, nama_file, hash_file, jumlah_baris, jumlah_barang_baru, jumlah_kloter, total_qty, id_user)
         VALUES ('barang_masuk', ?, ?, 0, 0, 0, 0, ?)`,
        [namaFile, hashFile, idUser]
      )
      idImport = importResult.insertId
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') {
        const dup = await findImportByHash(hashFile, conn)
        throw new AppError(
          dup ? formatDuplicateImportMessage(dup) : 'File ini sudah pernah di-import sebelumnya.',
          409,
          dup ? { existing_import: dup } : null
        )
      }
      throw err
    }

    let jumlahBarangBaru = 0
    let jumlahBarangLama = 0
    let jumlahKloter = 0
    let jumlahStokNol = 0
    let totalQty = 0
    const rowErrors = []

    for (const item of items) {
      const skuKey = item.sku.toLowerCase()
      let record = skuMap.get(skuKey)
      let idBarang

      if (record && Number(record.is_deleted) === 0) {
        idBarang = Number(record.id_barang)
        jumlahBarangLama += 1
      } else {
        if (!item.nama_barang) {
          rowErrors.push({
            row: item.row_number,
            sku: item.sku,
            message: 'Nama produk wajib diisi untuk SKU baru.',
          })
          continue
        }

        let brandFinal = item.brand
        if (brandFinal) {
          const brandKey = brandFinal.toLowerCase()
          if (brandMap.has(brandKey)) {
            brandFinal = brandMap.get(brandKey)
          } else {
            brandMap.set(brandKey, brandFinal)
          }
        }

        if (record && Number(record.is_deleted) === 1) {
          idBarang = Number(record.id_barang)
          await conn.query(
            `UPDATE barang
             SET is_deleted = 0, nama_barang = ?, varian = ?, brand = ?
             WHERE id_barang = ?`,
            [item.nama_barang, item.varian, brandFinal, idBarang]
          )
          record = {
            id_barang: idBarang,
            sku: record.sku,
            nama_barang: item.nama_barang,
            varian: item.varian,
            brand: brandFinal,
            is_deleted: 0,
          }
          skuMap.set(skuKey, record)
          jumlahBarangBaru += 1
        } else {
          const [insertBarang] = await conn.query(
            `INSERT INTO barang (sku, nama_barang, varian, brand, foto_url)
             VALUES (?, ?, ?, ?, NULL)`,
            [item.sku, item.nama_barang, item.varian, brandFinal]
          )
          idBarang = Number(insertBarang.insertId)
          record = {
            id_barang: idBarang,
            sku: item.sku,
            nama_barang: item.nama_barang,
            varian: item.varian,
            brand: brandFinal,
            is_deleted: 0,
          }
          skuMap.set(skuKey, record)
          jumlahBarangBaru += 1
        }
      }

      if (item.qty > 0) {
        const nextNomor = (maxKloterMap.get(idBarang) || 0) + 1
        maxKloterMap.set(idBarang, nextNomor)
        const namaKloter = `Kloter ${nextNomor}`

        const [insertKloter] = await conn.query(
          `INSERT INTO kloter_stok
             (id_barang, nama_kloter, tanggal_kedaluwarsa, stok_gudang, stok_display)
           VALUES (?, ?, ?, ?, 0)`,
          [idBarang, namaKloter, item.tanggal_kedaluwarsa, item.qty]
        )

        const catatanPrefix = `Import Excel: ${namaFile}`
        const catatanFinal = item.catatan
          ? `${catatanPrefix} — ${item.catatan}`.slice(0, 1000)
          : catatanPrefix.slice(0, 1000)

        await create(conn, {
          idKloter: Number(insertKloter.insertId),
          jumlah: item.qty,
          tanggalMasuk,
          lokasiRak: null,
          catatan: catatanFinal,
          idUser,
          idImport,
        })

        jumlahKloter += 1
        totalQty += item.qty
      } else {
        jumlahStokNol += 1
      }
    }

    if (rowErrors.length > 0) {
      throw new AppError(
        `Terdapat ${rowErrors.length} baris yang gagal divalidasi. Semua perubahan dibatalkan.`,
        400,
        { errors: rowErrors.slice(0, 50) }
      )
    }

    await conn.query(
      `UPDATE log_import
       SET jumlah_baris = ?, jumlah_barang_baru = ?, jumlah_kloter = ?, total_qty = ?
       WHERE id_import = ?`,
      [items.length, jumlahBarangBaru, jumlahKloter, totalQty, idImport]
    )

    const keteranganImport =
      `Import Excel "${namaFile}": ${items.length} baris diproses ` +
      `(${jumlahBarangBaru} barang baru, ${jumlahKloter} kloter dibuat, ` +
      `${jumlahStokNol} stok 0, total +${totalQty} pcs).`

    await conn.query(
      `INSERT INTO log_aktivitas (jenis, sku, nama_barang, keterangan, oleh)
       VALUES ('masuk', 'IMPORT', ?, ?, ?)`,
      [namaFile.slice(0, 150), keteranganImport, userNama || 'Admin']
    )

    return {
      id_import: idImport,
      nama_file: namaFile,
      tanggal_masuk: tanggalMasuk,
      jumlah_baris: items.length,
      jumlah_barang_baru: jumlahBarangBaru,
      jumlah_barang_lama: jumlahBarangLama,
      jumlah_kloter: jumlahKloter,
      jumlah_stok_nol: jumlahStokNol,
      total_qty: totalQty,
    }
  })
}

function buildFilter({ idBarang, idKloter, dari, sampai, search }) {
  const where = []
  const params = []
  if (idBarang) {
    where.push('k.id_barang = ?')
    params.push(idBarang)
  }
  if (idKloter) {
    where.push('m.id_kloter = ?')
    params.push(idKloter)
  }
  if (dari) {
    where.push('m.tanggal_masuk >= ?')
    params.push(dari)
  }
  if (sampai) {
    where.push('m.tanggal_masuk <= ?')
    params.push(sampai)
  }
  if (search) {
    const like = `%${escapeLike(search)}%`
    where.push('(b.sku LIKE ? OR b.nama_barang LIKE ? OR k.nama_kloter LIKE ?)')
    params.push(like, like, like)
  }
  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params }
}

const FROM_JOIN = `
  FROM log_barang_masuk m
  JOIN kloter_stok k ON k.id_kloter = m.id_kloter
  JOIN barang b      ON b.id_barang = k.id_barang
  JOIN users u       ON u.id_user   = m.id_user`

async function findAll(filters, { limit, offset }, db = pool) {
  const { clause, params } = buildFilter(filters)

  const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total ${FROM_JOIN} ${clause}`, params)

  const [rows] = await db.query(
    `SELECT m.id_masuk, m.id_kloter, k.nama_kloter, k.tanggal_kedaluwarsa,
            b.id_barang, b.sku, b.nama_barang, b.varian, b.brand,
            m.jumlah, m.tanggal_masuk, m.lokasi_rak, m.catatan,
            m.id_user, u.nama AS nama_user, m.created_at
     ${FROM_JOIN}
     ${clause}
     ORDER BY m.tanggal_masuk DESC, m.id_masuk DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  )

  return { items: rows, totalItems: Number(total) }
}

module.exports = { create, findAll, findImportByHash, importBatch }
