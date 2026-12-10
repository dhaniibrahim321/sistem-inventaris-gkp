import axios from 'axios'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'

const LAST_ACTIVE_PATH_KEY = 'sigkp_last_path'

export function parseJwtPayload(token) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    return JSON.parse(atob(padded))
  } catch {
    return null
  }
}

export function isStoredTokenActive() {
  const token = localStorage.getItem('token') || localStorage.getItem('sigkp_token')
  if (!token) return false
  const payload = parseJwtPayload(token)
  if (!payload || typeof payload.exp !== 'number') return false
  return payload.exp * 1000 > Date.now()
}

export function shouldRefreshStoredToken() {
  const token = localStorage.getItem('token') || localStorage.getItem('sigkp_token')
  if (!token) return false
  const payload = parseJwtPayload(token)
  if (!payload || typeof payload.exp !== 'number') return false
  const expMs = payload.exp * 1000
  const now = Date.now()
  if (expMs <= now) return false
  const iatMs = typeof payload.iat === 'number' ? payload.iat * 1000 : expMs - 12 * 60 * 60 * 1000
  const ttl = Math.max(expMs - iatMs, 60000)
  return now >= iatMs + ttl * 0.25
}

export function saveLastActivePath(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path === '/') return
  localStorage.setItem(LAST_ACTIVE_PATH_KEY, path)
}

export function getLastActivePath() {
  const saved = localStorage.getItem(LAST_ACTIVE_PATH_KEY)
  if (saved && saved.startsWith('/') && saved !== '/') return saved
  return '/dashboard'
}

export function clearAuthSession() {
  localStorage.removeItem('token')
  localStorage.removeItem('sigkp_token')
  localStorage.removeItem('user')
  localStorage.removeItem(LAST_ACTIVE_PATH_KEY)
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
})

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token') || localStorage.getItem('sigkp_token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const message =
      error.response?.data?.message ||
      error.message ||
      'Terjadi kesalahan saat menghubungi server.'

    const isAuthRequest =
      error.config?.url?.includes('/auth/login') ||
      error.config?.url?.includes('/auth/register')

    if (status === 401 && !isAuthRequest) {
      clearAuthSession()
      sessionStorage.setItem('auth_notice', message)
      if (window.location.pathname !== '/') {
        window.location.href = '/'
      }
    }

    const wrapped = new Error(message)
    wrapped.status = status
    wrapped.response = error.response
    return Promise.reject(wrapped)
  }
)

export default apiClient
