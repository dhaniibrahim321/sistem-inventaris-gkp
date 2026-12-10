const router = require('express').Router()
const fs = require('fs')
const path = require('path')
const { sendSuccess } = require('../utils/response')

router.get('/health', (req, res) => sendSuccess(res, { message: 'SIGKP API berjalan.' }))

// Registrasi modul rute secara otomatis jika file rute ada

const routes = [
  { prefix: '/auth', file: './authRoutes.js' },
  { prefix: '/barang', file: './barang.js' },
  { prefix: '/riwayat', file: './riwayatRoutes.js' },
  { prefix: '/barang-masuk', file: './barangMasukRoutes.js' },
  { prefix: '/penjualan', file: './penjualanRoutes.js' },
  { prefix: '/pergerakan', file: './pergerakanRoutes.js' },
  { prefix: '/transfer', file: './transferRoutes.js' },
  { prefix: '/retur', file: './returRoutes.js' },
  { prefix: '/kloter', file: './kloterRoutes.js' },
]

for (const r of routes) {
  if (fs.existsSync(path.join(__dirname, r.file))) {
    router.use(r.prefix, require(r.file))
  }
}

router.use('/dashboard', require('./dashboardRoutes'))
router.use('/stok', require('./stokRoutes'))
router.use('/opname', require('./opnameRoutes'))

module.exports = router
