const router = require('express').Router()
const { authenticate, requireAdmin } = require('../middleware/auth')
const { importLimiter } = require('../middleware/rateLimiter')
const penjualan = require('../controllers/penjualanController')

router.use(authenticate, requireAdmin)

router.post('/import/check', penjualan.checkImportPenjualan)
router.post('/import', importLimiter, penjualan.importPenjualan)

module.exports = router
