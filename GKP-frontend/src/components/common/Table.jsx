import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

const DEFAULT_PAGE_SIZE = 50

export default function Table({
  columns = [],
  data = [],
  rowClassName,
  onRowClick,
  pageSize = DEFAULT_PAGE_SIZE,
  paginate = true,
}) {
  const [pageState, setPageState] = useState({ dataRef: data, page: 1 })
  const currentPage = pageState.dataRef === data ? pageState.page : 1

  const aktifPaginasi = paginate && pageSize > 0 && data.length > pageSize
  const totalPages = aktifPaginasi ? Math.max(1, Math.ceil(data.length / pageSize)) : 1
  const safePage = Math.min(currentPage, totalPages)

  const visibleRows = aktifPaginasi
    ? data.slice((safePage - 1) * pageSize, safePage * pageSize)
    : data

  const startItem = data.length === 0 ? 0 : (safePage - 1) * pageSize + 1
  const endItem = Math.min(safePage * pageSize, data.length)

  function setPage(nextPage) {
    setPageState({ dataRef: data, page: nextPage })
  }

  return (
    <div className="w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="w-full overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap"
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200">
            {visibleRows.length > 0 ? (
              visibleRows.map((row, rowIndex) => (
                <tr
                  key={row.id ?? `${safePage}-${rowIndex}`}
                  onClick={() => onRowClick?.(row)}
                  className={`
                    hover:bg-slate-50 transition-colors
                    ${onRowClick ? 'cursor-pointer' : ''}
                    ${rowClassName ? rowClassName(row) : ''}
                  `}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className="px-4 py-3 text-slate-700 whitespace-nowrap"
                    >
                      {col.render ? col.render(row[col.key], row, rowIndex) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-slate-400"
                >
                  Tidak ada data.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {aktifPaginasi && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <span className="tabular-nums">
            Menampilkan {startItem.toLocaleString('id-ID')}–{endItem.toLocaleString('id-ID')} dari{' '}
            {data.length.toLocaleString('id-ID')} data
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage(Math.max(1, safePage - 1))}
              disabled={safePage <= 1}
              aria-label="Halaman sebelumnya"
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft size={14} />
              <span>Sebelumnya</span>
            </button>
            <span className="px-2 font-medium text-slate-700 tabular-nums">
              {safePage.toLocaleString('id-ID')} / {totalPages.toLocaleString('id-ID')}
            </span>
            <button
              type="button"
              onClick={() => setPage(Math.min(totalPages, safePage + 1))}
              disabled={safePage >= totalPages}
              aria-label="Halaman berikutnya"
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>Berikutnya</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
