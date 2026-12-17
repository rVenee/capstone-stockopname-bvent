import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Card from "../../components/Card";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useNotif } from "../../data/NotifContext";
import { useUser } from "../../data/UserContext";
import { formatWaktu } from "../../data/transaksi";
import {
  batalkanPaket,
  daftarPaket,
  Jenis,
  PaketImpor,
  pilihBerkas,
  unduhDanBagikan,
} from "../../services/imporApi";

type Format = "csv" | "xlsx";

const labelPaket = { barang: "Impor barang", riwayat: "Impor riwayat", simulasi: "Riwayat simulasi" } as const;

function TombolAksi({
  ikon,
  label,
  onPress,
  sibuk,
  biru,
}: {
  ikon: any;
  label: string;
  onPress: () => void;
  sibuk?: boolean;
  biru?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.tombol,
        biru ? styles.tombolBiru : styles.tombolNetral,
        pressed && { opacity: 0.85 },
      ]}
      onPress={onPress}
      disabled={sibuk}
    >
      {sibuk ? (
        <ActivityIndicator color={biru ? colors.primaryText : colors.primary} />
      ) : (
        <Ionicons name={ikon} size={19} color={biru ? colors.primaryText : colors.primary} />
      )}
      <Text style={[styles.tombolText, biru && { color: colors.primaryText }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

export default function KelolaData() {
  const { izin } = useUser();
  const { segarkan } = useBarang();
  const { tampilNotif } = useNotif();
  const [format, setFormat] = useState<Format>("xlsx");
  const [paket, setPaket] = useState<PaketImpor[]>([]);
  const [sibuk, setSibuk] = useState<string | null>(null);

  const muatPaket = useCallback(() => {
    if (!izin.kelolaData) return;
    daftarPaket().then(setPaket).catch(() => {});
  }, [izin.kelolaData]);

  useFocusEffect(
    useCallback(() => {
      muatPaket();
    }, [muatPaket])
  );

  const mulaiImpor = async (jenis: Jenis) => {
    try {
      const f = await pilihBerkas();
      if (!f) return;
      router.push({ pathname: "/impor", params: { uri: f.uri, nama: f.nama, jenis } } as any);
    } catch (e: any) {
      Alert.alert("File tidak dapat dipakai", e?.message ?? "Terjadi kesalahan.");
    }
  };

  const unduh = async (kunci: string, path: string, nama: string) => {
    if (sibuk) return;
    setSibuk(kunci);
    try {
      await unduhDanBagikan(path, nama, format);
      tampilNotif({
        judul: "Berkas Siap Dibagikan",
        pesan: `${nama}.${format}`,
        varian: "success",
      });
    } catch (e: any) {
      Alert.alert("Gagal", e?.message ?? "Terjadi kesalahan.");
    } finally {
      setSibuk(null);
    }
  };

  const batalkan = (p: PaketImpor) =>
    Alert.alert(
      "Batalkan impor ini?",
      `${p.jumlahBaris} baris transaksi dari paket ini akan dihapus. Stok barang tidak berubah.`,
      [
        { text: "Tidak", style: "cancel" },
        {
          text: "Batalkan impor",
          style: "destructive",
          onPress: async () => {
            try {
              await batalkanPaket(p.id);
              await segarkan();
              muatPaket();
              tampilNotif({ judul: "Impor Dibatalkan", pesan: p.namaFile, varian: "info" });
            } catch (e: any) {
              Alert.alert("Gagal", e?.message ?? "Terjadi kesalahan.");
            }
          },
        },
      ]
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Impor & Ekspor Data" />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.formatRow}>
          <Text style={styles.formatLabel}>Format Berkas</Text>
          <View style={styles.chips}>
            {(["xlsx", "csv"] as Format[]).map((f) => {
              const on = f === format;
              return (
                <Pressable key={f} onPress={() => setFormat(f)} style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>
                    {f === "xlsx" ? "Excel (.xlsx)" : "CSV (.csv)"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {izin.kelolaData ? (
          <Card style={{ gap: 9 }}>
            <Text style={styles.sectionTitle}>Impor Data</Text>
            <Text style={styles.teks}>
              Pilih berkas CSV atau Excel dari HP. Kolom akan dicocokkan otomatis dan dapat ditinjau sebelum disimpan.
            </Text>
            <TombolAksi ikon="cube-outline" label="Impor Daftar Barang" biru onPress={() => mulaiImpor("barang")} />
            <TombolAksi ikon="trending-up-outline" label="Impor Riwayat Penjualan" biru onPress={() => mulaiImpor("riwayat")} />
            <View style={styles.templateRow}>
              <Pressable
                style={styles.tplBtn}
                disabled={sibuk === "tb"}
                onPress={() => unduh("tb", `/impor/template/barang?format=${format}`, "template-barang")}
              >
                <Text style={styles.tplText}>Template Barang</Text>
              </Pressable>
              <Pressable
                style={styles.tplBtn}
                disabled={sibuk === "tr"}
                onPress={() => unduh("tr", `/impor/template/riwayat?format=${format}`, "template-riwayat")}
              >
                <Text style={styles.tplText}>Template Riwayat</Text>
              </Pressable>
            </View>
          </Card>
        ) : null}

        <Card style={{ gap: 9 }}>
          <Text style={styles.sectionTitle}>Ekspor Laporan</Text>
          <Text style={styles.teks}>Berkas laporan dapat langsung dibagikan atau disimpan ke Drive.</Text>
          <TombolAksi
            ikon="document-text-outline"
            label="Ekspor Daftar Barang"
            sibuk={sibuk === "eb"}
            onPress={() => unduh("eb", `/ekspor/barang?format=${format}`, "daftar-barang")}
          />
          <TombolAksi
            ikon="swap-vertical-outline"
            label="Ekspor Riwayat Transaksi"
            sibuk={sibuk === "et"}
            onPress={() => unduh("et", `/ekspor/transaksi?format=${format}`, "riwayat-transaksi")}
          />
          <TombolAksi
            ikon="clipboard-outline"
            label="Ekspor Hasil Stock Opname"
            sibuk={sibuk === "eo"}
            onPress={() => unduh("eo", `/ekspor/opname?format=${format}`, "hasil-opname")}
          />
        </Card>

        {izin.kelolaData && paket.length > 0 ? (
          <View style={{ gap: 9 }}>
            <Text style={styles.sectionTitle}>Riwayat Impor</Text>
            {paket.map((p) => (
              <Card key={p.id} style={{ gap: 6 }}>
                <View style={styles.baris}>
                  <Text style={styles.paketJudul}>{labelPaket[p.jenis]}</Text>
                  {p.dibatalkan ? <StatusBadge label="Dibatalkan" variant="danger" /> : null}
                </View>
                <Text style={styles.kecil}>{p.namaFile}</Text>
                <Text style={styles.teks}>{p.ringkasan}</Text>
                <Text style={styles.kecil}>{formatWaktu(p.dibuat)}</Text>
                {p.bisaDibatalkan ? (
                  <Pressable onPress={() => batalkan(p)} style={styles.cancelBtn}>
                    <Text style={styles.batal}>Batalkan Impor</Text>
                  </Pressable>
                ) : null}
              </Card>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 60, gap: 12 },
  formatRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  formatLabel: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.text },
  chips: { flexDirection: "row", gap: 6 },
  chip: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: fonts.bold, fontSize: 12, color: colors.text },
  chipTextOn: { color: colors.white },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  teks: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textMuted, lineHeight: 18 },
  kecil: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.textMuted, fontVariant: ["tabular-nums"] },
  tombol: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  tombolBiru: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  tombolNetral: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  tombolText: { flex: 1, fontFamily: fonts.bold, fontSize: 13.5, color: colors.text },
  templateRow: { flexDirection: "row", gap: 8, marginTop: 2 },
  tplBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  tplText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.primary },
  baris: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  paketJudul: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  cancelBtn: {
    alignSelf: "flex-start",
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    justifyContent: "center",
    marginTop: 4,
  },
  batal: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.danger },
});
