
const router = require('express').Router();
const { authenticate, requireAdmin } = require('../middleware/auth');
const barangController = require('../controllers/barangController');

router.use(authenticate);

router.get('/', barangController.getAll);
router.get('/:id', barangController.getById);
router.post('/', requireAdmin, barangController.create);
router.put('/:id', requireAdmin, barangController.update);
router.delete('/:id', requireAdmin, barangController.softDelete);

module.exports = router;
