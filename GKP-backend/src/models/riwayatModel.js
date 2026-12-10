const pool = require('../config/db')
const AppError = require('../utils/AppError')
const { escapeLike } = require('../utils/helpers')

async function getAll({ limit = 500, jenis = '', mulai = '', akhir = '', search = '' } = {}) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 500), 500)
  const where = []
  const params = []

  if (jenis) {
    where.push('riwayat_gabungan.jenis = ?')
    params.push(jenis)
  }
  if (mulai) {
    where.push('riwayat_gabungan.tanggal >= ?')
    params.push(mulai)
  }
  if (akhir) {
    where.push('riwayat_gabungan.tanggal <= ?')
    params.push(akhir)
  }
  const searchTerms = String(search || '').trim().split(/\s+/).filter(Boolean)
  for (const term of searchTerms) {
    const like = `%${escapeLike(term)}%`
    where.push(
      '(riwayat_gabungan.sku LIKE ? OR riwayat_gabungan.nama LIKE ? OR riwayat_gabungan.keterangan LIKE ? OR riwayat_gabungan.oleh LIKE ?)'
    )
    params.push(like, like, like, like)
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''

  const [rows] = await pool.query(`
    SELECT id, tanggal, waktu, jenis, sku, nama, jumlah, keterangan, oleh, tanggalTransaksi, dibuatPada, importId, importJenis, opnameSessionKey, stokSistem, stokFisik, selisihOpname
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
        NULL AS opnameSessionKey,
        NULL AS stokSistem,
        NULL AS stokFisik,
        NULL AS selisihOpname,
        created_at AS sort_at
      FROM log_aktivitas
      WHERE NOT (sku = 'IMPORT' AND jenis IN ('masuk', 'penjualan', 'pergerakan', 'transfer', 'retur'))
      UNION ALL
      SELECT
        CONCAT('import-', li.id_import) AS id,
        DATE_FORMAT(li.created_at, '%Y-%m-%d') AS tanggal,
        DATE_FORMAT(li.created_at, '%H:%i') AS waktu,
        CASE li.jenis
          WHEN 'penjualan' THEN 'penjualan'
          WHEN 'pergerakan' THEN 'pergerakan'
          WHEN 'transfer_cabang' THEN 'transfer'
          WHEN 'retur_rusak' THEN 'retur'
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
          WHEN 'retur_rusak' THEN CONCAT(
            'Retur & Barang Rusak "', li.nama_file, '": ',
            li.jumlah_baris, ' SKU (',
            li.jumlah_kloter, ' kloter FIFO), total -',
            li.total_qty, ' pcs dikeluarkan.'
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
        NULL AS opnameSessionKey,
        NULL AS stokSistem,
        NULL AS stokFisik,
        NULL AS selisihOpname,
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
        NULL AS opnameSessionKey,
        NULL AS stokSistem,
        NULL AS stokFisik,
        NULL AS selisihOpname,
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
        NULL AS opnameSessionKey,
        NULL AS stokSistem,
        NULL AS stokFisik,
        NULL AS selisihOpname,
        p.created_at AS sort_at
      FROM log_pergerakan p
      JOIN kloter_stok k ON k.id_kloter = p.id_kloter
      JOIN barang b ON b.id_barang = k.id_barang
      JOIN users u ON u.id_user = p.id_user
      WHERE (p.catatan IS NULL OR p.catatan NOT LIKE '[Import #%]%')
      UNION ALL
      SELECT
        CONCAT('opname-sesi-', o.id_user, '-', DATE_FORMAT(o.tanggal_opname, '%Y%m%d'), '-', DATE_FORMAT(o.created_at, '%Y%m%d%H%i')) AS id,
        DATE_FORMAT(MAX(o.created_at), '%Y-%m-%d') AS tanggal,
        DATE_FORMAT(MAX(o.created_at), '%H:%i') AS waktu,
        'opname' AS jenis,
        IF(COUNT(*) = 1, MAX(COALESCE(o.sku, b.sku)), 'OPNAME') AS sku,
        IF(
          COUNT(*) = 1,
          MAX(CONCAT(
            COALESCE(o.nama_barang, b.nama_barang),
            IF(COALESCE(o.varian, b.varian) IS NULL OR COALESCE(o.varian, b.varian) = '', '', CONCAT(' (', COALESCE(o.varian, b.varian), ')'))
          )),
          CONCAT('Stok Opname (', COUNT(*), ' Barang)')
        ) AS nama,
        SUM(o.selisih) AS jumlah,
        IF(
          COUNT(*) = 1,
          CONCAT(
            MAX(k.nama_kloter), ': stok sistem ', MAX(o.stok_sistem_display), ' -> stok fisik ', MAX(o.stok_fisik_display),
            '. Selisih opname: ', IF(MAX(o.selisih) > 0, '+', ''), MAX(o.selisih), ' pcs (', MAX(o.status), '). ',
            'Tanggal opname: ', DATE_FORMAT(o.tanggal_opname, '%Y-%m-%d'), '.',
            IF(MAX(o.catatan) IS NULL OR MAX(o.catatan) = '', '', CONCAT(' Keterangan: ', MAX(o.catatan)))
          ),
          CONCAT(
            'Stok Opname ', COUNT(*), ' barang (',
            SUM(CASE WHEN o.status = 'sesuai' THEN 1 ELSE 0 END), ' sesuai, ',
            SUM(CASE WHEN o.status = 'kurang' THEN 1 ELSE 0 END), ' kurang, ',
            SUM(CASE WHEN o.status = 'lebih' THEN 1 ELSE 0 END), ' lebih). ',
            'Tanggal opname: ', DATE_FORMAT(o.tanggal_opname, '%Y-%m-%d'), '.'
          )
        ) AS keterangan,
        u.nama AS oleh,
        DATE_FORMAT(o.tanggal_opname, '%Y-%m-%d') AS tanggalTransaksi,
        UNIX_TIMESTAMP(MAX(o.created_at)) * 1000 AS dibuatPada,
        NULL AS importId,
        NULL AS importJenis,
        CONCAT(o.id_user, '|', DATE_FORMAT(o.tanggal_opname, '%Y-%m-%d'), '|', DATE_FORMAT(o.created_at, '%Y-%m-%d %H:%i')) AS opnameSessionKey,
        IF(COUNT(*) = 1, MAX(o.stok_sistem_display), NULL) AS stokSistem,
        IF(COUNT(*) = 1, MAX(o.stok_fisik_display), NULL) AS stokFisik,
        IF(COUNT(*) = 1, MAX(o.selisih), SUM(o.selisih)) AS selisihOpname,
        MAX(o.created_at) AS sort_at
      FROM stok_opname o
      JOIN kloter_stok k ON k.id_kloter = o.id_kloter
      JOIN barang b ON b.id_barang = k.id_barang
      JOIN users u ON u.id_user = o.id_user
      GROUP BY o.id_user, o.tanggal_opname, DATE_FORMAT(o.created_at, '%Y-%m-%d %H:%i'), u.nama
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
        NULL AS opnameSessionKey,
        NULL AS stokSistem,
        NULL AS stokFisik,
        NULL AS selisihOpname,
        ls.created_at AS sort_at
      FROM log_stok ls
      JOIN kloter_stok k ON k.id_kloter = ls.id_kloter
      JOIN barang b ON b.id_barang = k.id_barang
      JOIN users u ON u.id_user = ls.id_user
      WHERE (ls.catatan IS NULL OR (ls.catatan NOT LIKE '[Import #%]%' AND ls.catatan NOT LIKE '[Transfer Cabang]%' AND ls.catatan NOT LIKE '[Retur & Rusak]%'))
    ) riwayat_gabungan
    ${whereSql}
    ORDER BY sort_at DESC, dibuatPada DESC
    LIMIT ?
  `, [...params, safeLimit])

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

  if (info.jenis === 'transfer_cabang' || info.jenis === 'retur_rusak') {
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

async function getOpnameSessionDetail(
  { idUser, tanggalOpname, menit },
  { page = 1, limit = 50, search = '' } = {}
) {
  const baseWhere = [
    'o.id_user = ?',
    'o.tanggal_opname = ?',
    "DATE_FORMAT(o.created_at, '%Y-%m-%d %H:%i') = ?",
  ]
  const baseParams = [idUser, tanggalOpname, menit]

  const [[summary]] = await pool.query(
    `SELECT COUNT(*) AS total_item,
            SUM(CASE WHEN o.status = 'sesuai' THEN 1 ELSE 0 END) AS sesuai,
            SUM(CASE WHEN o.status = 'kurang' THEN 1 ELSE 0 END) AS kurang,
            SUM(CASE WHEN o.status = 'lebih' THEN 1 ELSE 0 END) AS lebih,
            DATE_FORMAT(MAX(o.created_at), '%Y-%m-%d') AS tanggal,
            DATE_FORMAT(MAX(o.created_at), '%H:%i') AS waktu,
            u.nama AS oleh
     FROM stok_opname o
     JOIN users u ON u.id_user = o.id_user
     WHERE ${baseWhere.join(' AND ')}
     GROUP BY u.nama`,
    baseParams
  )

  if (!summary || Number(summary.total_item || 0) === 0) {
    throw new AppError('Data sesi stok opname tidak ditemukan.', 404)
  }

  const offset = (page - 1) * limit
  const trimmedSearch = String(search || '').trim()
  const like = trimmedSearch ? `%${escapeLike(trimmedSearch)}%` : ''

  const where = [...baseWhere]
  const params = [...baseParams]
  if (like) {
    where.push(
      '(COALESCE(o.sku, b.sku) LIKE ? OR COALESCE(o.nama_barang, b.nama_barang) LIKE ? OR COALESCE(o.varian, b.varian) LIKE ? OR COALESCE(o.brand, b.brand) LIKE ? OR o.catatan LIKE ?)'
    )
    params.push(like, like, like, like, like)
  }
  const whereSql = `WHERE ${where.join(' AND ')}`

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM stok_opname o
     JOIN kloter_stok k ON k.id_kloter = o.id_kloter
     JOIN barang b ON b.id_barang = k.id_barang
     ${whereSql}`,
    params
  )

  const [items] = await pool.query(
    `SELECT o.id_opname AS id,
            COALESCE(o.sku, b.sku) AS sku,
            COALESCE(o.nama_barang, b.nama_barang) AS nama_barang,
            COALESCE(o.varian, b.varian) AS varian,
            COALESCE(o.brand, b.brand) AS brand,
            k.nama_kloter,
            o.stok_sistem_display AS stok_sistem,
            o.stok_fisik_display AS stok_fisik,
            o.selisih,
            o.status,
            o.catatan
     FROM stok_opname o
     JOIN kloter_stok k ON k.id_kloter = o.id_kloter
     JOIN barang b ON b.id_barang = k.id_barang
     ${whereSql}
     ORDER BY o.id_opname ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  )

  return {
    session_info: {
      tanggal_opname: tanggalOpname,
      tanggal: summary.tanggal,
      waktu: summary.waktu,
      oleh: summary.oleh,
      total_item: Number(summary.total_item || 0),
      sesuai: Number(summary.sesuai || 0),
      kurang: Number(summary.kurang || 0),
      lebih: Number(summary.lebih || 0),
    },
    items: items.map((r) => ({
      ...r,
      stok_sistem: Number(r.stok_sistem ?? 0),
      stok_fisik: Number(r.stok_fisik ?? 0),
      selisih: Number(r.selisih ?? 0),
    })),
    meta: {
      page,
      limit,
      total_items: Number(total),
      total_pages: Math.max(1, Math.ceil(Number(total) / limit)),
    },
  }
}

module.exports = { getAll, getImportDetail, getOpnameSessionDetail }
