import { AlertTriangle, Info, PackageMinus, Pencil, Trash2, X } from 'lucide-react'
import { Button, Input, Modal, Textarea } from '../common'
import { formatBulanTahun, sisaHari } from '../../utils/dateHelpers'

const ALASAN_PENGURANGAN = [
  'Retur ke Supplier',
  'Kedaluwarsa / Expired',
  'Tester / Hadiah',
  'Rusak / Pecah',
  'Lainnya',
]

const ALASAN_TARIK = [
  'Retur ke Supplier',
  'Pemusnahan / Kedaluwarsa',
  'Rusak / Pecah',
  'Lainnya',
]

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
        ({formatBulanTahun(kloter.tanggalKadaluarsa)}). Edit atau hapus kloter ini.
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
            Kloter {k.nomor} — Exp. {formatBulanTahun(k.tanggalKadaluarsa)}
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
  simpanKurangiGudang,
  simpanHapus,
  tarikModal,
  tutupTarikModal,
  alasanTarik,
  setAlasanTarik,
  alasanTarikPerItem = {},
  onChangeAlasanTarikItem,
  catatanTarik,
  setCatatanTarik,
  errorTarik,
  simpanTarik,
}) {
  const tarikRows = tarikModal?.rows || []
  const totalTarikGudang = tarikRows.reduce((sum, r) => sum + Number(r.stokGudang || 0), 0)
  const totalTarikDisplay = tarikRows.reduce((sum, r) => sum + Number(r.stokDisplay || 0), 0)
  const totalTarikPcs = totalTarikGudang + totalTarikDisplay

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

            <Input
              label="Bulan & Tahun Kedaluwarsa (Opsional)"
              name="edit-tanggal-kedaluwarsa"
              type="month"
              value={tanggalKedaluwarsa}
              onChange={(e) => setTanggalKedaluwarsa(e.target.value)}
            />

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
        isOpen={modal?.type === 'kurangi_gudang' && !!modalItem}
        onClose={tutupModal}
        title="Kurangi Stok Gudang"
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
                <span className="text-slate-500">Stok gudang kloter ini</span>
                <strong className="text-slate-800 tabular-nums">
                  {modalKloter.stokGudang}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total kloter (tetap)</span>
                <strong className="text-slate-800 tabular-nums">
                  {modalKloter.jumlahAwal}
                </strong>
              </div>
            </div>

            {modalKloter.stokGudang === 0 ? (
              <p className="text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
                Stok gudang Kloter {modalKloter.nomor} kosong. Pilih kloter lain
                yang masih memiliki stok gudang.
              </p>
            ) : (
              <>
                <Input
                  label="Jumlah yang Dikurangi"
                  name="jumlah-kurang-gudang"
                  type="number"
                  min="1"
                  max={modalKloter.stokGudang}
                  value={jumlahKurang}
                  onChange={(e) => setJumlahKurang(e.target.value)}
                  placeholder={`Maksimal ${modalKloter.stokGudang}`}
                />

                <div>
                  <label
                    htmlFor="alasan-pengurangan-gudang"
                    className="block text-sm font-medium text-slate-700 mb-1"
                  >
                    Alasan Pengurangan
                  </label>
                  <select
                    id="alasan-pengurangan-gudang"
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
                  name="catatan-kurang-gudang"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Nomor nota retur supplier atau keterangan barang rusak."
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
                onClick={simpanKurangiGudang}
                disabled={submitting || modalKloter.stokGudang === 0}
              >
                {submitting ? 'Memproses...' : 'Kurangi Stok Gudang'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={!!tarikModal && tarikRows.length > 0}
        onClose={tutupTarikModal}
        title={
          tarikRows.length > 1
            ? `Tarik ${tarikRows.length} Kloter Kedaluwarsa`
            : 'Tarik Barang Kedaluwarsa'
        }
        size="md"
      >
        {tarikRows.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg bg-amber-50 border border-amber-200 p-3">
              <div className="shrink-0 w-9 h-9 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
                <PackageMinus size={18} />
              </div>
              <p className="text-xs leading-relaxed text-amber-900">
                Stok <strong>Gudang</strong> dan <strong>Display</strong> pada{' '}
                <strong>{tarikRows.length} kloter</strong> terpilih akan dinolkan
                (0) dan dicatat otomatis ke Riwayat Perubahan Stok.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-center">
              <div>
                <p className="text-[11px] text-slate-500">Gudang</p>
                <p className="text-base font-bold text-slate-800 tabular-nums">
                  {totalTarikGudang} pcs
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Display</p>
                <p className="text-base font-bold text-slate-800 tabular-nums">
                  {totalTarikDisplay} pcs
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Total Ditarik</p>
                <p className="text-base font-bold text-rose-700 tabular-nums">
                  {totalTarikPcs} pcs
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="tujuan-penarikan"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                {tarikRows.length > 1
                  ? 'Tujuan Penarikan (Default Semua)'
                  : 'Tujuan Penarikan'}
              </label>
              <select
                id="tujuan-penarikan"
                value={alasanTarik}
                onChange={(e) => setAlasanTarik(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#8A7CD9] focus:border-[#8A7CD9]"
              >
                {ALASAN_TARIK.map((opsi) => (
                  <option key={opsi} value={opsi}>
                    {opsi}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
              {tarikRows.slice(0, 50).map((row) => {
                const keyId = String(row.kloterId)
                const tujuanItem = alasanTarikPerItem[keyId] ?? alasanTarik
                return (
                  <div
                    key={row.kloterId}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-800 truncate">
                        {row.nama}
                        {row.varian ? ` (${row.varian})` : ''}
                      </p>
                      <p className="text-slate-500">
                        {row.namaKloter} • Exp. {formatBulanTahun(row.tanggalKadaluarsa)} •{' '}
                        <span className="font-semibold text-slate-700 tabular-nums">
                          {row.stokGudang + row.stokDisplay} pcs
                        </span>{' '}
                        <span className="text-slate-400 tabular-nums">
                          (G:{row.stokGudang}/D:{row.stokDisplay})
                        </span>
                      </p>
                    </div>
                    {tarikRows.length > 1 && (
                      <select
                        aria-label={`Tujuan penarikan ${row.nama} ${row.namaKloter}`}
                        value={tujuanItem}
                        onChange={(e) => onChangeAlasanTarikItem?.(keyId, e.target.value)}
                        className="shrink-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#8A7CD9]"
                      >
                        {ALASAN_TARIK.map((opsi) => (
                          <option key={opsi} value={opsi}>
                            {opsi}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )
              })}
              {tarikRows.length > 50 && (
                <div className="px-3 py-2 text-center text-xs text-slate-500 bg-slate-50">
                  +{tarikRows.length - 50} kloter lainnya mengikuti tujuan default di atas
                </div>
              )}
            </div>

            <Textarea
              label="Catatan Tambahan (Opsional)"
              name="catatan-tarik"
              value={catatanTarik}
              onChange={(e) => setCatatanTarik(e.target.value)}
              placeholder="Contoh: Nota retur ke distributor atau berita acara penarikan bulan ini."
            />

            {errorTarik && <p className="text-sm text-red-600">{errorTarik}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={tutupTarikModal} disabled={submitting}>
                Batal
              </Button>
              <Button
                variant="danger"
                onClick={simpanTarik}
                disabled={submitting}
              >
                {submitting
                  ? 'Menarik...'
                  : `Tarik ${tarikRows.length} Kloter`}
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
                  {formatBulanTahun(modalKloter.tanggalKadaluarsa)}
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
