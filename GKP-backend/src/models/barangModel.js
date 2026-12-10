const pool = require('../config/db');
const { escapeLike } = require('../utils/helpers');

// ==========================================
// CRUD BARANG
// ==========================================

async function getAll({ q = '', brand = '', varian = '', limit = 500, offset = 0 } = {}) {
  const where = ['b.is_deleted = 0'];
  const params = [];

  const qTerms = String(q || '').trim().split(/\s+/).filter(Boolean);
  for (const term of qTerms) {
    const like = `%${escapeLike(term)}%`;
    where.push('(b.sku LIKE ? OR b.nama_barang LIKE ? OR b.varian LIKE ? OR b.brand LIKE ?)');
    params.push(like, like, like, like);
  }

  const brandTerms = String(brand || '').trim().split(/\s+/).filter(Boolean);
  for (const term of brandTerms) {
    where.push('b.brand LIKE ?');
    params.push(`%${escapeLike(term)}%`);
  }

  const varianTerms = String(varian || '').trim().split(/\s+/).filter(Boolean);
  for (const term of varianTerms) {
    where.push('b.varian LIKE ?');
    params.push(`%${escapeLike(term)}%`);
  }

  const whereSql = where.join(' AND ');

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM barang b WHERE ${whereSql}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT
      b.id_barang,
      b.sku,
      b.nama_barang,
      b.varian,
      b.brand,
      b.foto_url,
      COALESCE(SUM(k.stok_gudang), 0) AS stok_gudang,
      COALESCE(SUM(k.stok_display), 0) AS stok_display,
      COALESCE(SUM(k.stok_gudang + k.stok_display), 0) AS total_stok
    FROM barang b
    LEFT JOIN kloter_stok k ON b.id_barang = k.id_barang AND k.is_deleted = 0
    WHERE ${whereSql}
    GROUP BY b.id_barang
    ORDER BY b.id_barang DESC
    LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const idList = rows.map((r) => Number(r.id_barang));
  const kloterByBarang = new Map();

  if (idList.length > 0) {
    const [kloterRows] = await pool.query(
      `SELECT
         k.id_kloter,
         k.id_barang,
         k.nama_kloter,
         CAST(SUBSTRING_INDEX(k.nama_kloter, ' ', -1) AS UNSIGNED) AS nomor,
         k.tanggal_kedaluwarsa,
         k.stok_gudang,
         k.stok_display,
         COALESCE(SUM(m.jumlah), k.stok_gudang + k.stok_display) AS jumlah_awal,
         MIN(m.tanggal_masuk) AS tanggal_masuk,
         MAX(m.lokasi_rak) AS lokasi_rak,
         MAX(m.catatan) AS catatan
       FROM kloter_stok k
       LEFT JOIN log_barang_masuk m ON m.id_kloter = k.id_kloter
       WHERE k.id_barang IN (?) AND k.is_deleted = 0
       GROUP BY k.id_kloter
       ORDER BY k.id_barang, nomor ASC, k.id_kloter ASC`,
      [idList]
    );

    for (const k of kloterRows) {
      const list = kloterByBarang.get(Number(k.id_barang)) || [];

      list.push({
        id: Number(k.id_kloter),
        nomor: Number(k.nomor) || 0,
        jumlahAwal: Number(k.jumlah_awal || 0),
        stokGudang: Number(k.stok_gudang || 0),
        stokDisplay: Number(k.stok_display || 0),
        tanggalMasuk: k.tanggal_masuk,
        tanggalKadaluarsa: k.tanggal_kedaluwarsa,
        lokasiRak: k.lokasi_rak || '',
        catatan: k.catatan || ''
      });

      kloterByBarang.set(Number(k.id_barang), list);
    }
  }

  return {
    data: rows.map(item => ({
      ...item,
      kloter: kloterByBarang.get(Number(item.id_barang)) || []
    })),
    total: Number(total || 0),
  };
}

async function getById(id) {
  const [rows] = await pool.query(
    `SELECT
      b.*,
      COALESCE(SUM(k.stok_gudang), 0) AS stok_gudang,
      COALESCE(SUM(k.stok_display), 0) AS stok_display,
      COALESCE(SUM(k.stok_gudang + k.stok_display), 0) AS total_stok
    FROM barang b
    LEFT JOIN kloter_stok k ON b.id_barang = k.id_barang AND k.is_deleted = 0
    WHERE b.id_barang = ? AND b.is_deleted = 0
    GROUP BY b.id_barang`,
    [id]
  );

  return rows[0] || null;
}

async function create(data) {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO barang (sku, nama_barang, varian, brand, foto_url)
       VALUES (?, ?, ?, ?, ?)`,
      [data.sku, data.nama, data.varian || null, data.brand || null, data.foto]
    );

    const namaLog = data.varian ? `${data.nama} (${data.varian})` : data.nama;

    await conn.query(
      `INSERT INTO log_aktivitas
       (jenis, sku, nama_barang, keterangan, oleh)
       VALUES (?, ?, ?, ?, ?)`,
      [
        'barang',
        data.sku,
        namaLog,
        'Menambahkan data barang baru.',
        data.oleh
      ]
    );

    await conn.commit();
    return result.insertId;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function update(id, data) {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT * FROM barang WHERE id_barang = ? AND is_deleted = 0 FOR UPDATE',
      [id]
    );

    if (rows.length === 0) {
      await conn.rollback();
      return false;
    }

    await conn.query(
      `UPDATE barang
       SET sku = ?, nama_barang = ?, varian = ?, brand = ?, foto_url = ?
       WHERE id_barang = ?`,
      [data.sku, data.nama, data.varian || null, data.brand || null, data.foto, id]
    );

    const namaLog = data.varian ? `${data.nama} (${data.varian})` : data.nama;

    await conn.query(
      `INSERT INTO log_aktivitas
       (jenis, sku, nama_barang, keterangan, oleh)
       VALUES (?, ?, ?, ?, ?)`,
      [
        'barang',
        data.sku,
        namaLog,
        'Memperbarui data barang.',
        data.oleh
      ]
    );

    await conn.commit();
    return true;
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      // Abaikan jika koneksi sudah terputus (mis. ECONNRESET)
    }
    if (error.code === 'ECONNRESET' || error.code === 'ER_NET_PACKET_TOO_LARGE') {
      const AppError = require('../utils/AppError');
      throw new AppError(
        'Ukuran foto melebihi batas paket database MySQL. Pilih atau kompres foto agar lebih kecil.',
        413
      );
    }
    throw error;
  } finally {
    if (conn.connection && conn.connection.stream && conn.connection.stream.destroyed) {
      conn.destroy();
    } else {
      conn.release();
    }
  }
}

async function softDelete(id, oleh) {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT * FROM barang WHERE id_barang = ? AND is_deleted = 0 FOR UPDATE',
      [id]
    );

    if (rows.length === 0) {
      await conn.rollback();
      return false;
    }

    const barang = rows[0];
    const namaLog = barang.varian ? `${barang.nama_barang} (${barang.varian})` : barang.nama_barang;

    await conn.query(
      `INSERT INTO log_aktivitas
       (jenis, sku, nama_barang, keterangan, oleh)
       VALUES (?, ?, ?, ?, ?)`,
      [
        'barang',
        barang.sku,
        namaLog,
        'Menghapus data barang.',
        oleh
      ]
    );

    await conn.query(
      'UPDATE barang SET is_deleted = 1 WHERE id_barang = ?',
      [id]
    );

    await conn.commit();
    return true;
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      // Abaikan jika koneksi sudah terputus (mis. ECONNRESET)
    }
    throw error;
  } finally {
    if (conn.connection && conn.connection.stream && conn.connection.stream.destroyed) {
      conn.destroy();
    } else {
      conn.release();
    }
  }
}

// ==========================================
// FUNGSI PENCATATAN GUDANG
// ==========================================

async function findActiveById(idBarang, db = pool) {
  const [rows] = await db.query(
    `SELECT id_barang, sku, nama_barang, varian, brand
     FROM barang
     WHERE id_barang = ? AND is_deleted = 0
     LIMIT 1`,
    [idBarang]
  );

  return rows[0] || null;
}

async function lockActiveById(conn, idBarang) {
  const [rows] = await conn.query(
    `SELECT id_barang, sku, nama_barang, varian, brand
     FROM barang
     WHERE id_barang = ? AND is_deleted = 0
     FOR UPDATE`,
    [idBarang]
  );

  return rows[0] || null;
}

// ==========================================
// EXPORT SEMUA FUNGSI
// ==========================================

module.exports = {
  // CRUD barang
  getAll,
  getById,
  create,
  update,
  softDelete,

  // Pencatatan gudang
  findActiveById,
  lockActiveById
};
