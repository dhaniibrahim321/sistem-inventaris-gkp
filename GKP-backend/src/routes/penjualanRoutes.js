const router = require('express').Router()
const authenticate = require('../middleware/auth')
const { importLimiter } = require('../middleware/rateLimiter')
const penjualan = require('../controllers/penjualanController')

router.use(authenticate)

router.post('/import/check', penjualan.checkImportPenjualan)
router.post('/import', importLimiter, penjualan.importPenjualan)

module.exports = router
