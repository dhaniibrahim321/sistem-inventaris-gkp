const jwt = require('jsonwebtoken')
const AppError = require('../utils/AppError')
const userModel = require('../models/userModel')

function normalizeRole(role) {
  const raw = String(role || '').trim().toLowerCase()
  if (raw === 'super_admin') return 'super_admin'
  if (raw === 'admin') return 'admin'
  return 'staf'
}

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || ''
    const [scheme, token] = header.split(' ')
    if (scheme !== 'Bearer' || !token) {
      throw new AppError('Token autentikasi tidak ditemukan.', 401)
    }

    let decoded
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] })
    } catch (err) {
      const message =
        err.name === 'TokenExpiredError'
          ? 'Sesi login sudah berakhir. Silakan login kembali.'
          : 'Token autentikasi tidak valid.'
      throw new AppError(message, 401)
    }

    const user = await userModel.findActiveById(decoded.id_user)
    if (!user) {
      throw new AppError('Akun tidak ditemukan atau sudah dinonaktifkan.', 401)
    }

    req.user = { ...user, role: normalizeRole(user.role) }
    next()
  } catch (err) {
    next(err)
  }
}

function requireRoles(...allowedRoles) {
  const allowed = new Set(allowedRoles.map(normalizeRole))
  return (req, res, next) => {
    if (!req.user || !allowed.has(normalizeRole(req.user.role))) {
      return next(
        new AppError('Akses ditolak. Peran akun Anda tidak memiliki izin untuk aksi ini.', 403)
      )
    }
    next()
  }
}

function requireSuperAdmin(req, res, next) {
  if (!req.user || normalizeRole(req.user.role) !== 'super_admin') {
    return next(new AppError('Akses ditolak. Fitur ini khusus Super Admin.', 403))
  }
  next()
}

const requireAdmin = requireRoles('super_admin', 'admin')

module.exports = authenticate
module.exports.authenticate = authenticate
module.exports.normalizeRole = normalizeRole
module.exports.requireRoles = requireRoles
module.exports.requireAdmin = requireAdmin
module.exports.requireSuperAdmin = requireSuperAdmin
