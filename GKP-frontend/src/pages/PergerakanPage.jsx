import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Search,
  Package,
  Warehouse,
  Store,
  ArrowRight,
  CalendarDays,
  MapPin,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import {
  buatEntriRiwayat,
  tambahRiwayat,
} from "../services/riwayatService";
import { transferKloterGudangKeDisplay } from "../services/barangService";
import {
  getKloterList,
  getStokView,
  kloterDefault,
} from "../utils/kloterHelpers";
import {
  formatTanggal,
  geserHariISO,
  todayISOString,
} from "../utils/dateHelpers";
import { getDaftarStok } from "../services/stokService";
import { simpanPergerakan } from "../services/pergerakanService";
import { cocokPencarian } from "../utils/brandHelpers";

const LIST_PAGE_SIZE = 30;

function getKloterGudangTersedia(item) {
  return getKloterList(item).filter((k) => Number(k.stokGudang || 0) > 0);
}

function hitungStokGudangItem(item) {
  const kloter = getKloterList(item);
  if (kloter.length > 0) {
    return kloter.reduce((sum, k) => sum + Number(k.stokGudang || 0), 0);
  }
  return Number(item?.stokGudang ?? item?.stok_gudang ?? 0);
}

export default function PergerakanPage({
  barang = [],
  setBarang,
  setRiwayat,
}) {
  const [dbBarang, setDbBarang] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function muatDataBarang() {
    setLoading(true);
    try {
      const res = await getDaftarStok({ limit: 30000 });
      if (res?.data && Array.isArray(res.data)) {
        const mapped = res.data.map((b) => ({
          id: b.id_barang,
          sku: b.sku,
          nama: b.nama_barang,
          varian: b.varian || "",
          brand: b.brand || "",
          satuan: b.satuan || "pcs",
          gambar: b.foto_url || null,
          stokGudang: Number(b.stok_gudang || 0),
          stokDisplay: Number(b.stok_display || 0),
          totalStok: Number(b.total || b.total_stok || 0),
          kloter: (b.kloter || []).map((k) => ({
            id: k.id_kloter,
            nomor: String(k.nama_kloter || "").replace(/[^0-9]/g, "") || k.nama_kloter || 1,
            namaKloter: k.nama_kloter,
            tanggalKadaluarsa: k.tanggal_kedaluwarsa,
            stokGudang: Number(k.stok_gudang || 0),
            stokDisplay: Number(k.stok_display || 0),
            jumlahAwal: Number(k.jumlah_awal || (k.stok_gudang + k.stok_display) || 0),
            sisaHari: k.sisa_hari,
          })),
        }));
        setDbBarang(mapped);
      }
    } catch (err) {
      console.warn("Gagal memuat barang dari backend:", err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    muatDataBarang();
  }, []);

  const barangAktif = dbBarang ?? barang;

  const location = useLocation();
  const barangIdAwal = location.state?.barangId ?? null;
  const barangAwal =
    barangAktif.find((item) => item.id === barangIdAwal) || null;

  const [search, setSearch] = useState("");
  const [listPage, setListPage] = useState(1);
  const [selectedId, setSelectedId] = useState(
    barangAwal ? barangAwal.id : null
  );
  const [kloterId, setKloterId] = useState(() => {
    const awal = barangAwal
      ? kloterDefault(getKloterGudangTersedia(barangAwal))
      : null;
    return awal ? String(awal.id) : "";
  });

  useEffect(() => {
    if (barangIdAwal && !selectedId && barangAktif.length > 0) {
      const match = barangAktif.find((item) => item.id === barangIdAwal);
      if (match) {
        setSelectedId(match.id);
        const awal = kloterDefault(getKloterGudangTersedia(match));
        setKloterId(awal ? String(awal.id) : "");
      }
    }
  }, [barangIdAwal, barangAktif, selectedId]);

  const selectedBarang =
    barangAktif.find((item) => item.id === selectedId) || null;

  const [tanggal, setTanggal] = useState(todayISOString());
  const [jumlah, setJumlah] = useState("");
  const [rakDisplay, setRakDisplay] = useState("");
  const [catatan, setCatatan] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const barangTersediaGudang = useMemo(() => {
    return barangAktif.filter((item) => hitungStokGudangItem(item) > 0);
  }, [barangAktif]);

  const filteredBarang = useMemo(() => {
    return barangTersediaGudang.filter((item) => cocokPencarian(item, search));
  }, [barangTersediaGudang, search]);

  const totalListPages = Math.max(1, Math.ceil(filteredBarang.length / LIST_PAGE_SIZE));
  const safeListPage = Math.min(listPage, totalListPages);
  const paginatedBarang = useMemo(() => {
    const start = (safeListPage - 1) * LIST_PAGE_SIZE;
    return filteredBarang.slice(start, start + LIST_PAGE_SIZE);
  }, [filteredBarang, safeListPage]);

  const todayIso = todayISOString();
  const yesterdayIso = geserHariISO(todayIso, -1);

  const kloterList = getKloterGudangTersedia(selectedBarang);
  const activeKloterId = kloterList.some((k) => String(k.id) === String(kloterId))
    ? kloterId
    : kloterList[0]
      ? String(kloterDefault(kloterList)?.id ?? kloterList[0].id)
      : "";

  const stokView = selectedBarang
    ? getStokView(selectedBarang, activeKloterId || "all")
    : { gudang: 0, display: 0, total: 0, kloter: null };

  const stokGudang = stokView.gudang;
  const stokDisplay = stokView.display;
  const stokTotal = stokView.total;

  useEffect(() => {
    if (selectedId === null) return;
    document
      .getElementById(`pilih-barang-${selectedId}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  const handlePilihBarang = (item) => {
    setSelectedId(item.id);
    const awal = kloterDefault(getKloterGudangTersedia(item));
    setKloterId(awal ? String(awal.id) : "");
    setError("");
    setSuccess("");
    setJumlah("");
    setRakDisplay("");
    setCatatan("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedBarang) {
      setError("Silakan pilih barang terlebih dahulu.");
      return;
    }

    if (kloterList.length === 0) {
      setError(
        "Stok gudang barang ini kosong. Catat barang masuk terlebih dahulu."
      );
      return;
    }

    if (!stokView.kloter) {
      setError("Pilih kloter yang akan dipindahkan.");
      return;
    }

    const jumlahTransfer = Number(jumlah);

    if (!jumlah || jumlahTransfer <= 0) {
      setError("Jumlah barang yang dipindahkan harus lebih dari 0.");
      return;
    }

    if (jumlahTransfer > stokGudang) {
      setError(
        `Stok gudang Kloter ${stokView.kloter.nomor} tidak mencukupi. Stok gudang kloter ini ${stokGudang} barang.`
      );
      return;
    }

    if (!tanggal) {
      setError("Tanggal pengisian wajib diisi.");
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        id_kloter: Number(stokView.kloter.id),
        jumlah_pindah: jumlahTransfer,
        tanggal_pindah: tanggal,
        letak_rak: rakDisplay ? rakDisplay.trim() : '',
        catatan: catatan.trim() || undefined,
      };
      await simpanPergerakan(payload);

      if (setBarang) {
        setBarang((prev) =>
          transferKloterGudangKeDisplay(
            prev,
            selectedBarang.id,
            stokView.kloter.id,
            jumlahTransfer
          )
        );
      }

      if (setRiwayat) {
        const namaDasar =
          selectedBarang.nama ||
          selectedBarang.namaBarang ||
          selectedBarang.name ||
          "-";
        const namaBarang = selectedBarang.varian
          ? `${namaDasar} (${selectedBarang.varian})`
          : namaDasar;

        const sku = selectedBarang.sku || "-";
        const satuan = selectedBarang.satuan || "pcs";
        const catatanTrim = catatan.trim();
        const rakTrim = rakDisplay.trim();

        setRiwayat((prev) =>
          tambahRiwayat(
            prev,
            buatEntriRiwayat({
              jenis: "pergerakan",
              sku,
              nama: namaBarang,
              tanggalTransaksi: tanggal,
              jumlah: jumlahTransfer,
              kloter: stokView.kloter.nomor,
              keterangan:
                `Dipindahkan +${jumlahTransfer} ${satuan} dari Gudang ke Display (Kloter ${stokView.kloter.nomor}). ` +
                (rakTrim ? `Rak display: ${rakTrim}. ` : "") +
                `Tanggal pengisian: ${tanggal}. ` +
                `Stok gudang ${stokGudang} → ${stokGudang - jumlahTransfer}, ` +
                `display ${stokDisplay} → ${stokDisplay + jumlahTransfer}.` +
                (catatanTrim ? ` Catatan: ${catatanTrim}` : ""),
            })
          )
        );
      }

      setSuccess(
        `${jumlahTransfer} barang (Kloter ${stokView.kloter.nomor}) berhasil dipindahkan dari Gudang ke Display.`
      );

      setJumlah("");
      setRakDisplay("");
      setCatatan("");
      await muatDataBarang();
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        "Gagal memproses pergerakan barang.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">
          Pergerakan Barang
        </h1>

        <p className="mt-1 text-sm text-gray-500">
          Memindahkan stok barang dari gudang ke display.
        </p>
      </div>

      {!selectedBarang && error && (
        <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle size={20} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 px-5 py-4">
            <h2 className="text-lg font-semibold text-gray-800">
              Pilih Barang
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Menampilkan {barangTersediaGudang.length.toLocaleString("id-ID")} barang yang memiliki stok di gudang.
            </p>
          </div>

          <div className="p-5">
            <div className="relative">
              <Search
                size={19}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setListPage(1);
                }}
                placeholder="Cari nama barang atau SKU..."
                className="w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20"
              />
            </div>

            <div className="mt-4 max-h-[500px] space-y-3 overflow-y-auto">
              {loading ? (
                <div className="flex flex-col items-center justify-center p-8 text-center text-gray-500">
                  <Loader2 size={32} className="animate-spin text-[#8A7CD9]" />
                  <p className="mt-3 text-sm">Memuat data barang...</p>
                </div>
              ) : filteredBarang.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center">
                  <Package
                    size={40}
                    className="mx-auto text-gray-300"
                  />

                  <p className="mt-3 text-sm text-gray-500">
                    {search.trim()
                      ? "Barang tidak ditemukan."
                      : "Belum ada barang dengan stok gudang tersedia."}
                  </p>
                </div>
              ) : (
                paginatedBarang.map((item) => {
                  const nama =
                    item.nama ||
                    item.namaBarang ||
                    item.name ||
                    "Tanpa nama";

                  const sku = item.sku || "-";

                  const isSelected =
                    selectedId === item.id;

                  return (
                    <button
                      key={item.id}
                      id={`pilih-barang-${item.id}`}
                      type="button"
                      onClick={() => handlePilihBarang(item)}
                      className={`w-full rounded-lg border p-4 text-left transition ${
                        isSelected
                          ? "border-[#8A7CD9] bg-[#EDEAFF]"
                          : "border-gray-200 bg-white hover:border-[#C2B6FE] hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100">
                          {item.gambar ? (
                            <img
                              src={item.gambar}
                              alt={nama}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Package
                              size={25}
                              className="text-gray-400"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-semibold text-gray-800">
                              {nama}
                            </p>
                            {item.varian && (
                              <span className="rounded bg-[#8A7CD9]/15 px-1.5 py-0.5 text-[11px] font-medium text-[#5B528D]">
                                {item.varian}
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-xs text-gray-500 tabular-nums">
                            SKU: {sku} • Brand: {item.brand || "-"} • Gudang: {hitungStokGudangItem(item).toLocaleString("id-ID")}
                          </p>
                        </div>

                        {isSelected && (
                          <CheckCircle2
                            size={22}
                            className="shrink-0 text-[#5B528D]"
                          />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {filteredBarang.length > LIST_PAGE_SIZE && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-slate-600">
                <span className="tabular-nums">
                  {((safeListPage - 1) * LIST_PAGE_SIZE + 1).toLocaleString("id-ID")}–
                  {Math.min(safeListPage * LIST_PAGE_SIZE, filteredBarang.length).toLocaleString("id-ID")} dari{" "}
                  {filteredBarang.length.toLocaleString("id-ID")} barang
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setListPage((p) => Math.max(1, p - 1))}
                    disabled={safeListPage <= 1}
                    aria-label="Halaman barang sebelumnya"
                    className="rounded-md border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span className="px-1 font-medium tabular-nums">
                    {safeListPage} / {totalListPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setListPage((p) => Math.min(totalListPages, p + 1))}
                    disabled={safeListPage >= totalListPages}
                    aria-label="Halaman barang berikutnya"
                    className="rounded-md border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-200 px-5 py-4">
              <h2 className="text-lg font-semibold text-gray-800">
                Transfer Stok
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Informasi stok barang yang dipilih.
              </p>
            </div>

            <div className="p-5">
              {!selectedBarang ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center">
                  <Package
                    size={45}
                    className="mx-auto text-gray-300"
                  />

                  <p className="mt-3 font-medium text-gray-600">
                    Belum ada barang yang dipilih
                  </p>

                  <p className="mt-1 text-sm text-gray-400">
                    Pilih barang dari daftar di sebelah kiri.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-4 rounded-lg bg-gray-50 p-4">
                    <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-lg bg-white">
                      {selectedBarang.gambar ? (
                        <img
                          src={selectedBarang.gambar}
                          alt="Barang"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Package
                          size={28}
                          className="text-gray-400"
                        />
                      )}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-semibold text-gray-800">
                          {selectedBarang.nama ||
                            selectedBarang.namaBarang ||
                            selectedBarang.name ||
                            "-"}
                        </h3>
                        {selectedBarang.varian && (
                          <span className="rounded bg-[#8A7CD9]/15 px-2 py-0.5 text-[11px] font-medium text-[#5B528D]">
                            {selectedBarang.varian}
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-sm text-gray-500">
                        SKU: {selectedBarang.sku || "-"} • Brand:{" "}
                        {selectedBarang.brand || "-"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-3">
                    <div className="rounded-lg border border-gray-200 p-4">
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Warehouse size={17} />
                        Gudang
                      </div>

                      <p className="mt-2 text-2xl font-bold text-gray-800">
                        {stokGudang}
                      </p>

                      <p className="text-xs text-gray-400">
                        Stok tersedia
                      </p>
                    </div>

                    <div className="rounded-lg border border-gray-200 p-4">
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Store size={17} />
                        Display
                      </div>

                      <p className="mt-2 text-2xl font-bold text-gray-800">
                        {stokDisplay}
                      </p>

                      <p className="text-xs text-gray-400">
                        Stok tersedia
                      </p>
                    </div>

                    <div className="rounded-lg border border-gray-200 p-4">
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Package size={17} />
                        Total
                      </div>

                      <p className="mt-2 text-2xl font-bold text-gray-800">
                        {stokTotal}
                      </p>

                      <p className="text-xs text-gray-400">
                        Seluruh stok
                      </p>
                    </div>
                  </div>

                  <div className="my-5 flex items-center justify-center gap-3 text-sm font-medium text-gray-500">
                    <span className="rounded-lg bg-gray-100 px-4 py-2">
                      Gudang
                    </span>

                    <ArrowRight
                      size={22}
                      className="text-[#5B528D]"
                    />

                    <span className="rounded-lg bg-[#EDEAFF] px-4 py-2 text-[#5B528D]">
                      Display
                    </span>
                  </div>

                  <form
                    onSubmit={handleSubmit}
                    className="space-y-4"
                  >
                    <div>
                      <label
                        htmlFor="kloter-pergerakan"
                        className="mb-2 block text-sm font-medium text-gray-700"
                      >
                        Kloter
                      </label>

                      <select
                        id="kloter-pergerakan"
                        value={activeKloterId}
                        onChange={(e) => {
                          setKloterId(e.target.value);
                          setJumlah("");
                          setError("");
                        }}
                        disabled={kloterList.length === 0}
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20 disabled:bg-gray-50"
                      >
                        {kloterList.length === 0 && (
                          <option value="">
                            Stok gudang kosong
                          </option>
                        )}

                        {kloterList.map((k) => (
                          <option key={k.id} value={String(k.id)}>
                            Kloter {k.nomor} — Exp.{" "}
                            {k.tanggalKadaluarsa ? formatTanggal(k.tanggalKadaluarsa) : "Belum diisi"} — gudang {k.stokGudang}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="tanggal-pengisian-pergerakan"
                          className="block text-sm font-medium text-gray-700"
                        >
                          Tanggal Pengisian
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setTanggal(todayIso)}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                              tanggal === todayIso
                                ? "bg-[#5B528D] text-white"
                                : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-[#EDEAFF] hover:text-[#5B528D]"
                            }`}
                          >
                            Hari Ini
                          </button>
                          <button
                            type="button"
                            onClick={() => setTanggal(yesterdayIso)}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                              tanggal === yesterdayIso
                                ? "bg-[#5B528D] text-white"
                                : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-[#EDEAFF] hover:text-[#5B528D]"
                            }`}
                          >
                            Kemarin
                          </button>
                        </div>
                      </div>

                      <div className="relative">
                        <CalendarDays
                          size={18}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                        />

                        <input
                          id="tanggal-pengisian-pergerakan"
                          type="date"
                          max={todayIso}
                          value={tanggal}
                          onChange={(e) =>
                            setTanggal(e.target.value)
                          }
                          className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20"
                        />
                      </div>
                      {tanggal && (
                        <p className="mt-1 text-xs text-slate-500">
                          Terpilih: <strong className="text-slate-700">{formatTanggal(tanggal)}</strong>
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Jumlah ke Display
                      </label>

                      <input
                        type="number"
                        min="1"
                        max={stokGudang}
                        value={jumlah}
                        onChange={(e) =>
                          setJumlah(e.target.value)
                        }
                        placeholder="Masukkan jumlah barang"
                        className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20"
                      />

                      <p className="mt-1 text-xs text-gray-400">
                        Maksimal {stokGudang} barang dari kloter ini
                      </p>
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Catatan
                      </label>

                      <div className="relative">
                        <FileText
                          size={18}
                          className="absolute left-3 top-3 text-gray-400"
                        />

                        <textarea
                          rows="3"
                          value={catatan}
                          onChange={(e) =>
                            setCatatan(e.target.value)
                          }
                          placeholder="Tambahkan catatan jika diperlukan..."
                          className="w-full resize-none rounded-lg border border-gray-300 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#8A7CD9] focus:ring-2 focus:ring-[#8A7CD9]/20"
                        />
                      </div>
                    </div>

                    {error && (
                      <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        <AlertTriangle size={20} className="shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    {success && (
                      <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                        <CheckCircle2 size={20} className="shrink-0" />
                        <span>{success}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5B528D] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#4a4275] focus:outline-none focus:ring-2 focus:ring-[#C2B6FE] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={18} className="animate-spin" />
                          <span>Menyimpan...</span>
                        </>
                      ) : (
                        "Simpan Pergerakan Barang"
                      )}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
