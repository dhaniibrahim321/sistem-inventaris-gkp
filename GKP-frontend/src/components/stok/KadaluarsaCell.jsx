import { Badge } from '../common'
import { formatBulanTahun, sisaHari } from '../../utils/dateHelpers'
import { BATAS_KEDALUWARSA_HARI } from '../../utils/stokHelpers'

export function KadaluarsaCell({ tanggal, kloterNomor, punyaKloter }) {
  if (!tanggal) {
    if (punyaKloter) {
      return (
        <div>
          {kloterNomor && (
            <span className="inline-block mb-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#8A7CD9]/15 text-[#5B528D]">
              Kloter {kloterNomor}
            </span>
          )}
          <div>
            <span className="inline-block rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              ED belum diisi
            </span>
          </div>
        </div>
      )
    }
    return <span className="text-slate-300">-</span>
  }

  const sisa = sisaHari(tanggal)
  let warna = 'text-slate-700'
  let keterangan = null

  if (sisa !== null && sisa <= 0) {
    warna = 'text-rose-600 font-semibold'
    keterangan = 'Kedaluwarsa'
  } else if (sisa !== null && sisa <= BATAS_KEDALUWARSA_HARI) {
    warna = 'text-amber-700 font-medium'
    keterangan = `${sisa} hari lagi`
  } else if (sisa !== null) {
    keterangan = `${sisa} hari lagi`
  }

  return (
    <div>
      {kloterNomor && (
        <span className="inline-block mb-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#8A7CD9]/15 text-[#5B528D]">
          Kloter {kloterNomor}
        </span>
      )}
      <p className={warna}>{formatBulanTahun(tanggal)}</p>
      {keterangan && <p className="text-[11px] text-slate-400">{keterangan}</p>}
    </div>
  )
}

export function KadaluarsaKloterCell({
  tanggal,
  batasMendesak = BATAS_KEDALUWARSA_HARI,
}) {
  if (!tanggal) {
    return <Badge variant="warning">ED belum diisi</Badge>
  }

  const sisa = sisaHari(tanggal)

  if (sisa !== null && sisa <= 0) {
    return (
      <div>
        <p className="font-semibold text-rose-600">{formatBulanTahun(tanggal)}</p>
        <div className="mt-1 flex items-center gap-1.5">
          <Badge variant="danger">Expired</Badge>
          <span className="text-[11px] text-rose-600">
            {sisa === 0 ? 'Hari ini' : `Lewat ${Math.abs(sisa)} hari`}
          </span>
        </div>
      </div>
    )
  }

  if (sisa !== null && sisa <= batasMendesak) {
    return (
      <div>
        <p className="font-medium text-amber-700">{formatBulanTahun(tanggal)}</p>
        <div className="mt-1">
          <Badge variant="warning">{sisa} hari lagi</Badge>
        </div>
      </div>
    )
  }

  return (
    <div>
      <p className="text-slate-700">{formatBulanTahun(tanggal)}</p>
      {sisa !== null && (
        <p className="text-[11px] text-slate-400">{sisa} hari lagi</p>
      )}
    </div>
  )
}
