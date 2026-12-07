import { useEffect, useState } from 'react'
import {
  Settings,
  AlertTriangle,
  CalendarClock,
  Save,
  RotateCcw,
  UserCheck,
  Users,
  Check,
  X,
  UserX,
  Loader2,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import {
  formatRoleLabel,
  getDaftarResetPassword,
  getDaftarStaf,
  getStoredUser,
  isSuperAdminRole,
  nonaktifkanStaf,
  normalizeRole,
  ubahPasswordSaya,
  ubahRoleStaf,
  verifikasiResetPassword,
  verifikasiStaf,
} from '../services/userService'
import { formatTanggal } from '../utils/dateHelpers'

const DEFAULT_SETTINGS = {
  stokKritisGudang: 5,
  stokKritisDisplay: 3,
  kadaluarsaBulan: 3,
  kadaluarsaMendesakHari: 30,
}

function loadSettings() {
  try {
    const saved = localStorage.getItem('inventaris_settings')
    if (!saved) return DEFAULT_SETTINGS

    return {
      ...DEFAULT_SETTINGS,
      ...JSON.parse(saved),
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

function SettingCard({ icon: Icon, title, description, badge, children }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm">
      <div className="flex items-start justify-between gap-3 p-4 border-b border-slate-100">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <Icon size={18} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
            <p className="text-xs text-slate-400 mt-0.5">{description}</p>
          </div>
        </div>
        {badge}
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

function NumberInput({ label, value, onChange, suffix, min = 0 }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1.5">
        {label}
      </label>
      <div className="flex">
        <input
          type="number"
          min={min}
          value={value}
          onChange={(e) => {
            const raw = e.target.value
            const next = raw === '' ? min : Number(raw)
            onChange(Math.max(min, Number.isFinite(next) ? next : min))
          }}
          className="w-full rounded-l-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-200 focus:border-violet-300"
        />
        {suffix && (
          <div className="px-3 py-2 bg-slate-50 border border-l-0 border-slate-200 rounded-r-lg text-xs text-slate-500 flex items-center">
            {suffix}
          </div>
        )}
      </div>
    </div>
  )
}

function SettingPasswordInput({ id, label, value, onChange, placeholder, disabled }) {
  const [visible, setVisible] = useState(false)

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-600 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          disabled={disabled}
          onChange={onChange}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-10 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-200 focus:border-violet-300 disabled:bg-slate-50"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          {visible ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
    </div>
  )
}

const STATUS_STYLE = {
  aktif: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  nonaktif: 'bg-slate-100 text-slate-600 border-slate-200',
  ditolak: 'bg-rose-50 text-rose-700 border-rose-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
}

const STATUS_LABEL = {
  aktif: 'Aktif',
  nonaktif: 'Nonaktif',
  ditolak: 'Ditolak',
  pending: 'Menunggu',
}

export default function SettingsPage() {
  const user = getStoredUser()
  const isSuperAdmin = isSuperAdminRole(user?.role)

  const [settings, setSettings] = useState(loadSettings)
  const [saved, setSaved] = useState(false)

  const [staffList, setStaffList] = useState([])
  const [resetList, setResetList] = useState([])
  const [pendingRoleChoice, setPendingRoleChoice] = useState({})
  const [loadingStaff, setLoadingStaff] = useState(false)
  const [actionUserId, setActionUserId] = useState(null)
  const [actionResetId, setActionResetId] = useState(null)
  const [staffNotice, setStaffNotice] = useState({ type: '', text: '' })

  const [passwordLama, setPasswordLama] = useState('')
  const [passwordBaru, setPasswordBaru] = useState('')
  const [konfirmasiPasswordBaru, setKonfirmasiPasswordBaru] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordNotice, setPasswordNotice] = useState({ type: '', text: '' })

  useEffect(() => {
    setSaved(false)
  }, [settings])

  async function loadStaff() {
    if (!isSuperAdmin) return
    setLoadingStaff(true)
    try {
      const [dataStaff, dataResets] = await Promise.all([
        getDaftarStaf(),
        getDaftarResetPassword(),
      ])
      setStaffList(Array.isArray(dataStaff?.items) ? dataStaff.items : [])
      setResetList(Array.isArray(dataResets?.items) ? dataResets.items : [])
    } catch (err) {
      setStaffNotice({ type: 'error', text: err.message || 'Gagal memuat daftar akun staf.' })
    } finally {
      setLoadingStaff(false)
    }
  }

  useEffect(() => {
    loadStaff()
  }, [isSuperAdmin])

  function update(key, value) {
    setSettings((prev) => ({ ...prev, [key]: value }))
  }

  function handleSave() {
    localStorage.setItem('inventaris_settings', JSON.stringify(settings))
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  function handleReset() {
    const yakin = window.confirm('Kembalikan semua pengaturan ke nilai awal?')
    if (!yakin) return

    setSettings(DEFAULT_SETTINGS)
    localStorage.setItem('inventaris_settings', JSON.stringify(DEFAULT_SETTINGS))
  }

  async function handleVerify(item, action) {
    if (action === 'reject') {
      const yakin = window.confirm(
        `Tolak permohonan akun "${item.nama}" (${item.username})?`
      )
      if (!yakin) return
    }

    const chosenRole =
      action === 'approve' ? pendingRoleChoice[item.id_user] || 'staf' : undefined

    setActionUserId(item.id_user)
    setStaffNotice({ type: '', text: '' })
    try {
      const res = await verifikasiStaf(item.id_user, action, chosenRole)
      setStaffNotice({ type: 'success', text: res.message })
      await loadStaff()
      window.dispatchEvent(new Event('staff-verification-updated'))
    } catch (err) {
      setStaffNotice({ type: 'error', text: err.message })
    } finally {
      setActionUserId(null)
    }
  }

  async function handleChangeRole(item, roleBaru) {
    if (roleBaru === normalizeRole(item.role)) return
    const yakin = window.confirm(
      `Ubah role akun "${item.nama}" (@${item.username}) menjadi ${formatRoleLabel(roleBaru)}?`
    )
    if (!yakin) return

    setActionUserId(item.id_user)
    setStaffNotice({ type: '', text: '' })
    try {
      const res = await ubahRoleStaf(item.id_user, roleBaru)
      setStaffNotice({ type: 'success', text: res.message })
      await loadStaff()
    } catch (err) {
      setStaffNotice({ type: 'error', text: err.message })
    } finally {
      setActionUserId(null)
    }
  }

  async function handleDeactivate(item) {
    const yakin = window.confirm(
      `Nonaktifkan akun staf "${item.nama}" (${item.username})?\n\nAkun ini tidak akan bisa login lagi, namun seluruh riwayat transaksinya tetap tersimpan.`
    )
    if (!yakin) return

    setActionUserId(item.id_user)
    setStaffNotice({ type: '', text: '' })
    try {
      const res = await nonaktifkanStaf(item.id_user)
      setStaffNotice({ type: 'success', text: res.message })
      await loadStaff()
      window.dispatchEvent(new Event('staff-verification-updated'))
    } catch (err) {
      setStaffNotice({ type: 'error', text: err.message })
    } finally {
      setActionUserId(null)
    }
  }

  async function handleVerifyReset(item, action) {
    if (action === 'reject') {
      const yakin = window.confirm(
        `Tolak permintaan reset kata sandi dari "${item.nama}" (@${item.username})?`
      )
      if (!yakin) return
    }

    setActionResetId(item.id_reset)
    setStaffNotice({ type: '', text: '' })
    try {
      const res = await verifikasiResetPassword(item.id_reset, action)
      setStaffNotice({ type: 'success', text: res.message })
      await loadStaff()
      window.dispatchEvent(new Event('staff-verification-updated'))
    } catch (err) {
      setStaffNotice({ type: 'error', text: err.message })
    } finally {
      setActionResetId(null)
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault()
    setPasswordNotice({ type: '', text: '' })

    if (!passwordLama) {
      setPasswordNotice({ type: 'error', text: 'Kata sandi lama wajib diisi.' })
      return
    }
    if (passwordBaru.length < 8) {
      setPasswordNotice({ type: 'error', text: 'Kata sandi baru minimal 8 karakter.' })
      return
    }
    if (passwordBaru !== konfirmasiPasswordBaru) {
      setPasswordNotice({ type: 'error', text: 'Konfirmasi kata sandi baru tidak cocok.' })
      return
    }
    if (passwordLama === passwordBaru) {
      setPasswordNotice({ type: 'error', text: 'Kata sandi baru harus berbeda dari kata sandi lama.' })
      return
    }

    setSavingPassword(true)
    try {
      const res = await ubahPasswordSaya({
        password_lama: passwordLama,
        password_baru: passwordBaru,
        konfirmasi_password: konfirmasiPasswordBaru,
      })
      setPasswordNotice({
        type: 'success',
        text: res?.message || 'Kata sandi berhasil diperbarui.',
      })
      setPasswordLama('')
      setPasswordBaru('')
      setKonfirmasiPasswordBaru('')
    } catch (err) {
      setPasswordNotice({
        type: 'error',
        text: err.message || 'Gagal memperbarui kata sandi.',
      })
    } finally {
      setSavingPassword(false)
    }
  }

  const pendingUsers = staffList.filter((u) => u.status === 'pending' && u.is_deleted === 0)
  const processedUsers = staffList.filter((u) => u.status !== 'pending')

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-violet-100 text-violet-600 flex items-center justify-center">
              <Settings size={19} />
            </div>
            <h1 className="text-xl font-semibold text-slate-800">Pengaturan</h1>
          </div>
          <p className="text-sm text-slate-500 mt-1 ml-11">
            Atur batas peringatan stok dan kedaluwarsa.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw size={15} />
            Reset
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700"
          >
            <Save size={15} />
            Simpan Pengaturan
          </button>
        </div>
      </div>

      {saved && (
        <div className="bg-emerald-50 border border-emerald-100 text-emerald-600 rounded-lg px-4 py-3 text-xs font-medium">
          ✓ Pengaturan berhasil disimpan.
        </div>
      )}

      <SettingCard
        icon={AlertTriangle}
        title="Peringatan Stok"
        description="Tentukan batas stok yang dianggap kritis."
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <NumberInput
            label="Stok kritis gudang"
            value={settings.stokKritisGudang}
            onChange={(value) => update('stokKritisGudang', value)}
            suffix="pcs"
          />
          <NumberInput
            label="Stok kritis display"
            value={settings.stokKritisDisplay}
            onChange={(value) => update('stokKritisDisplay', value)}
            suffix="pcs"
          />
        </div>
      </SettingCard>

      <SettingCard
        icon={CalendarClock}
        title="Peringatan Kedaluwarsa"
        description="Tentukan kapan barang mulai muncul pada peringatan Dashboard."
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <NumberInput
            label="Mulai peringatan kedaluwarsa"
            value={settings.kadaluarsaBulan}
            onChange={(value) => update('kadaluarsaBulan', value)}
            suffix="bulan"
            min={1}
          />
          <NumberInput
            label="Peringatan kedaluwarsa mendesak"
            value={settings.kadaluarsaMendesakHari}
            onChange={(value) => update('kadaluarsaMendesakHari', value)}
            suffix="hari"
            min={1}
          />
        </div>
        <div className="mt-3 bg-amber-50 border border-amber-100 rounded-lg p-3">
          <p className="text-xs text-amber-700">
            Contoh: jika diatur <b>3 bulan</b>, setiap kloter dengan tanggal kedaluwarsa dalam sekitar 3 bulan akan muncul di Dashboard.
          </p>
        </div>
      </SettingCard>

      <SettingCard
        icon={KeyRound}
        title="Keamanan Akun (Ubah Kata Sandi)"
        description={`Perbarui kata sandi untuk akun ${user?.nama || 'Anda'} (@${user?.username || '-'}).`}
      >
        <form onSubmit={handleChangePassword} className="space-y-4">
          {passwordNotice.text && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                passwordNotice.type === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {passwordNotice.type === 'error' ? (
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
              ) : (
                <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
              )}
              <span>{passwordNotice.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <SettingPasswordInput
              id="chg-old-password"
              label="Kata sandi lama"
              placeholder="Masukkan sandi saat ini"
              value={passwordLama}
              disabled={savingPassword}
              onChange={(e) => {
                setPasswordLama(e.target.value)
                if (passwordNotice.text) setPasswordNotice({ type: '', text: '' })
              }}
            />
            <SettingPasswordInput
              id="chg-new-password"
              label="Kata sandi baru"
              placeholder="Minimal 8 karakter"
              value={passwordBaru}
              disabled={savingPassword}
              onChange={(e) => {
                setPasswordBaru(e.target.value)
                if (passwordNotice.text) setPasswordNotice({ type: '', text: '' })
              }}
            />
            <SettingPasswordInput
              id="chg-confirm-password"
              label="Konfirmasi kata sandi baru"
              placeholder="Ulangi sandi baru"
              value={konfirmasiPasswordBaru}
              disabled={savingPassword}
              onChange={(e) => {
                setKonfirmasiPasswordBaru(e.target.value)
                if (passwordNotice.text) setPasswordNotice({ type: '', text: '' })
              }}
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-2 rounded-lg bg-[#5B528D] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#4a4275] disabled:opacity-50"
            >
              {savingPassword ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Memperbarui...
                </>
              ) : (
                <>
                  <KeyRound size={14} />
                  Perbarui Kata Sandi
                </>
              )}
            </button>
          </div>
        </form>
      </SettingCard>

      {isSuperAdmin && (
        <>
          {staffNotice.text && (
            <div
              className={`rounded-lg px-4 py-3 text-xs font-medium border ${
                staffNotice.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}
            >
              {staffNotice.text}
            </div>
          )}

          <SettingCard
            icon={UserCheck}
            title="Verifikasi Pendaftaran Akun"
            description="Setujui atau tolak permohonan akun baru serta tentukan rolenya sebelum dapat login."
            badge={
              pendingUsers.length > 0 ? (
                <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 text-xs font-semibold">
                  {pendingUsers.length} menunggu
                </span>
              ) : null
            }
          >
            {loadingStaff ? (
              <div className="flex items-center justify-center py-6 text-slate-400 text-xs gap-2">
                <Loader2 size={16} className="animate-spin" />
                <span>Memuat permohonan akun...</span>
              </div>
            ) : pendingUsers.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Belum ada permohonan pendaftaran akun baru.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingUsers.map((item) => {
                  const busy = actionUserId === item.id_user
                  const selectedRole = pendingRoleChoice[item.id_user] || 'staf'
                  return (
                    <div
                      key={item.id_user}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-800">{item.nama}</p>
                        <p className="text-xs text-slate-500">
                          @{item.username} • Daftar {formatTanggal(String(item.created_at).slice(0, 10))}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={selectedRole}
                          disabled={busy}
                          aria-label={`Pilih role untuk ${item.nama}`}
                          onChange={(e) =>
                            setPendingRoleChoice((prev) => ({
                              ...prev,
                              [item.id_user]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-200 focus:border-violet-300 disabled:opacity-50"
                        >
                          <option value="staf">Staf</option>
                          <option value="admin">Admin</option>
                        </select>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVerify(item, 'approve')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Check size={14} />
                          Setujui
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVerify(item, 'reject')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 disabled:opacity-50"
                        >
                          <X size={14} />
                          Tolak
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </SettingCard>

          <SettingCard
            icon={KeyRound}
            title="Permintaan Reset Kata Sandi Staf"
            description="Verifikasi permohonan lupa kata sandi dari akun staf gudang aktif."
            badge={
              resetList.length > 0 ? (
                <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 text-xs font-semibold">
                  {resetList.length} menunggu
                </span>
              ) : null
            }
          >
            {loadingStaff ? (
              <div className="flex items-center justify-center py-6 text-slate-400 text-xs gap-2">
                <Loader2 size={16} className="animate-spin" />
                <span>Memuat permintaan reset kata sandi...</span>
              </div>
            ) : resetList.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Belum ada permintaan reset kata sandi dari staf.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {resetList.map((item) => {
                  const busy = actionResetId === item.id_reset
                  return (
                    <div
                      key={item.id_reset}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-800">{item.nama}</p>
                        <p className="text-xs text-slate-500">
                          @{item.username} • Diajukan {formatTanggal(String(item.created_at).slice(0, 10))}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVerifyReset(item, 'approve')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Check size={14} />
                          Setujui
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVerifyReset(item, 'reject')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 disabled:opacity-50"
                        >
                          <X size={14} />
                          Tolak
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </SettingCard>

          <SettingCard
            icon={Users}
            title="Daftar Akun Pengguna"
            description="Atur role Admin atau Staf dan nonaktifkan akun yang sudah tidak aktif. Riwayat transaksi lama tetap tersimpan."
          >
            {loadingStaff ? (
              <div className="flex items-center justify-center py-6 text-slate-400 text-xs gap-2">
                <Loader2 size={16} className="animate-spin" />
                <span>Memuat daftar akun...</span>
              </div>
            ) : processedUsers.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Belum ada akun pengguna terdaftar.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {processedUsers.map((item) => {
                  const busy = actionUserId === item.id_user
                  const isAktif = item.status === 'aktif' && item.is_deleted === 0
                  const statusKey = isAktif ? 'aktif' : item.status
                  const normalizedItemRole = normalizeRole(item.role)
                  return (
                    <div
                      key={item.id_user}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-slate-800 truncate">
                              {item.nama}
                            </p>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                STATUS_STYLE[statusKey] || STATUS_STYLE.nonaktif
                              }`}
                            >
                              {STATUS_LABEL[statusKey] || 'Nonaktif'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            @{item.username} • {formatRoleLabel(item.role)}
                          </p>
                        </div>
                      </div>

                      {isAktif && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
                          <select
                            value={normalizedItemRole}
                            disabled={busy}
                            aria-label={`Ubah role untuk ${item.nama}`}
                            onChange={(e) => handleChangeRole(item, e.target.value)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-200 focus:border-violet-300 disabled:opacity-50"
                          >
                            <option value="staf">Staf</option>
                            <option value="admin">Admin</option>
                          </select>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeactivate(item)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition disabled:opacity-50"
                          >
                            <UserX size={14} />
                            Nonaktifkan
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </SettingCard>
        </>
      )}
    </div>
  )
}
