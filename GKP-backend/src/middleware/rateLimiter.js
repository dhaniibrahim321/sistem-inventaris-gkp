const rateLimit = require('express-rate-limit')

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Terlalu banyak permintaan dari perangkat Anda. Silakan coba lagi setelah 15 menit.',
    data: null,
  },
})

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    status: 'error',
    message: 'Terlalu banyak percobaan login yang gagal. Akun dikunci sementara selama 15 menit demi keamanan.',
    data: null,
  },
})

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Terlalu banyak percobaan pendaftaran dari perangkat Anda. Silakan coba lagi setelah 1 jam.',
    data: null,
  },
})

const resetPasswordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Terlalu banyak pengajuan reset kata sandi dari perangkat Anda. Silakan coba lagi setelah 1 jam.',
    data: null,
  },
})

const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    status: 'error',
    message: 'Terlalu banyak percobaan ubah kata sandi yang gagal. Silakan coba lagi setelah 15 menit.',
    data: null,
  },
})

const importLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Terlalu banyak proses import dalam waktu singkat. Silakan tunggu 15 menit sebelum mengulang.',
    data: null,
  },
})

module.exports = {
  apiLimiter,
  loginLimiter,
  registerLimiter,
  resetPasswordLimiter,
  changePasswordLimiter,
  importLimiter,
}
