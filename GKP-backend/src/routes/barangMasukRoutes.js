const router = require('express').Router()
const authenticate = require('../middleware/auth')
const { importLimiter } = require('../middleware/rateLimiter')
const barangMasuk = require('../controllers/barangMasukController')

router.use(authenticate)

router.get('/', barangMasuk.listBarangMasuk)
router.get('/import/check', barangMasuk.checkImportHash)
router.post('/import', importLimiter, barangMasuk.importBarangMasuk)
router.post('/', barangMasuk.createBarangMasuk)

module.exports = router
