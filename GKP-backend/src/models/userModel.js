const pool = require('../config/db')
const AppError = require('../utils/AppError')
const { withTransaction } = require('../utils/helpers')

async function findByUsername(username, db = pool) {
  const [rows] = await db.query(
    `SELECT id_user, username, password, nama, role, status, is_deleted
     FROM users
     WHERE username = ?
     LIMIT 1`,
    [username]
  )
  return rows[0] || null
}

async function findActiveByUsername(username, db = pool) {
  const [rows] = await db.query(
    `SELECT id_user, username, password, nama, role, status
     FROM users
     WHERE username = ? AND is_deleted = 0 AND status = 'aktif'
     LIMIT 1`,
    [username]
  )
  return rows[0] || null
}

async function findActiveById(idUser, db = pool) {
  const [rows] = await db.query(
    `SELECT id_user, username, nama, role, status
     FROM users
     WHERE id_user = ? AND is_deleted = 0 AND status = 'aktif'
     LIMIT 1`,
    [idUser]
  )
  return rows[0] || null
}

async function findById(idUser, db = pool) {
  const [rows] = await db.query(
    `SELECT id_user, username, nama, role, status, is_deleted, created_at
     FROM users
     WHERE id_user = ?
     LIMIT 1`,
    [idUser]
  )
  return rows[0] || null
}

async function findByIdWithPassword(idUser, db = pool) {
  const [rows] = await db.query(
    `SELECT id_user, username, password, nama, role, status, is_deleted
     FROM users
     WHERE id_user = ?
     LIMIT 1`,
    [idUser]
  )
  return rows[0] || null
}

async function updatePassword(idUser, passwordHash, db = pool) {
  const [result] = await db.query(
    `UPDATE users
     SET password = ?
     WHERE id_user = ?`,
    [passwordHash, idUser]
  )
  return result.affectedRows
}

async function createPendingStaff({ username, passwordHash, nama }, db = pool) {
  const [result] = await db.query(
    `INSERT INTO users (username, password, role, status, nama)
     VALUES (?, ?, 'staf', 'pending', ?)`,
    [username, passwordHash, nama]
  )
  return result.insertId
}

async function findStaffList(db = pool) {
  const [rows] = await db.query(
    `SELECT id_user, username, nama, role, status, is_deleted, created_at, updated_at
     FROM users
     WHERE role <> 'super_admin'
     ORDER BY FIELD(status, 'pending', 'aktif', 'nonaktif', 'ditolak'), created_at DESC`
  )
  return rows
}

async function countPendingStaff(db = pool) {
  const [[row]] = await db.query(
    `SELECT COUNT(*) AS total
     FROM users
     WHERE role <> 'super_admin' AND status = 'pending' AND is_deleted = 0`
  )
  return Number(row?.total || 0)
}

async function updateStatus(idUser, { status, isDeleted, role }, db = pool) {
  if (role) {
    const [result] = await db.query(
      `UPDATE users
       SET status = ?, is_deleted = ?, role = ?
       WHERE id_user = ?`,
      [status, isDeleted, role, idUser]
    )
    return result.affectedRows
  }
  const [result] = await db.query(
    `UPDATE users
     SET status = ?, is_deleted = ?
     WHERE id_user = ?`,
    [status, isDeleted, idUser]
  )
  return result.affectedRows
}

async function updateRole(idUser, role, db = pool) {
  const [result] = await db.query(
    `UPDATE users
     SET role = ?
     WHERE id_user = ? AND role <> 'super_admin'`,
    [role, idUser]
  )
  return result.affectedRows
}

async function upsertPendingPasswordReset({ idUser, passwordHash }) {
  return withTransaction(async (conn) => {
    const [existing] = await conn.query(
      `SELECT id_reset
       FROM password_reset_requests
       WHERE id_user = ? AND status = 'pending'
       FOR UPDATE`,
      [idUser]
    )

    if (existing.length > 0) {
      await conn.query(
        `UPDATE password_reset_requests
         SET password_hash = ?, created_at = CURRENT_TIMESTAMP
         WHERE id_reset = ?`,
        [passwordHash, existing[0].id_reset]
      )
      return existing[0].id_reset
    }

    const [result] = await conn.query(
      `INSERT INTO password_reset_requests (id_user, password_hash, status)
       VALUES (?, ?, 'pending')`,
      [idUser, passwordHash]
    )
    return result.insertId
  })
}

async function findPendingPasswordResets(db = pool) {
  const [rows] = await db.query(
    `SELECT r.id_reset, r.id_user, r.status, r.created_at,
            u.username, u.nama, u.role
     FROM password_reset_requests r
     JOIN users u ON u.id_user = r.id_user
     WHERE r.status = 'pending'
       AND u.role <> 'super_admin'
       AND u.status = 'aktif'
       AND u.is_deleted = 0
     ORDER BY r.created_at DESC`
  )
  return rows
}

async function countPendingPasswordResets(db = pool) {
  const [[row]] = await db.query(
    `SELECT COUNT(*) AS total
     FROM password_reset_requests r
     JOIN users u ON u.id_user = r.id_user
     WHERE r.status = 'pending'
       AND u.role <> 'super_admin'
       AND u.status = 'aktif'
       AND u.is_deleted = 0`
  )
  return Number(row?.total || 0)
}

async function processPasswordReset({ idReset, action, adminId }) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      `SELECT r.id_reset, r.id_user, r.password_hash, r.status,
              u.username, u.nama, u.role, u.status AS user_status, u.is_deleted
       FROM password_reset_requests r
       JOIN users u ON u.id_user = r.id_user
       WHERE r.id_reset = ?
       FOR UPDATE`,
      [idReset]
    )

    const target = rows[0]
    if (!target) {
      throw new AppError('Permintaan reset kata sandi tidak ditemukan.', 404)
    }
    if (target.role === 'super_admin') {
      throw new AppError('Akun Super Admin tidak dapat diproses melalui menu ini.', 403)
    }
    if (target.status !== 'pending') {
      throw new AppError('Permintaan reset kata sandi ini sudah diproses sebelumnya.', 400)
    }

    if (action === 'approve') {
      if (target.user_status !== 'aktif' || Number(target.is_deleted) !== 0) {
        throw new AppError('Akun staf sudah tidak aktif sehingga reset kata sandi tidak dapat disetujui.', 400)
      }
      await conn.query(
        'UPDATE users SET password = ? WHERE id_user = ?',
        [target.password_hash, target.id_user]
      )
      await conn.query(
        `UPDATE password_reset_requests
         SET status = 'disetujui', processed_by = ?, processed_at = CURRENT_TIMESTAMP
         WHERE id_reset = ?`,
        [adminId, idReset]
      )
      return {
        id_reset: idReset,
        id_user: target.id_user,
        username: target.username,
        nama: target.nama,
        status: 'disetujui',
      }
    }

    await conn.query(
      `UPDATE password_reset_requests
       SET status = 'ditolak', processed_by = ?, processed_at = CURRENT_TIMESTAMP
       WHERE id_reset = ?`,
      [adminId, idReset]
    )
    return {
      id_reset: idReset,
      id_user: target.id_user,
      username: target.username,
      nama: target.nama,
      status: 'ditolak',
    }
  })
}

module.exports = {
  findByUsername,
  findActiveByUsername,
  findActiveById,
  findById,
  findByIdWithPassword,
  createPendingStaff,
  findStaffList,
  countPendingStaff,
  updateStatus,
  updateRole,
  updatePassword,
  upsertPendingPasswordReset,
  findPendingPasswordResets,
  countPendingPasswordResets,
  processPasswordReset,
}
