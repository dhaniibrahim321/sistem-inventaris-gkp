import { Search, X } from 'lucide-react'
import { Card } from '../common'
import {
  PRESET_KEDALUWARSA,
  STATUS_STOK_FILTER_OPTIONS,
  STOK_MODES,
} from './stokViewUtils'

function getStatusPillClass(id, active) {
  if (active) {
    if (id === 'Habis') return 'border-rose-600 bg-rose-600 text-white'
    if (id === 'Menipis') return 'border-amber-500 bg-amber-500 text-white'
    if (id === 'Tersedia') return 'border-emerald-600 bg-emerald-600 text-white'
    return 'border-[#5B528D] bg-[#5B528D] text-white'
  }
  return 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:border-slate-300'
}

function getPresetPillClass(id, active, count) {
  if (active) {
    if (id === 'expired') return 'border-rose-600 bg-rose-600 text-white'
    if (id === 'kosong') return 'border-amber-600 bg-amber-600 text-white'
    return 'border-[#5B528D] bg-[#5B528D] text-white'
  }
  if (id === 'expired' && count > 0) {
    return 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100'
  }
  if (id === 'kosong' && count > 0) {
    return 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100'
  }
  return 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:border-slate-300'
}

export default function StokFilters({
  mode,
  search,
  onSearchChange,
  brandFilter = '',
  onBrandFilterChange,
  varianFilter = '',
  onVarianFilterChange,
  bulanKedaluwarsa,
  onBulanChange,
  statusFilter,
  onStatusFilterChange,
  statusCounts = {},
  batasLokasi,
  presetEd,
  onPresetEdChange,
  presetCounts = {},
}) {
  return (
    <section aria-label="Pencarian dan filter stok">
      <Card>
        <div className="space-y-3">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <label htmlFor="cari-stok" className="sr-only">
                Cari SKU, nama barang, varian, atau brand
              </label>
              <input
                id="cari-stok"
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Cari SKU, nama barang, varian, atau brand..."
                className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#8A7CD9] focus:border-[#8A7CD9]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {onBrandFilterChange && (
              <div className="relative w-full md:w-44">
                <label htmlFor="filter-brand-stok" className="sr-only">
                  Filter brand
                </label>
                <input
                  id="filter-brand-stok"
                  type="text"
                  value={brandFilter}
                  onChange={(e) => onBrandFilterChange(e.target.value)}
                  placeholder="Filter brand..."
                  className="w-full pl-3 pr-8 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#8A7CD9] focus:border-[#8A7CD9]"
                />
                {brandFilter && (
                  <button
                    type="button"
                    onClick={() => onBrandFilterChange('')}
                    aria-label="Hapus filter brand"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )}

            {onVarianFilterChange && (
              <div className="relative w-full md:w-44">
                <label htmlFor="filter-varian-stok" className="sr-only">
                  Filter varian
                </label>
                <input
                  id="filter-varian-stok"
                  type="text"
                  value={varianFilter}
                  onChange={(e) => onVarianFilterChange(e.target.value)}
                  placeholder="Filter varian..."
                  className="w-full pl-3 pr-8 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#8A7CD9] focus:border-[#8A7CD9]"
                />
                {varianFilter && (
                  <button
                    type="button"
                    onClick={() => onVarianFilterChange('')}
                    aria-label="Hapus filter varian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )}

            {mode === STOK_MODES.RINGKASAN && (
              <div className="flex items-center gap-2 shrink-0">
                <label
                  htmlFor="filter-exp-bulan"
                  className="text-xs font-semibold text-slate-600 whitespace-nowrap"
                >
                  Filter Kedaluwarsa (&le; Bulan):
                </label>
                <input
                  id="filter-exp-bulan"
                  type="number"
                  min="0"
                  max="120"
                  value={bulanKedaluwarsa}
                  onChange={(e) => onBulanChange(e.target.value)}
                  placeholder="Semua"
                  aria-label="Filter batas bulan kedaluwarsa"
                  className="w-24 px-3 py-2 rounded-lg border border-slate-300 text-sm text-center bg-white focus:outline-none focus:ring-2 focus:ring-[#8A7CD9] focus:border-[#8A7CD9]"
                />
                <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                  Bulan
                </span>
                {bulanKedaluwarsa !== '' && (
                  <button
                    type="button"
                    onClick={() => onBulanChange('')}
                    className="text-xs font-medium text-[#5B528D] hover:underline whitespace-nowrap"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
          </div>

          {(mode === STOK_MODES.GUDANG || mode === STOK_MODES.DISPLAY) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 mr-1">
                  {mode === STOK_MODES.GUDANG
                    ? 'Status Stok Gudang:'
                    : 'Status Stok Display:'}
                </span>
                {STATUS_STOK_FILTER_OPTIONS.map((opt) => {
                  const active = statusFilter === opt.id
                  const count = statusCounts[opt.id] ?? 0
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onStatusFilterChange(opt.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${getStatusPillClass(
                        opt.id,
                        active
                      )}`}
                    >
                      <span>{opt.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  )
                })}
              </div>

              <span className="text-[11px] text-slate-400">
                Batas menipis: &le; {batasLokasi} pcs
              </span>
            </div>
          )}

          {mode === STOK_MODES.KEDALUWARSA && (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
              <span className="text-xs font-semibold text-slate-600 mr-1">
                Filter Kedaluwarsa:
              </span>
              {PRESET_KEDALUWARSA.map((preset) => {
                const active = presetEd === preset.id
                const count = presetCounts[preset.id] ?? 0
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onPresetEdChange(preset.id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${getPresetPillClass(
                      preset.id,
                      active,
                      count
                    )}`}
                  >
                    <span>{preset.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-white/80 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </Card>
    </section>
  )
}
