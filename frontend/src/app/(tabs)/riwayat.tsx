import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Card from "../../components/Card";
import FotoBarang from "../../components/FotoBarang";
import Pagination, { paginate } from "../../components/Pagination";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useNotif } from "../../data/NotifContext";
import { useUser } from "../../data/UserContext";
import { formatWaktu, Jenis, Transaksi } from "../../data/transaksi";
import { api } from "../../services/api";

const FILTERS: { key: "all" | Jenis; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "masuk", label: "Masuk" },
  { key: "keluar", label: "Keluar" },
  { key: "opname", label: "Opname" },
];

const warna: Record<Jenis, string> = {
  masuk: colors.success,
  keluar: colors.danger,
  opname: colors.primaryText,
};
const labelJenis: Record<Jenis, string> = { masuk: "Masuk", keluar: "Keluar", opname: "Opname" };
const num = (t: string) => Number(t.replace(/\D/g, "")) || 0;

export default function Riwayat() {
  const { transaksi, segarkan } = useBarang();
  const { izin } = useUser();
  const { tampilNotif } = useNotif();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | Jenis>("all");
  const [page, setPage] = useState(1);

  const [dipilih, setDipilih] = useState<Transaksi | null>(null);
  const [jenisEdit, setJenisEdit] = useState<"masuk" | "keluar">("keluar");
  const [jumlahEdit, setJumlahEdit] = useState("1");
  const [catatanEdit, setCatatanEdit] = useState("");
  const [sibuk, setSibuk] = useState<"simpan" | "hapus" | null>(null);

  const data = transaksi.filter(
    (t) =>
      (filter === "all" || t.jenis === filter) &&
      (t.nama.toLowerCase().includes(query.trim().toLowerCase()) ||
        (t.oleh ?? "").toLowerCase().includes(query.trim().toLowerCase()))
  );
  const { items: halaman, current, totalPages } = paginate(data, page);

  const buka = (t: Transaksi) => {
    if (!izin.kelolaData) return;
    if (t.jenis === "opname") {
      Alert.alert(
        "Transaksi opname",
        "Transaksi hasil stock opname tidak dapat diubah atau dihapus. Lakukan opname baru untuk mengoreksi stok."
      );
      return;
    }
    setDipilih(t);
    setJenisEdit(t.jenis === "masuk" ? "masuk" : "keluar");
    setJumlahEdit(String(t.jumlah));
    setCatatanEdit(t.catatan);
  };

  const tutup = () => {
    if (!sibuk) setDipilih(null);
  };

  const simpan = async () => {
    if (!dipilih || sibuk) return;
    const n = num(jumlahEdit);
    if (n <= 0) {
      Alert.alert("Jumlah belum diisi", "Jumlah harus lebih dari 0.");
      return;
    }
    setSibuk("simpan");
    try {
      await api.ubahTransaksi(dipilih.id, { jenis: jenisEdit, jumlah: n, catatan: catatanEdit });
      await segarkan();
      tampilNotif({ judul: "Transaksi Diperbarui", pesan: dipilih.nama, varian: "success" });
      setDipilih(null);
    } catch (e: any) {
      Alert.alert("Tidak dapat menyimpan", e?.message ?? "Terjadi kesalahan.");
    } finally {
      setSibuk(null);
    }
  };

  const hapus = () => {
    if (!dipilih || sibuk) return;
    Alert.alert(
      "Hapus transaksi ini?",
      "Stok barang dihitung ulang tanpa transaksi ini. Penghapusan tercatat dengan namamu.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            setSibuk("hapus");
            try {
              await api.hapusTransaksi(dipilih.id);
              await segarkan();
              tampilNotif({ judul: "Transaksi Dihapus", pesan: dipilih.nama, varian: "info" });
              setDipilih(null);
            } catch (e: any) {
              Alert.alert("Tidak dapat menghapus", e?.message ?? "Terjadi kesalahan.");
            } finally {
              setSibuk(null);
            }
          },
        },
      ]
    );
  };

  const n = num(jumlahEdit);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="Riwayat Stok"
        subtitle={`${data.length} catatan transaksi`}
        right={
          <Pressable
            onPress={() => router.push("/transaksi" as any)}
            accessibilityRole="button"
            accessibilityLabel="Tambah Transaksi"
            style={styles.addBtn}
          >
            <Ionicons name="add" size={22} color={colors.white} />
          </Pressable>
        }
      >
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Cari nama barang atau petugas..."
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={(t) => {
              setQuery(t);
              setPage(1);
            }}
          />
        </View>
      </ScreenHeader>

      <View>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={FILTERS}
          keyExtractor={(f) => f.key}
          contentContainerStyle={styles.chips}
          renderItem={({ item: f }) => {
            const on = f.key === filter;
            return (
              <Pressable
                onPress={() => {
                  setFilter(f.key);
                  setPage(1);
                }}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{f.label}</Text>
              </Pressable>
            );
          }}
        />
      </View>

      {izin.kelolaData ? (
        <Text style={styles.petunjuk}>Ketuk satu baris untuk mengubah atau menghapus transaksi.</Text>
      ) : null}

      <FlatList
        data={halaman}
        keyExtractor={(t) => t.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Card style={{ alignItems: "center", padding: 20 }}>
            <Text style={styles.empty}>Belum ada riwayat transaksi yang cocok.</Text>
          </Card>
        }
        ListFooterComponent={<Pagination current={current} total={totalPages} onChange={setPage} />}
        renderItem={({ item: t }) => {
          const delta =
            t.jenis === "opname"
              ? (t.stokSesudah ?? 0) - (t.stokSebelum ?? 0)
              : t.jenis === "masuk"
                ? t.jumlah
                : -t.jumlah;
          const tanda = delta > 0 ? "+" : delta < 0 ? "-" : "";
          return (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && izin.kelolaData && { opacity: 0.85 }]}
              onPress={() => buka(t)}
            >
              <FotoBarang gambar={t.gambar} nama={t.nama} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.nama}>{t.nama}</Text>
                <Text style={styles.sub}>
                  {formatWaktu(t.waktu)}
                  {t.oleh ? ` · ${t.oleh}` : ""}
                </Text>
                {t.stokSebelum != null && t.stokSesudah != null ? (
                  <View style={styles.binTag}>
                    <Text style={styles.binTagText}>
                      Stok {t.stokSebelum} -&gt; {t.stokSesudah} {t.satuan}
                    </Text>
                  </View>
                ) : null}
                {t.catatan ? <Text style={styles.note}>Catatan: {t.catatan}</Text> : null}
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={[styles.delta, { color: warna[t.jenis] }]}>
                  {tanda}
                  {Math.abs(delta)}
                </Text>
                <Text style={[styles.jenis, { color: warna[t.jenis] }]}>{labelJenis[t.jenis]}</Text>
              </View>
            </Pressable>
          );
        }}
      />

      <Modal visible={!!dipilih} animationType="slide" transparent onRequestClose={tutup}>
        <KeyboardAvoidingView behavior="padding" style={styles.overlay}>
          <Pressable style={{ flex: 1 }} onPress={tutup} />
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Ubah Transaksi</Text>
              <Pressable onPress={tutup} style={styles.closeBtn} hitSlop={8}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {dipilih ? (
                <View style={styles.info}>
                  <FotoBarang gambar={dipilih.gambar} nama={dipilih.nama} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nama}>{dipilih.nama}</Text>
                    <Text style={styles.sub}>
                      {formatWaktu(dipilih.waktu)}
                      {dipilih.oleh ? ` · ${dipilih.oleh}` : ""}
                    </Text>
                  </View>
                </View>
              ) : null}

              <View style={styles.toggle}>
                <Pressable
                  style={[styles.toggleBtn, jenisEdit === "masuk" && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                  onPress={() => setJenisEdit("masuk")}
                >
                  <Text style={[styles.toggleText, jenisEdit === "masuk" && { color: colors.white }]}>Barang Masuk</Text>
                </Pressable>
                <Pressable
                  style={[styles.toggleBtn, jenisEdit === "keluar" && { backgroundColor: colors.dangerSolid, borderColor: colors.dangerSolid }]}
                  onPress={() => setJenisEdit("keluar")}
                >
                  <Text style={[styles.toggleText, jenisEdit === "keluar" && { color: colors.white }]}>Barang Keluar</Text>
                </Pressable>
              </View>

              <Text style={styles.label}>Jumlah{dipilih ? ` (${dipilih.satuan})` : ""}</Text>
              <View style={styles.stepper}>
                <Pressable style={styles.stepBtn} onPress={() => setJumlahEdit(String(Math.max(0, n - 1)))}>
                  <Ionicons name="remove" size={20} color={colors.white} />
                </Pressable>
                <TextInput
                  style={styles.stepInput}
                  value={jumlahEdit}
                  onChangeText={setJumlahEdit}
                  keyboardType="numeric"
                />
                <Pressable style={styles.stepBtn} onPress={() => setJumlahEdit(String(n + 1))}>
                  <Ionicons name="add" size={20} color={colors.white} />
                </Pressable>
              </View>

              <Text style={styles.label}>Catatan</Text>
              <TextInput
                style={styles.catatan}
                value={catatanEdit}
                onChangeText={setCatatanEdit}
                placeholder="Catatan (opsional)"
                placeholderTextColor={colors.textMuted}
                multiline
              />

              <Text style={styles.petunjuk2}>
                Stok barang dihitung ulang otomatis. Bila perubahan membuat stok negatif, penyimpanan ditolak.
              </Text>

              <View style={{ marginTop: 14, gap: 8 }}>
                <PrimaryButton
                  label="Simpan Perubahan"
                  onPress={simpan}
                  loading={sibuk === "simpan"}
                  disabled={sibuk === "hapus"}
                />
                <Pressable style={styles.hapusBtn} onPress={hapus} disabled={!!sibuk}>
                  {sibuk === "hapus" ? (
                    <ActivityIndicator color={colors.danger} />
                  ) : (
                    <Text style={styles.hapusText}>Hapus Transaksi</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.inputBg,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    paddingHorizontal: 12,
    minHeight: 46,
    gap: 8,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 14.5, color: colors.text },
  chips: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, gap: 8 },
  chip: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text },
  chipTextOn: { color: colors.white },
  petunjuk: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, paddingHorizontal: 16, marginBottom: 4 },
  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 9, paddingTop: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  nama: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 11.5, color: colors.textMuted, marginTop: 1 },
  binTag: {
    alignSelf: "flex-start",
    marginTop: 4,
    backgroundColor: colors.slateBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  binTagText: { fontFamily: fonts.semibold, fontSize: 11, color: colors.textMuted, fontVariant: ["tabular-nums"] },
  note: { fontFamily: fonts.regular, fontSize: 11.5, color: colors.text, marginTop: 3 },
  delta: { fontFamily: fonts.bold, fontSize: 19, fontVariant: ["tabular-nums"] },
  jenis: { fontFamily: fonts.bold, fontSize: 11 },
  empty: { textAlign: "center", fontFamily: fonts.medium, fontSize: 13.5, color: colors.textMuted },
  overlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: "85%" },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  closeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  info: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  toggle: { flexDirection: "row", gap: 8 },
  toggleBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  toggleText: { fontFamily: fonts.bold, fontSize: 13, color: colors.text },
  label: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text, marginTop: 14, marginBottom: 6 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  stepInput: {
    flex: 1,
    minHeight: 48,
    textAlign: "center",
    fontFamily: fonts.bold,
    fontSize: 22,
    color: colors.text,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    fontVariant: ["tabular-nums"],
  },
  catatan: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: 13,
    paddingVertical: 10,
    minHeight: 58,
    textAlignVertical: "top",
  },
  petunjuk2: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, lineHeight: 18, marginTop: 10 },
  hapusBtn: {
    minHeight: 46,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  hapusText: { fontFamily: fonts.bold, fontSize: 14, color: colors.danger },
});
