const router = require('express').Router()
const { authenticate, requireAdmin } = require('../middleware/auth')
const c = require('../controllers/stokController')

router.use(authenticate)

router.get('/', c.daftar)
router.get('/barang/:idBarang', c.detail)
router.put('/kloter/:idKloter', requireAdmin, c.sesuaikan)
router.post('/kloter/tarik', requireAdmin, c.tarikKloter)
router.post('/kloter/:idKloter/kurangi-display', requireAdmin, c.kurangiDisplay)
router.post('/kloter/:idKloter/kurangi-gudang', requireAdmin, c.kurangiGudang)
router.delete('/kloter/:idKloter', requireAdmin, c.hapusKloter)

module.exports = router
