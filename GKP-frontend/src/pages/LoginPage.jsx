import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react'

import logoGKP from '../assets/logo_GKP.png'
import loginBg from '../assets/login_image.png'
import apiClient, {
  clearAuthSession,
  getLastActivePath,
  isStoredTokenActive,
} from '../services/apiClient'
import { ajukanResetPasswordStaf, registerStaf } from '../services/userService'

const USERNAME_RE = /^[a-zA-Z0-9._]{3,30}$/

const inputBaseClass =
  'w-full rounded-xl border border-white/80 bg-white px-4 py-2.5 text-sm text-slate-900 ' +
  'placeholder:text-slate-400 transition focus:border-[#C2B6FE] focus:outline-none ' +
  'focus:ring-2 focus:ring-[#C2B6FE]/70 disabled:opacity-60'

function PasswordInput({
  id,
  label,
  placeholder,
  value,
  onChange,
  disabled = false,
  autoComplete = 'current-password',
}) {
  const [visible, setVisible] = useState(false)
  const [capsLock, setCapsLock] = useState(false)

  function handleKeyState(e) {
    if (typeof e.getModifierState === 'function') {
      setCapsLock(e.getModifierState('CapsLock'))
    }
  }

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-semibold tracking-wide text-white/95"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          placeholder={placeholder}
          value={value}
          disabled={disabled}
          autoComplete={autoComplete}
          onChange={onChange}
          onKeyDown={handleKeyState}
          onKeyUp={handleKeyState}
          onBlur={() => setCapsLock(false)}
          className={`${inputBaseClass} pr-11`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A7CD9]"
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      {capsLock && (
        <p className="mt-1 text-[11px] font-medium text-amber-200">
          Caps Lock sedang menyala.
        </p>
      )}
    </div>
  )
}

export default function LoginPage({ onLoginSuccess }) {
  const [mode, setMode] = useState('login')
  const [nama, setNama] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [konfirmasiPassword, setKonfirmasiPassword] = useState('')
  const [error, setError] = useState(() => {
    const notice = sessionStorage.getItem('auth_notice')
    if (notice) {
      sessionStorage.removeItem('auth_notice')
      return notice
    }
    return ''
  })
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  if (isStoredTokenActive()) {
    return <Navigate to={getLastActivePath()} replace />
  }

  if (localStorage.getItem('token') || localStorage.getItem('sigkp_token')) {
    clearAuthSession()
  }

  function switchMode(nextMode) {
    setMode(nextMode)
    setError('')
    setSuccess('')
    setPassword('')
    setKonfirmasiPassword('')
  }

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!username.trim()) {
      setError('Username wajib diisi.')
      return
    }

    if (!password) {
      setError('Password wajib diisi.')
      return
    }

    try {
      setLoading(true)
      const res = await apiClient.post('/auth/login', {
        username: username.trim(),
        password,
      })

      if (res.data?.data?.token) {
        localStorage.setItem('token', res.data.data.token)
        if (res.data.data.user) {
          localStorage.setItem('user', JSON.stringify(res.data.data.user))
        }
      }

      if (typeof onLoginSuccess === 'function') {
        onLoginSuccess().catch(() => {})
      }

      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Gagal login. Periksa kembali username dan password Anda.')
    } finally {
      setLoading(false)
    }
  }

  async function handleRegister(e) {
    e.preventDefault()
    setError('')
    setSuccess('')

    const cleanNama = nama.trim()
    const cleanUsername = username.trim()

    if (!cleanNama) {
      setError('Nama lengkap wajib diisi.')
      return
    }

    if (!USERNAME_RE.test(cleanUsername)) {
      setError('Username harus 3–30 karakter (huruf, angka, titik, atau garis bawah).')
      return
    }

    if (password.length < 8) {
      setError('Password minimal 8 karakter.')
      return
    }

    if (password !== konfirmasiPassword) {
      setError('Konfirmasi password tidak cocok.')
      return
    }

    try {
      setLoading(true)
      const res = await registerStaf({
        nama: cleanNama,
        username: cleanUsername,
        password,
        konfirmasi_password: konfirmasiPassword,
      })
      setSuccess(
        res?.message ||
          'Pendaftaran berhasil. Akun Anda menunggu persetujuan Super Admin.'
      )
      setNama('')
      setUsername('')
      setPassword('')
      setKonfirmasiPassword('')
      setMode('login')
    } catch (err) {
      setError(err.message || 'Pendaftaran gagal. Silakan coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  async function handleForgotPassword(e) {
    e.preventDefault()
    setError('')
    setSuccess('')

    const cleanUsername = username.trim()

    if (!USERNAME_RE.test(cleanUsername)) {
      setError('Masukkan username yang valid (3–30 karakter: huruf, angka, titik, atau garis bawah).')
      return
    }

    if (password.length < 8) {
      setError('Kata sandi baru minimal 8 karakter.')
      return
    }

    if (password !== konfirmasiPassword) {
      setError('Konfirmasi kata sandi baru tidak cocok.')
      return
    }

    try {
      setLoading(true)
      const res = await ajukanResetPasswordStaf({
        username: cleanUsername,
        password,
        konfirmasi_password: konfirmasiPassword,
      })
      setSuccess(
        res?.message ||
          'Jika username terdaftar sebagai akun staf aktif, permintaan reset kata sandi telah dikirim ke Super Admin.'
      )
      setPassword('')
      setKonfirmasiPassword('')
      setMode('login')
    } catch (err) {
      setError(err.message || 'Gagal mengajukan reset kata sandi.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#17112B]">
      <img
        src={loginBg}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-[center_52%]"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(120deg, rgba(18, 13, 38, 0.90) 0%, rgba(41, 31, 78, 0.76) 52%, rgba(68, 53, 118, 0.64) 100%)',
        }}
      />

      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-5 py-10 sm:px-8 lg:px-12">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-7">
          <img
            src={logoGKP}
            alt="Logo Gudang Kosmetik Purwokerto"
            className="-ml-2 -mb-4 h-28 w-auto object-contain sm:h-36"
          />

          <h1 className="text-3xl font-extrabold leading-[1.12] tracking-[-0.025em] text-white sm:text-4xl lg:text-5xl">
            KELOLA INVENTARIS
            <span className="mt-2 block text-xl font-bold tracking-[-0.015em] text-[#E6E0FF] sm:text-2xl lg:text-3xl">
              GUDANG KOSMETIK PURWOKERTO
            </span>
          </h1>

          <p className="mt-4 max-w-[50ch] text-sm leading-relaxed text-[#EDE9FE] sm:text-base">
            Pantau stok gudang, rak display, dan masa kedaluwarsa secara rapi dan terkendali.
          </p>
        </div>

        <div className="lg:col-span-5">
          <div className="w-full rounded-3xl border border-white/25 bg-slate-950/45 p-6 backdrop-blur-xl sm:p-8">
            <div className="mb-5 flex flex-col items-center text-center">
              <img
                src={logoGKP}
                alt="Logo SIGKP"
                className="-my-3 h-20 w-auto object-contain"
              />

              {mode === 'login' && (
                <>
                  <h2 className="mt-2 text-xl font-bold tracking-tight text-white">
                    Selamat Datang Kembali
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#E2DCF8]">
                    Masuk ke akun Anda untuk mulai mengelola inventaris gudang.
                  </p>
                </>
              )}

              {mode === 'register' && (
                <>
                  <h2 className="mt-2 text-xl font-bold tracking-tight text-white">
                    Buat Akun Staf Gudang
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#E2DCF8]">
                    Isi data diri di bawah untuk mengajukan akses staf baru.
                  </p>
                </>
              )}

              {mode === 'forgot' && (
                <>
                  <h2 className="mt-2 text-xl font-bold tracking-tight text-white">
                    Lupa Kata Sandi Staf
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#E2DCF8]">
                    Masukkan username staf dan kata sandi baru untuk diverifikasi Super Admin.
                  </p>
                </>
              )}
            </div>

            {mode === 'forgot' ? (
              <div className="mb-4">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-[#E6E0FF] transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2B6FE]"
                >
                  <ArrowLeft size={14} />
                  Kembali ke Masuk
                </button>
              </div>
            ) : (
              <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-white/15 p-1">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`rounded-lg py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    mode === 'login'
                      ? 'bg-white text-slate-900'
                      : 'text-white/85 hover:text-white'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`rounded-lg py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    mode === 'register'
                      ? 'bg-white text-slate-900'
                      : 'text-white/85 hover:text-white'
                  }`}
                >
                  Daftar Staf
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-300/60 bg-rose-950/75 px-3.5 py-3 text-xs font-medium leading-relaxed text-rose-100"
              >
                <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-300" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-300/60 bg-emerald-950/75 px-3.5 py-3 text-xs font-medium leading-relaxed text-emerald-100"
              >
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-300" />
                <span>{success}</span>
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-white/95"
                  >
                    Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    placeholder="Masukkan username"
                    value={username}
                    disabled={loading}
                    onChange={(e) => {
                      setUsername(e.target.value)
                      setError('')
                    }}
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <PasswordInput
                    id="login-password"
                    label="Password"
                    placeholder="Masukkan password"
                    autoComplete="current-password"
                    value={password}
                    disabled={loading}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      setError('')
                    }}
                  />

                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-[#E6E0FF] underline underline-offset-4 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2B6FE] rounded"
                    >
                      Lupa kata sandi?
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#5B528D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4a4275] active:bg-[#3f3864] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2B6FE] focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Memproses...
                    </>
                  ) : (
                    'Masuk'
                  )}
                </button>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="reg-nama"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-white/95"
                  >
                    Nama Lengkap
                  </label>
                  <input
                    id="reg-nama"
                    type="text"
                    autoComplete="name"
                    placeholder="Masukkan nama lengkap"
                    value={nama}
                    disabled={loading}
                    onChange={(e) => {
                      setNama(e.target.value)
                      setError('')
                    }}
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-username"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-white/95"
                  >
                    Username
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    autoComplete="username"
                    placeholder="Contoh: rina.gudang"
                    value={username}
                    disabled={loading}
                    onChange={(e) => {
                      setUsername(e.target.value)
                      setError('')
                    }}
                    className={inputBaseClass}
                  />
                </div>

                <PasswordInput
                  id="reg-password"
                  label="Password"
                  placeholder="Minimal 8 karakter"
                  autoComplete="new-password"
                  value={password}
                  disabled={loading}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setError('')
                  }}
                />

                <PasswordInput
                  id="reg-confirm-password"
                  label="Konfirmasi Password"
                  placeholder="Ulangi password"
                  autoComplete="new-password"
                  value={konfirmasiPassword}
                  disabled={loading}
                  onChange={(e) => {
                    setKonfirmasiPassword(e.target.value)
                    setError('')
                  }}
                />

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#5B528D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4a4275] active:bg-[#3f3864] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2B6FE] focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Mendaftar...
                    </>
                  ) : (
                    'Ajukan Pendaftaran'
                  )}
                </button>

                <p className="pt-1 text-center text-xs leading-relaxed text-[#E2DCF8]">
                  Akun staf baru diverifikasi oleh Super Admin sebelum dapat digunakan login.
                </p>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgotPassword} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="forgot-username"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-white/95"
                  >
                    Username Staf
                  </label>
                  <input
                    id="forgot-username"
                    type="text"
                    autoComplete="username"
                    placeholder="Masukkan username staf"
                    value={username}
                    disabled={loading}
                    onChange={(e) => {
                      setUsername(e.target.value)
                      setError('')
                    }}
                    className={inputBaseClass}
                  />
                </div>

                <PasswordInput
                  id="forgot-password"
                  label="Kata Sandi Baru"
                  placeholder="Minimal 8 karakter"
                  autoComplete="new-password"
                  value={password}
                  disabled={loading}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setError('')
                  }}
                />

                <PasswordInput
                  id="forgot-confirm-password"
                  label="Konfirmasi Kata Sandi Baru"
                  placeholder="Ulangi kata sandi baru"
                  autoComplete="new-password"
                  value={konfirmasiPassword}
                  disabled={loading}
                  onChange={(e) => {
                    setKonfirmasiPassword(e.target.value)
                    setError('')
                  }}
                />

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#5B528D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4a4275] active:bg-[#3f3864] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2B6FE] focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Mengirim...
                    </>
                  ) : (
                    'Ajukan Reset Kata Sandi'
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
        </div>
      </div>

      <footer className="relative z-10 px-5 pb-5 text-center text-xs text-[#E6E0FF]">
        &copy; 2026 Gudang Kosmetik Purwokerto. Seluruh hak cipta dilindungi.
      </footer>
    </div>
  )
}
