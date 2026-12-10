import { useEffect, useRef, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'
import {
  clearAuthSession,
  isStoredTokenActive,
  saveLastActivePath,
  shouldRefreshStoredToken,
} from '../../services/apiClient'
import { refreshAuthSession } from '../../services/userService'

const ACTIVITY_REFRESH_COOLDOWN_MS = 60 * 1000
const IDLE_CHECK_INTERVAL_MS = 60 * 1000

export default function MainLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const lastActivityRef = useRef(0)
  const lastRefreshAttemptRef = useRef(0)
  const refreshingRef = useRef(false)
  const activeSession = isStoredTokenActive()

  useEffect(() => {
    if (!activeSession) return
    saveLastActivePath(`${location.pathname}${location.search || ''}`)
  }, [activeSession, location.pathname, location.search])

  useEffect(() => {
    if (!activeSession) return undefined

    lastActivityRef.current = Date.now()

    const expireAndRedirect = () => {
      clearAuthSession()
      sessionStorage.setItem('auth_notice', 'Sesi login sudah berakhir. Silakan login kembali.')
      navigate('/', { replace: true })
    }

    const triggerSlidingRefresh = () => {
      const now = Date.now()
      if (!isStoredTokenActive()) {
        expireAndRedirect()
        return
      }
      if (
        refreshingRef.current ||
        now - lastRefreshAttemptRef.current < ACTIVITY_REFRESH_COOLDOWN_MS ||
        !shouldRefreshStoredToken()
      ) {
        return
      }
      refreshingRef.current = true
      lastRefreshAttemptRef.current = now
      refreshAuthSession()
        .catch(() => {})
        .finally(() => {
          refreshingRef.current = false
        })
    }

    const handleActivity = () => {
      const now = Date.now()
      if (now - lastActivityRef.current < 5000) return
      lastActivityRef.current = now
      triggerSlidingRefresh()
    }

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return
      if (!isStoredTokenActive()) {
        expireAndRedirect()
        return
      }
      lastActivityRef.current = Date.now()
      triggerSlidingRefresh()
    }

    const events = ['pointerdown', 'keydown', 'scroll']
    events.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }))
    document.addEventListener('visibilitychange', handleVisibility)

    const timer = window.setInterval(() => {
      if (!isStoredTokenActive()) {
        expireAndRedirect()
        return
      }
      if (Date.now() - lastActivityRef.current <= 5 * 60 * 1000) {
        triggerSlidingRefresh()
      }
    }, IDLE_CHECK_INTERVAL_MS)

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, handleActivity))
      document.removeEventListener('visibilitychange', handleVisibility)
      window.clearInterval(timer)
    }
  }, [activeSession, navigate])

  if (!activeSession) {
    clearAuthSession()
    return <Navigate to="/" replace />
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-h-screen flex-col lg:ml-64">
        <Header onMenuClick={() => setSidebarOpen(true)} />

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>

        <footer className="border-t border-slate-200/80 px-4 py-3 text-center text-xs text-slate-500 sm:px-6">
          &copy; 2026 Gudang Kosmetik Purwokerto. Seluruh hak cipta dilindungi.
        </footer>
      </div>
    </div>
  )
}
