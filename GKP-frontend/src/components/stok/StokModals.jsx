import { useState } from 'react'
import { AlertTriangle, Info, Pencil, Trash2, X } from 'lucide-react'
import { Button, Input, Modal, Textarea } from '../common'
import { formatTanggal, sisaHari, todayISOString } from '../../utils/dateHelpers'

const ALASAN_PENGURANGAN = [
  'Retur ke Supplier',
  'Kedaluwarsa / Expired',
  'Tester / Hadiah',
  'Rusak / Pecah',
  'Lainnya',
]

const NAMA_BULAN_ED = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

function tambahBulanISO(jumlahBulan) {
  const d = new Date()
  d.setMonth(d.getMonth() + jumlahBulan)
  return todayISOString(d)
}

function akhirBulanISO(tahun, bulan) {
  return todayISOString(new Date(tahun, bulan, 0))
}

export function BannerKloterFokus({ item, kloter, onEdit, onHapus, onTutup }) {
  const sisa = sisaHari(kloter.tanggalKadaluarsa)
  const sudahLewat = sisa !== null && sisa <= 0

  return (
    <section
      aria-label="Kloter yang perlu ditangani"
      className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 ${
        sudahLewat
          ? 'border-rose-200 bg-rose-50'
          : 'border-amber-200 bg-amber-50'
      }`}
    >
      <AlertTriangle
        size={18}
        className={sudahLewat ? 'text-rose-500' : 'text-amber-500'}
      />

      <p className="min-w-0 flex-1 text-sm text-slate-700">
        <strong>
          {item.nama} — Kloter {kloter.nomor}
        </strong>{' '}
        {sudahLewat
          ? 'sudah kedaluwarsa'
          : `akan kedaluwarsa ${sisa} hari lagi`}{' '}
        ({formatTanggal(kloter.tanggalKadaluarsa)}). Edit atau hapus kloter ini.
      </p>

      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={onEdit}>
          <Pencil size={14} className="mr-1.5" />
          Edit Kloter
        </Button>
        <Button size="sm" variant="danger" onClick={onHapus}>
          <Trash2 size={14} className="mr-1.5" />
          Hapus Kloter
        </Button>
        <button
          type="button"
          onClick={onTutup}
          aria-label="Tutup pemberitahuan"
          className="rounded-md p-1.5 text-slate-400 hover:bg-white/70 hover:text-slate-600"
        >
          <X size={16} />
        </button>
      </div>
    </section>
  )
}

function KloterSelect({ list, value, onChange }) {
  return (
    <div>
      <label
        htmlFor="modal-kloter"
        className="block text-sm font-medium text-slate-700 mb-1"
      >
        Kloter
      </label>
      <select
        id="modal-kloter"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#8A7CD9] focus:border-[#8A7CD9]"
      >
        {list.map((k) => (
          <option key={k.id} value={String(k.id)}>
            Kloter {k.nomor} — Exp. {formatTanggal(k.tanggalKadaluarsa)}
          </option>
        ))}
      </select>
    </div>
  )
}

export default function StokModals({
  modal,
  modalItem,
  modalKloter,
  modalKloterList,
  gantiKloterModal,
  tutupModal,
  stokGudang,
  setStokGudang,
  stokDisplay,
  setStokDisplay,
  tanggalKedaluwarsa,
  setTanggalKedaluwarsa,
  jumlahKurang,
  setJumlahKurang,
  alasanKurang,
  setAlasanKurang,
  catatan,
  setCatatan,
  error,
  submitting,
  simpanEdit,
  simpanKurangi,
  simpanHapus,
}) {
  const tahunSekarang = new Date().getFullYear()
  const [edBulan, setEdBulan] = useState('')
  const [edTahun, setEdTahun] = useState(String(tahunSekarang))

  const handlePilihBulanTahun = (bulanBaru, tahunBaru) => {
    setEdBulan(bulanBaru)
    setEdTahun(tahunBaru)
    if (bulanBaru && tahunBaru) {
      setTanggalKedaluwarsa(akhirBulanISO(Number(tahunBaru), Number(bulanBaru)))
    }
  }

  return (
    <>
      <Modal
        isOpen={modal?.type === 'edit' && !!modalItem}
        onClose={tutupModal}
        title="Edit Stok Kloter"
        size="sm"
      >
        {modalItem && modalKloter && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">{modalItem.nama}</p>

            <KloterSelect
              list={modalKloterList}
              value={String(modalKloter.id)}
              onChange={gantiKloterModal}
            />

            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 flex items-start gap-2">
              <Info size={14} className="mt-0.5 shrink-0" />
              <p>
                Total Kloter {modalKloter.nomor} tetap{' '}
                <strong>{modalKloter.jumlahAwal}</strong> (jumlah masuk awal).
                Gudang + display tidak boleh melebihi angka ini.
              </p>
            </div>

            <Input
              label="Stok Gudang"
              name="edit-stok-gudang"
              type="number"
              min="0"
              value={stokGudang}
              onChange={(e) => setStokGudang(e.target.value)}
            />

            <Input
              label="Stok Display"
              name="edit-stok-display"
              type="number"
              min="0"
              value={stokDisplay}
              onChange={(e) => setStokDisplay(e.target.value)}
            />

            <div className="space-y-2">
              <Input
                label="Tanggal Kedaluwarsa (Opsional)"
                name="edit-tanggal-kedaluwarsa"
                type="date"
                value={tanggalKedaluwarsa}
                onChange={(e) => setTanggalKedaluwarsa(e.target.value)}
              />

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: '+6 Bln', bulan: 6 },
                  { label: '+1 Thn', bulan: 12 },
                  { label: '+2 Thn', bulan: 24 },
                  { label: '+3 Thn', bulan: 36 },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setTanggalKedaluwarsa(tambahBulanISO(item.bulan))}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:border-[#8A7CD9] hover:bg-[#EDEAFF] hover:text-[#5B528D]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Pilih bulan kedaluwarsa"
                  value={edBulan}
                  onChange={(e) => handlePilihBulanTahun(e.target.value, edTahun)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]"
                >
                  <option value="">Bulan (akhir bln)...</option>
                  {NAMA_BULAN_ED.map((nama, idx) => (
                    <option key={nama} value={String(idx + 1)}>
                      {nama}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Pilih tahun kedaluwarsa"
                  value={edTahun}
                  onChange={(e) => handlePilihBulanTahun(edBulan, e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]"
                >
                  {Array.from({ length: 7 }, (_, i) => tahunSekarang + i).map((thn) => (
                    <option key={thn} value={String(thn)}>
                      {thn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={tutupModal} disabled={submitting}>
                Batal
              </Button>
              <Button onClick={simpanEdit} disabled={submitting}>
                {submitting ? 'Menyimpan...' : 'Simpan'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={modal?.type === 'kurangi' && !!modalItem}
        onClose={tutupModal}
        title="Kurangi Stok Display"
        size="sm"
      >
        {modalItem && modalKloter && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">{modalItem.nama}</p>

            <KloterSelect
              list={modalKloterList}
              value={String(modalKloter.id)}
              onChange={gantiKloterModal}
            />

            <div className="rounded-lg bg-slate-50 p-3 text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Stok display kloter ini</span>
                <strong className="text-slate-800">
                  {modalKloter.stokDisplay}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total kloter (tetap)</span>
                <strong className="text-slate-800">
                  {modalKloter.jumlahAwal}
                </strong>
              </div>
            </div>

            {modalKloter.stokDisplay === 0 ? (
              <p className="text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
                Stok display Kloter {modalKloter.nomor} kosong. Pindahkan dulu
                dari gudang lewat halaman Pergerakan Barang.
              </p>
            ) : (
              <>
                <Input
                  label="Jumlah yang Dikurangi"
                  name="jumlah-kurang"
                  type="number"
                  min="1"
                  value={jumlahKurang}
                  onChange={(e) => setJumlahKurang(e.target.value)}
                  placeholder={`Maksimal ${modalKloter.stokDisplay}`}
                />

                <div>
                  <label
                    htmlFor="alasan-pengurangan"
                    className="block text-sm font-medium text-slate-700 mb-1"
                  >
                    Alasan Pengurangan
                  </label>
                  <select
                    id="alasan-pengurangan"
                    value={alasanKurang}
                    onChange={(e) => setAlasanKurang(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#8A7CD9] focus:border-[#8A7CD9]"
                  >
                    <option value="">-- Pilih Alasan --</option>
                    {ALASAN_PENGURANGAN.map((opsi) => (
                      <option key={opsi} value={opsi}>
                        {opsi}
                      </option>
                    ))}
                  </select>
                </div>

                <Textarea
                  label="Catatan Tambahan (Opsional)"
                  name="catatan-kurang"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Nomor nota retur atau keterangan tambahan."
                />
              </>
            )}

            {error && <p className="text-sm text-red-600">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={tutupModal} disabled={submitting}>
                Batal
              </Button>
              <Button
                variant="danger"
                onClick={simpanKurangi}
                disabled={submitting || modalKloter.stokDisplay === 0}
              >
                {submitting ? 'Memproses...' : 'Kurangi Stok'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={modal?.type === 'hapus' && !!modalItem}
        onClose={tutupModal}
        title="Hapus Kloter"
        size="sm"
      >
        {modalItem && modalKloter && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">{modalItem.nama}</p>

            <KloterSelect
              list={modalKloterList}
              value={String(modalKloter.id)}
              onChange={gantiKloterModal}
            />

            <div className="flex items-start gap-3">
              <div className="shrink-0 w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                <AlertTriangle size={20} />
              </div>
              <p className="text-sm font-medium text-slate-800">
                Apakah benar akan menghapus Kloter {modalKloter.nomor}? Stok
                kloter ini akan ikut terhapus dari sistem.
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 p-3 text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Tanggal kedaluwarsa</span>
                <strong className="text-slate-800">
                  {formatTanggal(modalKloter.tanggalKadaluarsa)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Stok gudang</span>
                <strong className="text-slate-800">
                  {modalKloter.stokGudang}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Stok display</span>
                <strong className="text-slate-800">
                  {modalKloter.stokDisplay}
                </strong>
              </div>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={tutupModal} disabled={submitting}>
                Batal
              </Button>
              <Button variant="danger" onClick={simpanHapus} disabled={submitting}>
                {submitting ? 'Menghapus...' : 'Hapus Kloter'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
