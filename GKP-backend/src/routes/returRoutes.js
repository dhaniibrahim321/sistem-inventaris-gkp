const router = require('express').Router()
const { authenticate, requireAdmin } = require('../middleware/auth')
const { importLimiter } = require('../middleware/rateLimiter')
const ctrl = require('../controllers/returController')

router.use(authenticate, requireAdmin)

router.post('/batch', ctrl.createReturBatch)
router.post('/import/check', ctrl.checkImportRetur)
router.post('/import', importLimiter, ctrl.importRetur)

module.exports = router
