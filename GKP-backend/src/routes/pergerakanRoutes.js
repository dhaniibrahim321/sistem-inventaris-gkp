const router = require('express').Router()
const authenticate = require('../middleware/auth')
const { importLimiter } = require('../middleware/rateLimiter')
const pergerakan = require('../controllers/pergerakanController')

router.use(authenticate)

router.get('/', pergerakan.listPergerakan)
router.post('/import/check', pergerakan.checkImportPergerakan)
router.post('/import', importLimiter, pergerakan.importPergerakan)
router.post('/batch', pergerakan.createPergerakanBatch)
router.post('/', pergerakan.createPergerakan)

module.exports = router
