import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Card from "../../components/Card";
import FotoBarang from "../../components/FotoBarang";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useNotif } from "../../data/NotifContext";
import { useUser } from "../../data/UserContext";
import { formatRupiah, formatTanggal, getStatus } from "../../data/barang";
import { hapusFoto, pilihFoto, SumberFoto, unggahFoto } from "../../services/foto";

function Barcode({ code }: { code: string }) {
  const bars = code.replace(/\D/g, "").split("").map((d) => ({ w: 1 + (Number(d) % 3) }));
  return (
    <View style={{ alignItems: "center", paddingVertical: 6 }}>
      <View style={{ flexDirection: "row", height: 52 }}>
        {bars.flatMap((b, i) => [
          <View key={`a${i}`} style={{ width: b.w * 2, backgroundColor: colors.text }} />,
          <View key={`b${i}`} style={{ width: 2 }} />,
        ])}
      </View>
      <Text style={styles.code}>{code}</Text>
    </View>
  );
}

export default function BarangDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getById, hapus, segarkan } = useBarang();
  const { izin } = useUser();
  const { tampilNotif } = useNotif();
  const [mengunggah, setMengunggah] = useState(false);
  const b = id ? getById(id) : undefined;

  if (!b) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="Detail Barang" />
        <Card style={{ margin: 16, alignItems: "center" }}>
          <Text style={styles.missing}>Barang tidak ditemukan di katalog saat ini.</Text>
        </Card>
      </View>
    );
  }

  const s = getStatus(b);
  const rows: [string, string][] = [
    ["Kode Barcode", b.kode],
    ["Kategori", b.kategori],
    ["Lokasi Rak", b.lokasi || "-"],
    ["Stok Saat Ini", `${b.stok} ${b.satuan}`],
    ["Stok Minimum", `${b.stokMin} ${b.satuan}`],
    ["Harga Satuan", formatRupiah(b.harga)],
  ];
  if (b.pemasok) rows.push(["Pemasok", b.pemasok]);
  if (b.kedaluwarsa) rows.push(["Kedaluwarsa", formatTanggal(b.kedaluwarsa)]);
  if (b.jumlahPesanUlang != null) rows.push(["Jumlah Pesan Ulang", `${b.jumlahPesanUlang} ${b.satuan}`]);

  const gantiFoto = async (sumber: SumberFoto) => {
    try {
      const uri = await pilihFoto(sumber);
      if (!uri) return;
      setMengunggah(true);
      await unggahFoto(b.id, uri);
      await segarkan();
      tampilNotif({ judul: "Foto Diperbarui", pesan: b.nama, varian: "success" });
    } catch (e: any) {
      Alert.alert("Foto gagal", e?.message ?? "Terjadi kesalahan.");
    } finally {
      setMengunggah(false);
    }
  };

  const konfirmasiHapusFoto = () =>
    Alert.alert("Hapus foto?", "Foto barang ini akan dihapus.", [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          setMengunggah(true);
          try {
            await hapusFoto(b.id);
            await segarkan();
            tampilNotif({ judul: "Foto Dihapus", pesan: b.nama, varian: "info" });
          } catch (e: any) {
            Alert.alert("Gagal", e?.message ?? "Terjadi kesalahan.");
          } finally {
            setMengunggah(false);
          }
        },
      },
    ]);

  const konfirmasiHapus = () =>
    Alert.alert("Hapus barang?", `${b.nama} akan dihapus dari daftar.`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          const hasil = await hapus(b.id);
          if (!hasil.ok) {
            Alert.alert("Gagal menghapus", hasil.error);
            return;
          }
          tampilNotif({ judul: "Barang Dihapus", pesan: b.nama, varian: "info" });
          router.back();
        },
      },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="Detail Barang"
        right={
          izin.kelolaBarang ? (
            <Pressable
              style={styles.editBtn}
              onPress={() => router.push({ pathname: "/barang-form", params: { id: b.id } } as any)}
              accessibilityRole="button"
            >
              <Text style={styles.editText}>Edit</Text>
            </Pressable>
          ) : null
        }
      />

      <ScrollView contentContainerStyle={styles.body}>
        <Card style={styles.heroCard}>
          <View style={styles.topRow}>
            <View>
              <FotoBarang gambar={b.gambar} nama={b.nama} size={88} />
              {mengunggah ? (
                <View style={styles.overlay}>
                  <ActivityIndicator color={colors.white} />
                </View>
              ) : null}
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <View style={styles.titleRow}>
                <Text style={styles.nama}>{b.nama}</Text>
                <StatusBadge label={s.label} variant={s.variant} />
              </View>
              {izin.kelolaBarang ? (
                <View style={styles.fotoAksi}>
                  <Pressable style={styles.aksiBtn} onPress={() => gantiFoto("kamera")} disabled={mengunggah}>
                    <Ionicons name="camera-outline" size={16} color={colors.primaryText} />
                    <Text style={styles.aksiText}>Kamera</Text>
                  </Pressable>
                  <Pressable style={styles.aksiBtnOutline} onPress={() => gantiFoto("galeri")} disabled={mengunggah}>
                    <Ionicons name="images-outline" size={16} color={colors.text} />
                    <Text style={styles.aksiTextOutline}>Galeri</Text>
                  </Pressable>
                  {b.gambar ? (
                    <Pressable style={styles.aksiBtnDanger} onPress={konfirmasiHapusFoto} disabled={mengunggah}>
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          </View>
        </Card>

        <Card style={{ paddingVertical: 6 }}>
          {rows.map(([k, v], i) => (
            <View key={k} style={[styles.specRow, i === rows.length - 1 && { borderBottomWidth: 0 }]}>
              <Text style={styles.k}>{k}</Text>
              <Text style={styles.v}>{v}</Text>
            </View>
          ))}
        </Card>

        <Card>
          <Barcode code={b.kode} />
        </Card>

        {izin.kelolaBarang ? (
          <View style={{ marginTop: 4 }}>
            <PrimaryButton label="Hapus Barang" variant="dangerSoft" onPress={konfirmasiHapus} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 36, gap: 12 },
  editBtn: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  editText: { color: colors.primary, fontFamily: fonts.bold, fontSize: 13 },
  heroCard: { padding: 12 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.md,
    backgroundColor: "rgba(15,23,42,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  titleRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  nama: { flex: 1, fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  fotoAksi: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  aksiBtn: {
    flex: 1,
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  aksiBtnOutline: {
    flex: 1,
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  aksiBtnDanger: {
    minHeight: 42,
    width: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  aksiText: { fontFamily: fonts.bold, fontSize: 12, color: colors.primaryText },
  aksiTextOutline: { fontFamily: fonts.bold, fontSize: 12, color: colors.text },
  specRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 12,
  },
  k: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  v: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.text,
    textAlign: "right",
    flexShrink: 1,
    fontVariant: ["tabular-nums"],
  },
  code: {
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 6,
    letterSpacing: 2.2,
    fontVariant: ["tabular-nums"],
  },
  missing: { fontFamily: fonts.medium, fontSize: 14, color: colors.textMuted, textAlign: "center" },
});
