
const router = require('express').Router()
const { authenticate } = require('../middleware/auth')
const riwayatController = require('../controllers/riwayatController')

router.use(authenticate)

router.get('/', riwayatController.getAll)
router.get('/import/:idImport', riwayatController.getImportDetail)

module.exports = router
