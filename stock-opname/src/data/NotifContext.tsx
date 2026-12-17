import * as SecureStore from "expo-secure-store";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Platform } from "react-native";
import { formatTanggal } from "./barang";
import { useBarang } from "./BarangContext";
import { formatWaktu, ringkasTransaksi } from "./transaksi";
import { useUser } from "./UserContext";

export type VarianNotif = "success" | "warning" | "danger" | "info";
export type KategoriNotif = "kritis" | "operasional";

export type ToastPesan = {
  id: string;
  judul: string;
  pesan?: string;
  varian: VarianNotif;
  aksiLabel?: string;
  onAksi?: () => void;
};

export type ItemNotif = {
  id: string;
  kategori: KategoriNotif;
  varian: VarianNotif;
  tag: string;
  judul: string;
  detail: string;
  meta: string;
  aksiLabel: string;
  rute: string;
  params?: Record<string, string>;
  dibaca: boolean;
};

type OpsiToast = {
  judul: string;
  pesan?: string;
  varian?: VarianNotif;
  aksiLabel?: string;
  onAksi?: () => void;
  durasiMs?: number;
};

type Ctx = {
  toast: ToastPesan | null;
  tampilNotif: (opsi: OpsiToast) => void;
  tutupToast: () => void;
  daftarNotif: ItemNotif[];
  jumlahBelumDibaca: number;
  tandaiDibaca: (id: string) => void;
  tandaiSemuaDibaca: () => void;
};

const NotifContext = createContext<Ctx | null>(null);

async function bacaMapDibaca(kunci: string): Promise<Record<string, boolean>> {
  try {
    const raw =
      Platform.OS === "web"
        ? typeof window !== "undefined"
          ? window.localStorage.getItem(kunci)
          : null
        : await SecureStore.getItemAsync(kunci);
    if (!raw) return {};
    const obj = JSON.parse(raw);
    return obj && typeof obj === "object" ? obj : {};
  } catch {
    return {};
  }
}

async function simpanMapDibaca(kunci: string, nilai: Record<string, boolean>) {
  try {
    const json = JSON.stringify(nilai);
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") window.localStorage.setItem(kunci, json);
    } else {
      await SecureStore.setItemAsync(kunci, json);
    }
  } catch {
    // abaikan bila penyimpanan lokal tidak tersedia
  }
}

function selisihHari(iso: string, refIso?: string): number | null {
  const m1 = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m1) return null;
  const target = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  let refMs: number;
  const m2 = refIso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m2) {
    refMs = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  } else {
    const now = new Date();
    refMs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  }
  return Math.round((target - refMs) / 86400000);
}

export function NotifProvider({ children }: { children: ReactNode }) {
  const { user, masuk } = useUser();
  const { items, draft, toko, transaksi } = useBarang();
  const [toast, setToast] = useState<ToastPesan | null>(null);
  const [dibacaIds, setDibacaIds] = useState<Record<string, boolean>>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const kunciStorage = `vent_notif_dibaca_${user.id || "tamu"}`;

  useEffect(() => {
    if (!masuk) {
      setDibacaIds({});
      setToast(null);
      return;
    }
    let batal = false;
    bacaMapDibaca(kunciStorage).then((m) => {
      if (!batal) setDibacaIds(m);
    });
    return () => {
      batal = true;
    };
  }, [masuk, kunciStorage]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const tutupToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const tampilNotif = useCallback(
    (opsi: OpsiToast) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      const id = String(Date.now());
      setToast({
        id,
        judul: opsi.judul,
        pesan: opsi.pesan,
        varian: opsi.varian ?? "info",
        aksiLabel: opsi.aksiLabel,
        onAksi: opsi.onAksi,
      });
      const durasi = opsi.durasiMs ?? 4200;
      if (durasi > 0) {
        timerRef.current = setTimeout(() => {
          setToast(null);
          timerRef.current = null;
        }, durasi);
      }
    },
    []
  );

  const daftarNotif = useMemo<ItemNotif[]>(() => {
    if (!masuk) return [];
    const list: Omit<ItemNotif, "dibaca">[] = [];

    for (const b of items) {
      if (b.stok < b.stokMin) {
        list.push({
          id: `min_${b.id}_${b.stok}`,
          kategori: "kritis",
          varian: "danger",
          tag: "Kritis",
          judul: `Di bawah stok minimum: ${b.nama}`,
          detail: `Sisa stok saat ini berada di bawah batas aman (${b.stokMin} ${b.satuan}).`,
          meta: `${b.lokasi ? `${b.lokasi} · ` : ""}Sisa ${b.stok} ${b.satuan} dari min ${b.stokMin}`,
          aksiLabel: "Cek Tren",
          rute: "/tren-detail",
          params: { id: b.id },
        });
      } else if (b.stokMin > 0 && b.stok <= Math.ceil(b.stokMin * 1.25)) {
        list.push({
          id: `tipis_${b.id}_${b.stok}`,
          kategori: "kritis",
          varian: "warning",
          tag: "Menipis",
          judul: `Stok mulai menipis: ${b.nama}`,
          detail: `Mendekati batas minimum (${b.stokMin} ${b.satuan}). Siapkan rencana restock.`,
          meta: `${b.lokasi ? `${b.lokasi} · ` : ""}Sisa ${b.stok} ${b.satuan} · Min ${b.stokMin}`,
          aksiLabel: "Cek Tren",
          rute: "/tren-detail",
          params: { id: b.id },
        });
      }

      if (b.kedaluwarsa) {
        const sisaHari = selisihHari(b.kedaluwarsa, toko?.tanggalHariIni);
        if (sisaHari !== null && sisaHari <= 30) {
          const lewat = sisaHari <= 0;
          list.push({
            id: `exp_${b.id}_${b.kedaluwarsa}`,
            kategori: sisaHari <= 7 ? "kritis" : "operasional",
            varian: lewat ? "danger" : "warning",
            tag: "Kedaluwarsa",
            judul: `${lewat ? "Sudah kedaluwarsa" : "Mendekati kedaluwarsa"}: ${b.nama}`,
            detail: lewat
              ? `Tanggal kedaluwarsa telah lewat sejak ${formatTanggal(b.kedaluwarsa)}.`
              : `Berakhir dalam ${sisaHari} hari pada ${formatTanggal(b.kedaluwarsa)}.`,
            meta: `${b.lokasi ? `${b.lokasi} · ` : ""}Exp ${formatTanggal(b.kedaluwarsa)}`,
            aksiLabel: "Lihat Detail",
            rute: "/barang-detail",
            params: { id: b.id },
          });
        }
      }
    }

    const terisiDraft = Object.values(draft).filter((v) => v.trim() !== "").length;
    if (terisiDraft > 0) {
      list.push({
        id: `opname_draft_${terisiDraft}_${items.length}`,
        kategori: "operasional",
        varian: "info",
        tag: "Opname",
        judul: "Sesi Stock Opname belum diterapkan",
        detail: "Lanjutkan penghitungan fisik dan terapkan selisih agar stok sistem sinkron.",
        meta: `${terisiDraft} dari ${items.length} barang sudah dihitung fisiknya`,
        aksiLabel: "Lanjutkan",
        rute: "/opname-hitung",
      });
    }

    if (toko && !toko.bukaHariIni) {
      list.push({
        id: `toko_tutup_${toko.tanggalHariIni}`,
        kategori: "operasional",
        varian: "danger",
        tag: "Toko Tutup",
        judul: "Toko berstatus Tutup hari ini",
        detail: "Pencatatan Barang Keluar dikunci sementara; Barang Masuk & Opname tetap aktif.",
        meta: `${toko.tanggalHariIni} · ${toko.alasanHariIni}`,
        aksiLabel: "Atur Jadwal",
        rute: "/operasional-toko",
      });
    } else if (toko?.jadwalKhusus?.length) {
      const j = toko.jadwalKhusus[0];
      list.push({
        id: `jadwal_${j.mulai}_${j.selesai}_${j.buka}`,
        kategori: "operasional",
        varian: "info",
        tag: "Jadwal",
        judul: j.buka ? "Jadwal buka khusus tercatat" : "Jadwal libur toko terdekat",
        detail: j.catatan || "Penjadwalan operasional toko memengaruhi prediksi harian.",
        meta: j.mulai === j.selesai ? j.mulai : `${j.mulai} s/d ${j.selesai} (${j.jumlahHari} hari)`,
        aksiLabel: "Atur",
        rute: "/operasional-toko",
      });
    }

    if (transaksi.length > 0) {
      const t = transaksi[0];
      list.push({
        id: `trx_${t.id}`,
        kategori: "operasional",
        varian: "success",
        tag: "Aktivitas",
        judul: ringkasTransaksi(t),
        detail: t.catatan ? `Catatan: ${t.catatan}` : "Pencatatan stok terbaru di buku riwayat.",
        meta: `${formatWaktu(t.waktu)}${t.oleh ? ` · ${t.oleh}` : ""}`,
        aksiLabel: "Riwayat",
        rute: "/riwayat",
      });
    }

    return list.map((item) => ({ ...item, dibaca: Boolean(dibacaIds[item.id]) }));
  }, [masuk, items, draft, toko, transaksi, dibacaIds]);

  const jumlahBelumDibaca = useMemo(
    () => daftarNotif.filter((n) => !n.dibaca).length,
    [daftarNotif]
  );

  const tandaiDibaca = useCallback(
    (id: string) => {
      setDibacaIds((prev) => {
        if (prev[id]) return prev;
        const next = { ...prev, [id]: true };
        simpanMapDibaca(kunciStorage, next);
        return next;
      });
    },
    [kunciStorage]
  );

  const tandaiSemuaDibaca = useCallback(() => {
    setDibacaIds((prev) => {
      const next = { ...prev };
      for (const n of daftarNotif) next[n.id] = true;
      simpanMapDibaca(kunciStorage, next);
      return next;
    });
  }, [daftarNotif, kunciStorage]);

  const value: Ctx = {
    toast,
    tampilNotif,
    tutupToast,
    daftarNotif,
    jumlahBelumDibaca,
    tandaiDibaca,
    tandaiSemuaDibaca,
  };

  return <NotifContext.Provider value={value}>{children}</NotifContext.Provider>;
}

export function useNotif() {
  const ctx = useContext(NotifContext);
  if (!ctx) throw new Error("useNotif harus dipakai di dalam NotifProvider");
  return ctx;
}
