import apiClient, { clearAuthSession } from './apiClient'

export async function registerStaf(data) {
  const response = await apiClient.post('/auth/register', data)
  return response.data
}

export async function syncCurrentUser() {
  const response = await apiClient.get('/auth/me')
  const user = response.data?.data?.user
  if (user && typeof user === 'object') {
    const normalized = { ...user, role: normalizeRole(user.role) }
    localStorage.setItem('user', JSON.stringify(normalized))
    window.dispatchEvent(new Event('auth-user-updated'))
    return normalized
  }
  return null
}

export async function refreshAuthSession() {
  const response = await apiClient.post('/auth/refresh')
  const payload = response.data?.data
  if (payload?.token) {
    localStorage.setItem('token', payload.token)
  }
  if (payload?.user && typeof payload.user === 'object') {
    const normalized = { ...payload.user, role: normalizeRole(payload.user.role) }
    localStorage.setItem('user', JSON.stringify(normalized))
    window.dispatchEvent(new Event('auth-user-updated'))
  }
  return payload || null
}

export async function getDaftarStaf() {
  const response = await apiClient.get('/auth/users')
  return response.data?.data
}

export async function getPendingCount() {
  const response = await apiClient.get('/auth/users/pending-count')
  return Number(response.data?.data?.pending_count || 0)
}

export async function verifikasiStaf(idUser, action, role) {
  const payload = role ? { action, role } : { action }
  const response = await apiClient.patch(`/auth/users/${idUser}/verify`, payload)
  return response.data
}

export async function ubahRoleStaf(idUser, role) {
  const response = await apiClient.patch(`/auth/users/${idUser}/role`, { role })
  return response.data
}

export async function nonaktifkanStaf(idUser) {
  const response = await apiClient.patch(`/auth/users/${idUser}/deactivate`)
  return response.data
}

export async function ajukanResetPasswordStaf(data) {
  const response = await apiClient.post('/auth/forgot-password', data)
  return response.data
}

export async function ubahPasswordSaya(data) {
  const response = await apiClient.patch('/auth/change-password', data)
  return response.data
}

export async function getDaftarResetPassword() {
  const response = await apiClient.get('/auth/password-resets')
  return response.data?.data
}

export async function verifikasiResetPassword(idReset, action) {
  const response = await apiClient.patch(`/auth/password-resets/${idReset}/verify`, { action })
  return response.data
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem('user')
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export { clearAuthSession }

export function normalizeRole(role) {
  const raw = String(role || '').trim().toLowerCase()
  if (raw === 'super_admin') return 'super_admin'
  if (raw === 'admin') return 'admin'
  return 'staf'
}

export function isSuperAdminRole(role) {
  return normalizeRole(role) === 'super_admin'
}

export function isAdminOrAbove(role) {
  const norm = normalizeRole(role)
  return norm === 'super_admin' || norm === 'admin'
}

export function formatRoleLabel(role) {
  const norm = normalizeRole(role)
  if (norm === 'super_admin') return 'Super Admin'
  if (norm === 'admin') return 'Admin'
  return 'Staf'
}
