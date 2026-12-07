const router = require('express').Router()
const { authenticate, requireAdmin } = require('../middleware/auth')
const { importLimiter } = require('../middleware/rateLimiter')
const ctrl = require('../controllers/transferController')

router.use(authenticate, requireAdmin)

router.post('/batch', ctrl.createTransferBatch)
router.post('/import/check', ctrl.checkImportTransfer)
router.post('/import', importLimiter, ctrl.importTransfer)

module.exports = router
