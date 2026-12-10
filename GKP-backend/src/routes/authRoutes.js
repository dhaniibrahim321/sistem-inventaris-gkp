const router = require('express').Router()
const { authenticate, requireSuperAdmin } = require('../middleware/auth')
const {
  loginLimiter,
  registerLimiter,
  resetPasswordLimiter,
  changePasswordLimiter,
} = require('../middleware/rateLimiter')
const auth = require('../controllers/authController')

router.post('/login', loginLimiter, auth.login)
router.post('/register', registerLimiter, auth.register)
router.post('/forgot-password', resetPasswordLimiter, auth.forgotPassword)
router.patch('/change-password', authenticate, changePasswordLimiter, auth.changePassword)
router.post('/refresh', authenticate, auth.refresh)
router.get('/me', authenticate, auth.me)
router.get('/users', authenticate, requireSuperAdmin, auth.listUsers)
router.get('/users/pending-count', authenticate, requireSuperAdmin, auth.pendingCount)
router.patch('/users/:id/verify', authenticate, requireSuperAdmin, auth.verifyUser)
router.patch('/users/:id/role', authenticate, requireSuperAdmin, auth.updateUserRole)
router.patch('/users/:id/deactivate', authenticate, requireSuperAdmin, auth.deactivateUser)
router.get('/password-resets', authenticate, requireSuperAdmin, auth.listPasswordResets)
router.patch('/password-resets/:id/verify', authenticate, requireSuperAdmin, auth.verifyPasswordReset)

module.exports = router
