const pool = require('../config/db')
const AppError = require('../utils/AppError')
const { escapeLike } = require('../utils/helpers')

async function getAll() {
  const [rows] = await pool.query(`
    SELECT id, tanggal, waktu, jenis, sku, nama, jumlah, keterangan, oleh, tanggalTransaksi, dibuatPada, importId, importJenis
    FROM (
      SELECT
        CONCAT('aktivitas-', id_aktivitas) AS id,
        DATE_FORMAT(created_at, '%Y-%m-%d') AS tanggal,
        DATE_FORMAT(created_at, '%H:%i') AS waktu,
        jenis,
        sku,
        nama_barang AS nama,
        NULL AS jumlah,
        keterangan,
        oleh,
        DATE_FORMAT(created_at, '%Y-%m-%d') AS tanggalTransaksi,
        UNIX_TIMESTAMP(created_at) * 1000 AS dibuatPada,
        NULL AS importId,
        NULL AS importJenis,
        created_at AS sort_at
      FROM log_aktivitas
      WHERE NOT (sku = 'IMPORT' AND jenis IN ('masuk', 'penjualan', 'pergerakan', 'transfer'))
      UNION ALL
      SELECT
        CONCAT('import-', li.id_import) AS id,
        DATE_FORMAT(li.created_at, '%Y-%m-%d') AS tanggal,
        DATE_FORMAT(li.created_at, '%H:%i') AS waktu,
        CASE li.jenis
          WHEN 'penjualan' THEN 'penjualan'
          WHEN 'pergerakan' THEN 'pergerakan'
          WHEN 'transfer_cabang' THEN 'transfer'
          ELSE 'masuk'
        END AS jenis,
        'IMPORT' AS sku,
        li.nama_file AS nama,
        li.total_qty AS jumlah,
        CASE li.jenis
          WHEN 'penjualan' THEN CONCAT(
            'Import Penjualan "', li.nama_file, '": ',
            li.jumlah_baris, ' transaksi (', li.jumlah_kloter, ' kloter FIFO), total -',
            li.total_qty, ' pcs dari stok display.'
          )
          WHEN 'barang_masuk' THEN CONCAT(
            'Import Excel "', li.nama_file, '": ',
            li.jumlah_baris, ' baris diproses (',
            li.jumlah_barang_baru, ' barang baru, ',
            li.jumlah_kloter, ' kloter dibuat, total +',
            li.total_qty, ' pcs).'
          )
          WHEN 'pergerakan' THEN CONCAT(
            'Import Pergerakan "', li.nama_file, '": ',
            li.jumlah_baris, ' SKU (',
            li.jumlah_kloter, ' kloter FIFO), total +',
            li.total_qty, ' pcs dipindahkan dari Gudang ke Display.'
          )
          WHEN 'transfer_cabang' THEN CONCAT(
            'Import Transfer Cabang "', li.nama_file, '": ',
            li.jumlah_baris, ' SKU (',
            li.jumlah_kloter, ' kloter FIFO), total -',
            li.total_qty, ' pcs dikirim ke cabang.'
          )
          ELSE CONCAT(
            'Import Excel "', li.nama_file, '": ',
            li.jumlah_baris, ' baris diproses (',
            li.jumlah_kloter, ' kloter, total ',
            li.total_qty, ' pcs).'
          )
        END AS keterangan,
        u.nama AS oleh,
        DATE_FORMAT(li.created_at, '%Y-%m-%d') AS tanggalTransaksi,
        UNIX_TIMESTAMP(li.created_at) * 1000 AS dibuatPada,
        li.id_import AS importId,
        li.jenis AS importJenis,
        li.created_at AS sort_at
      FROM log_import li
      JOIN users u ON u.id_user = li.id_user
      UNION ALL
      SELECT
        CONCAT('masuk-', m.id_masuk) AS id,
        DATE_FORMAT(m.created_at, '%Y-%m-%d') AS tanggal,
        DATE_FORMAT(m.created_at, '%H:%i') AS waktu,
        'masuk' AS jenis,
        b.sku,
        CONCAT(b.nama_barang, IF(b.varian IS NULL OR b.varian = '', '', CONCAT(' (', b.varian, ')'))) AS nama,
        m.jumlah AS jumlah,
        CONCAT(
          'Barang masuk +', m.jumlah, ' pcs (', k.nama_kloter, '). ',
          'Tanggal masuk: ', DATE_FORMAT(m.tanggal_masuk, '%Y-%m-%d'), '. ',
          'Tanggal kedaluwarsa: ', COALESCE(DATE_FORMAT(k.tanggal_kedaluwarsa, '%Y-%m-%d'), 'Belum diisi'), '.',
          IF(m.catatan IS NULL OR m.catatan = '', '', CONCAT(' Catatan: ', m.catatan))
        ) AS keterangan,
        u.nama AS oleh,
        DATE_FORMAT(m.tanggal_masuk, '%Y-%m-%d') AS tanggalTransaksi,
        UNIX_TIMESTAMP(m.created_at) * 1000 AS dibuatPada,
        NULL AS importId,
        NULL AS importJenis,
        m.created_at AS sort_at
      FROM log_barang_masuk m
      JOIN kloter_stok k ON k.id_kloter = m.id_kloter
      JOIN barang b ON b.id_barang = k.id_barang
      JOIN users u ON u.id_user = m.id_user
      WHERE m.id_import IS NULL
      UNION ALL
      SELECT
        CONCAT('pergerakan-', p.id_pergerakan) AS id,
        DATE_FORMAT(p.created_at, '%Y-%m-%d') AS tanggal,
        DATE_FORMAT(p.created_at, '%H:%i') AS waktu,
        'pergerakan' AS jenis,
        b.sku,
        CONCAT(b.nama_barang, IF(b.varian IS NULL OR b.varian = '', '', CONCAT(' (', b.varian, ')'))) AS nama,
        p.jumlah_pindah AS jumlah,
        CONCAT(
          'Dipindahkan +', p.jumlah_pindah, ' pcs dari Gudang ke Display (', k.nama_kloter, '). ',
          IF(p.letak_rak IS NULL OR p.letak_rak = '', '', CONCAT('Rak display: ', p.letak_rak, '. ')),
          'Tanggal pengisian: ', DATE_FORMAT(p.tanggal_pindah, '%Y-%m-%d'), '.',
          IF(p.catatan IS NULL OR p.catatan = '', '', CONCAT(' Catatan: ', p.catatan))
        ) AS keterangan,
        u.nama AS oleh,
        DATE_FORMAT(p.tanggal_pindah, '%Y-%m-%d') AS tanggalTransaksi,
        UNIX_TIMESTAMP(p.created_at) * 1000 AS dibuatPada,
        NULL AS importId,
        NULL AS importJenis,
        p.created_at AS sort_at
      FROM log_pergerakan p
      JOIN kloter_stok k ON k.id_kloter = p.id_kloter
      JOIN barang b ON b.id_barang = k.id_barang
      JOIN users u ON u.id_user = p.id_user
      WHERE (p.catatan IS NULL OR p.catatan NOT LIKE '[Import #%]%')
      UNION ALL
      SELECT
        CONCAT('opname-', o.id_opname) AS id,
        DATE_FORMAT(o.created_at, '%Y-%m-%d') AS tanggal,
        DATE_FORMAT(o.created_at, '%H:%i') AS waktu,
        'opname' AS jenis,
        COALESCE(o.sku, b.sku) AS sku,
        CONCAT(
          COALESCE(o.nama_barang, b.nama_barang),
          IF(COALESCE(o.varian, b.varian) IS NULL OR COALESCE(o.varian, b.varian) = '', '', CONCAT(' (', COALESCE(o.varian, b.varian), ')'))
        ) AS nama,
        o.selisih AS jumlah,
        CONCAT(
          k.nama_kloter, ': total stok sistem ', o.stok_sistem_display, ' -> stok fisik ', o.stok_fisik_display,
          '. Selisih opname: ', IF(o.selisih > 0, '+', ''), o.selisih, ' pcs (', o.status, '). ',
          'Tanggal opname: ', DATE_FORMAT(o.tanggal_opname, '%Y-%m-%d'), '.',
          IF(o.catatan IS NULL OR o.catatan = '', '', CONCAT(' Keterangan: ', o.catatan))
        ) AS keterangan,
        u.nama AS oleh,
        DATE_FORMAT(o.tanggal_opname, '%Y-%m-%d') AS tanggalTransaksi,
        UNIX_TIMESTAMP(o.created_at) * 1000 AS dibuatPada,
        NULL AS importId,
        NULL AS importJenis,
        o.created_at AS sort_at
      FROM stok_opname o
      JOIN kloter_stok k ON k.id_kloter = o.id_kloter
      JOIN barang b ON b.id_barang = k.id_barang
      JOIN users u ON u.id_user = o.id_user
      UNION ALL
      SELECT
        CONCAT('stok-', ls.id_log_stok) AS id,
        DATE_FORMAT(ls.created_at, '%Y-%m-%d') AS tanggal,
        DATE_FORMAT(ls.created_at, '%H:%i') AS waktu,
        'stok' AS jenis,
        b.sku,
        CONCAT(b.nama_barang, IF(b.varian IS NULL OR b.varian = '', '', CONCAT(' (', b.varian, ')'))) AS nama,
        NULL AS jumlah,
        IF(
          ls.jenis = 'pengurangan',
          CONCAT(
            'Stok ', k.nama_kloter, ' dikurangi.',
            IF(ls.stok_gudang_lama <> ls.stok_gudang_baru, CONCAT(' Gudang ', ls.stok_gudang_lama, ' -> ', ls.stok_gudang_baru, ' pcs.'), ''),
            IF(ls.stok_display_lama <> ls.stok_display_baru, CONCAT(' Display ', ls.stok_display_lama, ' -> ', ls.stok_display_baru, ' pcs.'), ''),
            IF(ls.catatan IS NULL OR ls.catatan = '', '', CONCAT(' Catatan: ', ls.catatan))
          ),
          CONCAT(
            'Koreksi / penyesuaian stok ', k.nama_kloter,
            ': Gudang ', ls.stok_gudang_lama, ' -> ', ls.stok_gudang_baru,
            ', Display ', ls.stok_display_lama, ' -> ', ls.stok_display_baru, '.',
            IF(ls.catatan IS NULL OR ls.catatan = '', '', CONCAT(' Catatan: ', ls.catatan))
          )
        ) AS keterangan,
        u.nama AS oleh,
        DATE_FORMAT(ls.created_at, '%Y-%m-%d') AS tanggalTransaksi,
        UNIX_TIMESTAMP(ls.created_at) * 1000 AS dibuatPada,
        NULL AS importId,
        NULL AS importJenis,
        ls.created_at AS sort_at
      FROM log_stok ls
      JOIN kloter_stok k ON k.id_kloter = ls.id_kloter
      JOIN barang b ON b.id_barang = k.id_barang
      JOIN users u ON u.id_user = ls.id_user
      WHERE (ls.catatan IS NULL OR (ls.catatan NOT LIKE '[Import #%]%' AND ls.catatan NOT LIKE '[Transfer Cabang]%'))
    ) riwayat_gabungan
    ORDER BY sort_at DESC, dibuatPada DESC
  `)

  return rows
}

async function getImportDetail(idImport, { page = 1, limit = 50, search = '' } = {}) {
  const [headers] = await pool.query(
    `SELECT li.id_import, li.jenis, li.nama_file, li.jumlah_baris,
            li.jumlah_barang_baru, li.jumlah_kloter, li.total_qty,
            DATE_FORMAT(li.created_at, '%Y-%m-%d') AS tanggal,
            DATE_FORMAT(li.created_at, '%H:%i') AS waktu,
            u.nama AS oleh
     FROM log_import li
     JOIN users u ON u.id_user = li.id_user
     WHERE li.id_import = ?
     LIMIT 1`,
    [idImport]
  )

  if (headers.length === 0) {
    throw new AppError('Data batch import tidak ditemukan.', 404)
  }

  const info = headers[0]
  const offset = (page - 1) * limit
  const trimmedSearch = String(search || '').trim()
  const like = trimmedSearch ? `%${escapeLike(trimmedSearch)}%` : ''

  if (info.jenis === 'barang_masuk') {
    const where = ['m.id_import = ?']
    const params = [idImport]
    if (like) {
      where.push('(b.sku LIKE ? OR b.nama_barang LIKE ? OR b.varian LIKE ? OR b.brand LIKE ? OR k.nama_kloter LIKE ?)')
      params.push(like, like, like, like, like)
    }
    const whereSql = `WHERE ${where.join(' AND ')}`

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM log_barang_masuk m
       JOIN kloter_stok k ON k.id_kloter = m.id_kloter
       JOIN barang b ON b.id_barang = k.id_barang
       ${whereSql}`,
      params
    )

    const [items] = await pool.query(
      `SELECT m.id_masuk AS id, b.sku, b.nama_barang, b.varian, b.brand,
              k.nama_kloter, m.jumlah,
              DATE_FORMAT(m.tanggal_masuk, '%Y-%m-%d') AS tanggal_masuk,
              DATE_FORMAT(k.tanggal_kedaluwarsa, '%Y-%m-%d') AS tanggal_kedaluwarsa,
              m.catatan
       FROM log_barang_masuk m
       JOIN kloter_stok k ON k.id_kloter = m.id_kloter
       JOIN barang b ON b.id_barang = k.id_barang
       ${whereSql}
       ORDER BY m.id_masuk ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    )

    return {
      import_info: {
        ...info,
        jumlah_baris: Number(info.jumlah_baris || 0),
        jumlah_barang_baru: Number(info.jumlah_barang_baru || 0),
        jumlah_kloter: Number(info.jumlah_kloter || 0),
        total_qty: Number(info.total_qty || 0),
      },
      items,
      meta: {
        page,
        limit,
        total_items: Number(total),
        total_pages: Math.max(1, Math.ceil(Number(total) / limit)),
      },
    }
  }

  if (info.jenis === 'penjualan') {
    const where = ['p.id_import = ?']
    const params = [idImport]
    if (like) {
      where.push('(p.order_no LIKE ? OR b.sku LIKE ? OR b.nama_barang LIKE ? OR b.varian LIKE ? OR b.brand LIKE ?)')
      params.push(like, like, like, like, like)
    }
    const whereSql = `WHERE ${where.join(' AND ')}`

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM log_penjualan p
       JOIN kloter_stok k ON k.id_kloter = p.id_kloter
       JOIN barang b ON b.id_barang = k.id_barang
       ${whereSql}`,
      params
    )

    const [items] = await pool.query(
      `SELECT p.id_penjualan AS id, p.order_no, b.sku, b.nama_barang, b.varian, b.brand,
              k.nama_kloter, p.jumlah,
              DATE_FORMAT(p.tanggal_penjualan, '%Y-%m-%d') AS tanggal_penjualan,
              DATE_FORMAT(p.waktu_order, '%Y-%m-%d %H:%i') AS waktu_order
       FROM log_penjualan p
       JOIN kloter_stok k ON k.id_kloter = p.id_kloter
       JOIN barang b ON b.id_barang = k.id_barang
       ${whereSql}
       ORDER BY p.id_penjualan ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    )

    return {
      import_info: {
        ...info,
        jumlah_baris: Number(info.jumlah_baris || 0),
        jumlah_barang_baru: Number(info.jumlah_barang_baru || 0),
        jumlah_kloter: Number(info.jumlah_kloter || 0),
        total_qty: Number(info.total_qty || 0),
      },
      items,
      meta: {
        page,
        limit,
        total_items: Number(total),
        total_pages: Math.max(1, Math.ceil(Number(total) / limit)),
      },
    }
  }

  if (info.jenis === 'pergerakan') {
    const tagPrefix = `[Import #${idImport}]%`
    const where = ['p.catatan LIKE ?']
    const params = [tagPrefix]
    if (like) {
      where.push('(b.sku LIKE ? OR b.nama_barang LIKE ? OR b.varian LIKE ? OR b.brand LIKE ? OR k.nama_kloter LIKE ?)')
      params.push(like, like, like, like, like)
    }
    const whereSql = `WHERE ${where.join(' AND ')}`

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM log_pergerakan p
       JOIN kloter_stok k ON k.id_kloter = p.id_kloter
       JOIN barang b ON b.id_barang = k.id_barang
       ${whereSql}`,
      params
    )

    const [items] = await pool.query(
      `SELECT p.id_pergerakan AS id, b.sku, b.nama_barang, b.varian, b.brand,
              k.nama_kloter, p.jumlah_pindah AS jumlah,
              DATE_FORMAT(p.tanggal_pindah, '%Y-%m-%d') AS tanggal_pindah,
              DATE_FORMAT(k.tanggal_kedaluwarsa, '%Y-%m-%d') AS tanggal_kedaluwarsa,
              p.catatan
       FROM log_pergerakan p
       JOIN kloter_stok k ON k.id_kloter = p.id_kloter
       JOIN barang b ON b.id_barang = k.id_barang
       ${whereSql}
       ORDER BY p.id_pergerakan ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    )

    return {
      import_info: {
        ...info,
        jumlah_baris: Number(info.jumlah_baris || 0),
        jumlah_barang_baru: Number(info.jumlah_barang_baru || 0),
        jumlah_kloter: Number(info.jumlah_kloter || 0),
        total_qty: Number(info.total_qty || 0),
      },
      items,
      meta: {
        page,
        limit,
        total_items: Number(total),
        total_pages: Math.max(1, Math.ceil(Number(total) / limit)),
      },
    }
  }

  if (info.jenis === 'transfer_cabang') {
    const tagPrefix = `[Import #${idImport}]%`
    const where = ['ls.catatan LIKE ?']
    const params = [tagPrefix]
    if (like) {
      where.push('(b.sku LIKE ? OR b.nama_barang LIKE ? OR b.varian LIKE ? OR b.brand LIKE ? OR k.nama_kloter LIKE ?)')
      params.push(like, like, like, like, like)
    }
    const whereSql = `WHERE ${where.join(' AND ')}`

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM log_stok ls
       JOIN kloter_stok k ON k.id_kloter = ls.id_kloter
       JOIN barang b ON b.id_barang = k.id_barang
       ${whereSql}`,
      params
    )

    const [items] = await pool.query(
      `SELECT ls.id_log_stok AS id, b.sku, b.nama_barang, b.varian, b.brand,
              k.nama_kloter,
              ((ls.stok_gudang_lama - ls.stok_gudang_baru) + (ls.stok_display_lama - ls.stok_display_baru)) AS jumlah,
              (ls.stok_gudang_lama - ls.stok_gudang_baru) AS dari_gudang,
              (ls.stok_display_lama - ls.stok_display_baru) AS dari_display,
              DATE_FORMAT(k.tanggal_kedaluwarsa, '%Y-%m-%d') AS tanggal_kedaluwarsa,
              ls.catatan
       FROM log_stok ls
       JOIN kloter_stok k ON k.id_kloter = ls.id_kloter
       JOIN barang b ON b.id_barang = k.id_barang
       ${whereSql}
       ORDER BY ls.id_log_stok ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    )

    return {
      import_info: {
        ...info,
        jumlah_baris: Number(info.jumlah_baris || 0),
        jumlah_barang_baru: Number(info.jumlah_barang_baru || 0),
        jumlah_kloter: Number(info.jumlah_kloter || 0),
        total_qty: Number(info.total_qty || 0),
      },
      items,
      meta: {
        page,
        limit,
        total_items: Number(total),
        total_pages: Math.max(1, Math.ceil(Number(total) / limit)),
      },
    }
  }

  return {
    import_info: {
      ...info,
      jumlah_baris: Number(info.jumlah_baris || 0),
      jumlah_barang_baru: Number(info.jumlah_barang_baru || 0),
      jumlah_kloter: Number(info.jumlah_kloter || 0),
      total_qty: Number(info.total_qty || 0),
    },
    items: [],
    meta: { page, limit, total_items: 0, total_pages: 1 },
  }
}

module.exports = { getAll, getImportDetail }
