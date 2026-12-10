import { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Package,
  PackagePlus,
  ArrowLeftRight,
  Truck,
  RotateCcw,
  BarChart3,
  Warehouse,
  Store,
  CalendarClock,
  ChevronDown,
  ClipboardCheck,
  History,
  LogOut,
  User,
  X,
} from 'lucide-react'

import logoGKP from '../../assets/logo_GKP.png'
import {
  clearAuthSession,
  formatRoleLabel,
  getStoredUser,
  isAdminOrAbove,
} from '../../services/userService'

const menuItems = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Kelola Data Barang', path: '/barang', icon: Package, adminOnly: true },
  { label: 'Pencatatan Barang', path: '/barang-masuk', icon: PackagePlus, adminOnly: true },
  {
    label: 'Pergerakan Barang',
    path: '/pergerakan',
    icon: ArrowLeftRight,
    children: [
      { label: 'Gudang ke Display', path: '/pergerakan', icon: ArrowLeftRight, end: true },
      { label: 'Transfer Cabang', path: '/pergerakan/transfer-cabang', icon: Truck, adminOnly: true },
      { label: 'Retur & Barang Rusak', path: '/pergerakan/retur-rusak', icon: RotateCcw, adminOnly: true },
    ],
  },
  {
    label: 'Stok Barang',
    path: '/stok',
    icon: BarChart3,
    children: [
      { label: 'Stok Gudang', path: '/stok/gudang', icon: Warehouse },
      { label: 'Stok Display', path: '/stok/display', icon: Store },
      { label: 'Kedaluwarsa', path: '/stok/kedaluwarsa', icon: CalendarClock },
    ],
  },
  { label: 'Stok Opname', path: '/stock-opname', icon: ClipboardCheck, adminOnly: true },
  { label: 'Riwayat Aktivitas', path: '/riwayat', icon: History },
]

export default function Sidebar({ isOpen = false, onClose }) {
  const navigate = useNavigate()
  const location = useLocation()
  const user = getStoredUser()
  const canAccessAdmin = isAdminOrAbove(user?.role)

  const visibleMenuItems = menuItems
    .filter((item) => !item.adminOnly || canAccessAdmin)
    .map((item) => {
      if (!item.children) return item
      const visibleChildren = item.children.filter((sub) => !sub.adminOnly || canAccessAdmin)
      if (visibleChildren.length <= 1 && visibleChildren[0]?.path === item.path) {
        return { ...item, children: undefined }
      }
      return { ...item, children: visibleChildren }
    })

  const [manualMenus, setManualMenus] = useState({})

  function isSubmenuOpen(item) {
    const isRouteMatch =
      location.pathname === item.path ||
      location.pathname.startsWith(`${item.path}/`)
    const entry = manualMenus[item.path]
    if (!entry) return isRouteMatch
    return entry.path === location.pathname ? entry.open : isRouteMatch || entry.open
  }

  function toggleSubmenu(itemPath, nextOpen) {
    setManualMenus((prev) => ({
      ...prev,
      [itemPath]: { path: location.pathname, open: nextOpen },
    }))
  }

  const handleLogout = () => {
    clearAuthSession()
    navigate('/')
  }

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`
          fixed top-0 left-0 h-screen w-64 bg-[#C2B6FE] text-slate-800 flex flex-col z-50
          transition-transform duration-200 ease-in-out
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}
          lg:translate-x-0
        `}
      >
        <div className="px-6 py-5 border-b border-black/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={logoGKP}
              alt="Logo SIGKP"
              className="h-10 w-10 rounded-md object-cover"
            />
            <div>
              <h2 className="text-sm font-bold leading-tight text-slate-900">SIGKP</h2>
              <p className="text-xs text-slate-700">Inventaris Gudang</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-slate-700 hover:bg-black/10 hover:text-slate-900"
            aria-label="Tutup menu navigasi"
          >
            <X size={18} />
          </button>
        </div>

        <nav aria-label="Menu navigasi utama" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleMenuItems.map((item) => {
            if (!item.children) {
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-200 ${
                      isActive
                        ? 'bg-[#8A7CD9] text-white'
                        : 'text-slate-800 hover:bg-black/10'
                    }`
                  }
                >
                  <item.icon size={20} />
                  <span>{item.label}</span>
                </NavLink>
              )
            }

            const isChildActive = item.children.some(
              (sub) => location.pathname === sub.path
            )
            const isExactParent = !isChildActive && location.pathname === item.path
            const menuOpen = isSubmenuOpen(item)
            const submenuId = `submenu-${item.path.replace(/[^a-z0-9]/gi, '')}`

            return (
              <div key={item.path}>
                <div
                  className={`flex items-center rounded-lg transition-colors duration-200 ${
                    isExactParent
                      ? 'bg-[#8A7CD9] text-white'
                      : isChildActive
                        ? 'bg-black/10 text-slate-900 font-semibold'
                        : 'text-slate-800 hover:bg-black/10'
                  }`}
                >
                  <NavLink
                    to={item.path}
                    end
                    onClick={() => {
                      setManualMenus((prev) => ({
                        ...prev,
                        [item.path]: { path: item.path, open: true },
                      }))
                      onClose?.()
                    }}
                    className="flex-1 flex items-center gap-3 px-3 py-2.5 text-sm font-medium min-w-0"
                  >
                    <item.icon size={20} className="shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>

                  <button
                    type="button"
                    onClick={() => toggleSubmenu(item.path, !menuOpen)}
                    aria-expanded={menuOpen}
                    aria-controls={submenuId}
                    aria-label={
                      menuOpen
                        ? `Tutup submenu ${item.label}`
                        : `Buka submenu ${item.label}`
                    }
                    className={`mr-1.5 p-1.5 rounded-md transition-colors ${
                      isExactParent
                        ? 'text-white/90 hover:bg-white/20'
                        : 'text-slate-700 hover:bg-black/10'
                    }`}
                  >
                    <ChevronDown
                      size={16}
                      className={`transition-transform duration-200 ${
                        menuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>

                {menuOpen && (
                  <div
                    id={submenuId}
                    className="mt-1 ml-4 pl-3 border-l border-black/15 space-y-1"
                  >
                    {item.children.map((sub) => (
                      <NavLink
                        key={sub.path}
                        to={sub.path}
                        end={Boolean(sub.end)}
                        onClick={onClose}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors duration-200 ${
                            isActive
                              ? 'bg-[#8A7CD9] text-white shadow-sm'
                              : 'text-slate-800/90 hover:bg-black/10 hover:text-slate-900'
                          }`
                        }
                      >
                        <sub.icon size={16} className="shrink-0" />
                        <span className="truncate">{sub.label}</span>
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </nav>

        <div className="border-t border-black/10 px-4 py-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-white/40 flex items-center justify-center shrink-0">
              <User size={18} className="text-slate-800" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">
                {user?.nama || 'Admin'}
              </p>
              <p className="text-xs text-slate-700 truncate">
                {formatRoleLabel(user?.role)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-red-500/20 hover:text-red-900 transition-colors duration-200"
          >
            <LogOut size={18} />
            <span>Keluar</span>
          </button>
          <p className="mt-3 text-center text-[10px] leading-snug text-slate-800/75">
            &copy; 2026 Gudang Kosmetik Purwokerto.
            <span className="block">Seluruh hak cipta dilindungi.</span>
          </p>
        </div>
      </aside>
    </>
  )
}
