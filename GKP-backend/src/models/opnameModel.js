const pool = require('../config/db')
const AppError = require('../utils/AppError')
const { withTransaction } = require('../utils/helpers')

function tentukanStatus(selisih) {
  if (selisih === 0) return 'sesuai'
  return selisih < 0 ? 'kurang' : 'lebih'
}

function ringkasan(rows) {
  const r = { total: rows.length, sesuai: 0, kurang: 0, lebih: 0 }
  rows.forEach((x) => { r[x.status] += 1 })
  return r
}

const OPNAME_SELECT = `
  SELECT o.id_opname, o.tanggal_opname, o.id_kloter, k.nama_kloter,
         b.id_barang,
         COALESCE(o.sku, b.sku) AS sku,
         COALESCE(o.nama_barang, b.nama_barang) AS nama_barang,
         COALESCE(o.varian, b.varian) AS varian,
         COALESCE(o.brand, b.brand) AS brand,
         o.stok_sistem_display, o.stok_fisik_display, o.selisih, o.status, o.catatan,
         u.nama AS oleh, o.created_at
  FROM stok_opname o
  JOIN kloter_stok k ON k.id_kloter = o.id_kloter
  JOIN barang b ON b.id_barang = k.id_barang
  JOIN users u ON u.id_user = o.id_user
`

// Simpan hasil opname beberapa kloter sekaligus dalam SATU transaksi (atomik):
// stok sistem total (gudang + display) & atribut barang diambil dari DB,
// selisih dihitung server, lalu stok display/gudang kloter disesuaikan.
async function simpan({ tanggal, items, idUser }) {
  return withTransaction(async (conn) => {
    const ids = items.map((i) => i.id_kloter).sort((a, b) => a - b) // urut tetap -> hindari deadlock
    const [kloter] = await conn.query(
      `SELECT k.id_kloter, k.id_barang, k.stok_gudang, k.stok_display, b.sku, b.nama_barang, b.varian, b.brand
       FROM kloter_stok k
       JOIN barang b ON b.id_barang = k.id_barang
       WHERE k.id_kloter IN (?) AND k.is_deleted = 0
       ORDER BY k.id_kloter FOR UPDATE`,
      [ids]
    )
    const peta = new Map(kloter.map((k) => [k.id_kloter, k]))
    const hilang = ids.filter((id) => !peta.has(id))
    if (hilang.length > 0) {
      throw new AppError(`Kloter tidak ditemukan: ${hilang.join(', ')}.`, 404)
    }

    const barangIds = [...new Set(kloter.map((k) => k.id_barang))].sort((a, b) => a - b)
    const [kloterBarang] = await conn.query(
      `SELECT id_kloter, id_barang, stok_gudang, stok_display
       FROM kloter_stok
       WHERE id_barang IN (?) AND is_deleted = 0
       ORDER BY id_kloter FOR UPDATE`,
      [barangIds]
    )
    const petaTotalBarang = new Map()
    for (const kb of kloterBarang) {
      const prev = petaTotalBarang.get(kb.id_barang) || 0
      petaTotalBarang.set(
        kb.id_barang,
        prev + Number(kb.stok_gudang || 0) + Number(kb.stok_display || 0)
      )
    }

    const waktuSimpan = new Date()
    const idOpname = []
    for (const item of items) {
      const kRow = peta.get(item.id_kloter)
      const gudangLama = Number(kRow.stok_gudang || 0)
      const displayLama = Number(kRow.stok_display || 0)
      const sistemTotal = Number(
        petaTotalBarang.get(kRow.id_barang) ?? gudangLama + displayLama
      )
      const selisih = item.stok_fisik - sistemTotal
      if (selisih < 0 && Math.abs(selisih) > gudangLama + displayLama) {
        throw new AppError(
          `Stok ${kRow.nama_barang} pada kloter terpilih (${gudangLama + displayLama}) tidak cukup untuk selisih ${selisih}. Pilih kloter lain.`,
          400
        )
      }
      const catatanItem = item.catatan || item.keterangan || null
      const [res] = await conn.query(
        `INSERT INTO stok_opname
           (id_kloter, sku, nama_barang, varian, brand, tanggal_opname, stok_sistem_display, stok_fisik_display, selisih, status, catatan, id_user, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id_kloter,
          kRow.sku,
          kRow.nama_barang,
          kRow.varian || null,
          kRow.brand || null,
          tanggal,
          sistemTotal,
          item.stok_fisik,
          selisih,
          tentukanStatus(selisih),
          catatanItem,
          idUser,
          waktuSimpan,
        ]
      )
      idOpname.push(res.insertId)

      const targetLokasi = item.target_lokasi === 'gudang' ? 'gudang' : 'display'
      if (selisih < 0) {
        const kekurangan = Math.abs(selisih)
        let gudangBaru = gudangLama
        let displayBaru = displayLama
        if (targetLokasi === 'gudang') {
          const potongGudang = Math.min(gudangLama, kekurangan)
          gudangBaru = gudangLama - potongGudang
          const sisaKekurangan = kekurangan - potongGudang
          displayBaru = Math.max(0, displayLama - sisaKekurangan)
        } else {
          const potongDisplay = Math.min(displayLama, kekurangan)
          displayBaru = displayLama - potongDisplay
          const sisaKekurangan = kekurangan - potongDisplay
          gudangBaru = Math.max(0, gudangLama - sisaKekurangan)
        }
        await conn.query(
          'UPDATE kloter_stok SET stok_gudang = ?, stok_display = ? WHERE id_kloter = ?',
          [gudangBaru, displayBaru, item.id_kloter]
        )
      } else if (selisih > 0) {
        if (targetLokasi === 'gudang') {
          const gudangBaru = gudangLama + selisih
          await conn.query(
            'UPDATE kloter_stok SET stok_gudang = ? WHERE id_kloter = ?',
            [gudangBaru, item.id_kloter]
          )
        } else {
          const displayBaru = displayLama + selisih
          await conn.query(
            'UPDATE kloter_stok SET stok_display = ? WHERE id_kloter = ?',
            [displayBaru, item.id_kloter]
          )
        }
      }
    }

    const [hasil] = await conn.query(`${OPNAME_SELECT} WHERE o.id_opname IN (?) ORDER BY b.nama_barang, k.nama_kloter`, [idOpname])
    return { items: hasil, ringkasan: ringkasan(hasil) }
  })
}

async function daftar({ mulai, akhir, status, search, likeSearch, limit, offset }) {
  const where = []
  const params = []
  if (mulai) { where.push('o.tanggal_opname >= ?'); params.push(mulai) }
  if (akhir) { where.push('o.tanggal_opname <= ?'); params.push(akhir) }
  if (status) { where.push('o.status = ?'); params.push(status) }
  if (search) {
    where.push('(COALESCE(o.sku, b.sku) LIKE ? OR COALESCE(o.nama_barang, b.nama_barang) LIKE ? OR COALESCE(o.varian, b.varian) LIKE ? OR COALESCE(o.brand, b.brand) LIKE ?)')
    params.push(likeSearch, likeSearch, likeSearch, likeSearch)
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : ''

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM stok_opname o
     JOIN kloter_stok k ON k.id_kloter = o.id_kloter
     JOIN barang b ON b.id_barang = k.id_barang ${w}`,
    params
  )
  const [rows] = await pool.query(
    `${OPNAME_SELECT} ${w} ORDER BY o.tanggal_opname DESC, o.id_opname DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  )
  return { data: rows, total: Number(total) }
}

async function detail(idOpname) {
  const [rows] = await pool.query(`${OPNAME_SELECT} WHERE o.id_opname = ?`, [idOpname])
  if (rows.length === 0) throw new AppError('Data opname tidak ditemukan.', 404)
  return rows[0]
}

// Laporan opname satu tanggal: daftar barang, stok sistem, stok fisik, selisih (SRS 3.2 no. 7).
async function laporan(tanggal) {
  const [rows] = await pool.query(
    `${OPNAME_SELECT} WHERE o.tanggal_opname = ? ORDER BY b.nama_barang, k.nama_kloter`,
    [tanggal]
  )
  return { tanggal, items: rows, ringkasan: ringkasan(rows) }
}

module.exports = { simpan, daftar, detail, laporan }
