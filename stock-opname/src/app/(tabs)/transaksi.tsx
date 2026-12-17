import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  FlatList,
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
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useNotif } from "../../data/NotifContext";
import { useUser } from "../../data/UserContext";

const num = (t: string) => Number(t.replace(/\D/g, "")) || 0;

export default function Transaksi() {
  const params = useLocalSearchParams<{ id?: string }>();
  const { items, getById, catat, toko } = useBarang();
  const { izin } = useUser();
  const { tampilNotif } = useNotif();

  const tokoTutup = Boolean(toko && !toko.bukaHariIni);
  const [jenis, setJenis] = useState<"masuk" | "keluar">(tokoTutup ? "masuk" : "keluar");
  const [barangId, setBarangId] = useState<string | null>(null);
  const [jumlah, setJumlah] = useState("1");
  const [catatan, setCatatan] = useState("");
  const [picker, setPicker] = useState(false);
  const [query, setQuery] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    if (params.id) setBarangId(params.id);
  }, [params.id]);

  const b = barangId ? getById(barangId) : undefined;
  const blokirKeluar = Boolean(tokoTutup && jenis === "keluar");
  const n = num(jumlah);
  const sesudah = b ? (jenis === "masuk" ? b.stok + n : b.stok - n) : 0;
  const melebihi = !!b && jenis === "keluar" && n > b.stok;
  const dibawahMin = !!b && !melebihi && n > 0 && sesudah < b.stokMin;

  const simpan = async () => {
    if (menyimpan) return;
    if (!b) {
      Alert.alert("Pilih barang", "Pilih barang terlebih dahulu.");
      return;
    }
    if (n <= 0) {
      Alert.alert("Jumlah belum diisi", "Jumlah harus lebih dari 0.");
      return;
    }
    setMenyimpan(true);
    const hasil = await catat(b.id, jenis, n, catatan);
    setMenyimpan(false);
    if (!hasil.ok) {
      Alert.alert("Transaksi gagal", hasil.error);
      return;
    }
    const labelJenis = jenis === "masuk" ? "Barang Masuk" : "Barang Keluar";
    setJumlah("1");
    setCatatan("");
    tampilNotif({
      judul: `${labelJenis} Tersimpan`,
      pesan: `${b.nama}: stok kini ${sesudah} ${b.satuan}${dibawahMin ? ` (di bawah min ${b.stokMin})` : ""}.`,
      varian: dibawahMin ? "warning" : "success",
      aksiLabel: "Riwayat",
      onAksi: () => router.push("/riwayat" as any),
    });
  };

  const daftar = items.filter((x) => x.nama.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Transaksi Stok" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.toggle}>
          <Pressable
            accessibilityRole="button"
            style={[styles.toggleBtn, jenis === "masuk" && styles.toggleMasukOn]}
            onPress={() => setJenis("masuk")}
          >
            <Ionicons
              name="arrow-down-circle-outline"
              size={18}
              color={jenis === "masuk" ? colors.white : colors.text}
            />
            <Text style={[styles.toggleText, jenis === "masuk" && { color: colors.white }]}>
              Barang Masuk
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            style={[
              styles.toggleBtn,
              jenis === "keluar" && styles.toggleKeluarOn,
              tokoTutup && jenis !== "keluar" && styles.toggleLocked,
            ]}
            onPress={() => setJenis("keluar")}
          >
            <Ionicons
              name={tokoTutup ? "lock-closed-outline" : "arrow-up-circle-outline"}
              size={17}
              color={jenis === "keluar" ? colors.white : colors.textMuted}
            />
            <Text
              style={[
                styles.toggleText,
                jenis === "keluar" && { color: colors.white },
                tokoTutup && jenis !== "keluar" && { color: colors.textMuted },
              ]}
            >
              {tokoTutup ? "Keluar (Terkunci)" : "Barang Keluar"}
            </Text>
          </Pressable>
        </View>

        {tokoTutup ? (
          <Card style={styles.tutupBanner}>
            <View style={styles.tutupHead}>
              <View style={styles.dotRed} />
              <Text style={styles.tutupTitle}>Toko Ditutup Hari Ini</Text>
            </View>
            <Text style={styles.tutupDesc}>
              {toko?.alasanHariIni ? `${toko.alasanHariIni}. ` : ""}
              Pencatatan Barang Keluar dinonaktifkan sampai toko dibuka kembali. Anda tetap dapat mencatat Barang Masuk atau melakukan Stock Opname.
            </Text>
            {izin.kelolaBarang ? (
              <Pressable onPress={() => router.push("/operasional-toko" as any)} style={styles.tutupBtn}>
                <Text style={styles.tutupBtnText}>Atur Status &amp; Jadwal Toko</Text>
              </Pressable>
            ) : null}
          </Card>
        ) : (
          <View style={styles.infoBanner}>
            <Text style={styles.infoBannerText}>
              Proteksi toko tutup aktif: saat toko ditutup, Barang Keluar otomatis dikunci sementara Barang Masuk &amp; Opname tetap berjalan.
            </Text>
          </View>
        )}

        <Text style={styles.label}>Barang</Text>
        <Pressable style={styles.select} onPress={() => setPicker(true)} accessibilityRole="button">
          {b ? (
            <>
              <FotoBarang gambar={b.gambar} nama={b.nama} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.selName}>{b.nama}</Text>
                <View style={styles.binTag}>
                  <Text style={styles.binTagText}>
                    {b.lokasi ? `${b.lokasi} · ` : ""}Stok {b.stok} {b.satuan}
                  </Text>
                </View>
              </View>
            </>
          ) : (
            <Text style={styles.selPlaceholder}>Pilih barang dari katalog...</Text>
          )}
          <Ionicons name="chevron-down" size={20} color={colors.textMuted} />
        </Pressable>

        <Text style={styles.label}>Jumlah{b ? ` (${b.satuan})` : ""}</Text>
        <View style={styles.stepper}>
          <Pressable
            style={styles.stepBtn}
            onPress={() => setJumlah(String(Math.max(0, n - 1)))}
            accessibilityRole="button"
            accessibilityLabel="Kurangi jumlah"
          >
            <Ionicons name="remove" size={22} color={colors.white} />
          </Pressable>
          <TextInput style={styles.stepInput} value={jumlah} onChangeText={setJumlah} keyboardType="numeric" />
          <Pressable
            style={styles.stepBtn}
            onPress={() => setJumlah(String(n + 1))}
            accessibilityRole="button"
            accessibilityLabel="Tambah jumlah"
          >
            <Ionicons name="add" size={22} color={colors.white} />
          </Pressable>
        </View>

        {b ? (
          <Card style={{ marginTop: 14 }}>
            <Text style={styles.prevTitle}>Pratinjau stok setelah transaksi</Text>
            <View style={styles.prevRow}>
              <Text style={styles.prevNum}>{b.stok}</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.textMuted} />
              <Text
                style={[
                  styles.prevNum,
                  { color: melebihi ? colors.danger : dibawahMin ? colors.warning : colors.success },
                ]}
              >
                {melebihi ? "-" : sesudah}
              </Text>
              <Text style={styles.prevUnit}>{b.satuan}</Text>
            </View>
            {melebihi ? (
              <Text style={[styles.warn, { color: colors.danger }]}>Jumlah melebihi stok yang tersedia.</Text>
            ) : dibawahMin ? (
              <Text style={[styles.warn, { color: colors.warning }]}>
                Peringatan: Stok akan turun di bawah batas minimum ({b.stokMin} {b.satuan}).
              </Text>
            ) : null}
          </Card>
        ) : null}

        <Text style={styles.label}>Catatan Transaksi (opsional)</Text>
        <TextInput
          style={styles.note}
          value={catatan}
          onChangeText={setCatatan}
          placeholder="Contoh: Penjualan kasir sore / kiriman supplier"
          placeholderTextColor={colors.textMuted}
          multiline
        />

        <View style={{ marginTop: 20 }}>
          <PrimaryButton
            label={jenis === "masuk" ? "Simpan Barang Masuk" : "Simpan Barang Keluar"}
            onPress={simpan}
            loading={menyimpan}
            disabled={blokirKeluar}
          />
        </View>
      </ScrollView>

      <Modal visible={picker} animationType="slide" transparent onRequestClose={() => setPicker(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Pilih Barang</Text>
              <Pressable onPress={() => setPicker(false)} style={styles.closeBtn} hitSlop={8}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <TextInput
              style={styles.search}
              placeholder="Cari nama barang..."
              placeholderTextColor={colors.textMuted}
              value={query}
              onChangeText={setQuery}
            />
            <FlatList
              data={daftar}
              keyExtractor={(x) => x.id}
              ListEmptyComponent={<Text style={styles.empty}>Barang tidak ditemukan.</Text>}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.opt}
                  onPress={() => {
                    setBarangId(item.id);
                    setPicker(false);
                    setQuery("");
                  }}
                >
                  <FotoBarang gambar={item.gambar} nama={item.nama} size={42} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.selName}>{item.nama}</Text>
                    <Text style={styles.selSub}>
                      Stok {item.stok} {item.satuan} {item.lokasi ? `· ${item.lokasi}` : ""}
                    </Text>
                  </View>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 40 },
  toggle: { flexDirection: "row", gap: 8 },
  toggleBtn: {
    flex: 1,
    minHeight: 46,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  toggleMasukOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  toggleKeluarOn: { backgroundColor: colors.dangerSolid, borderColor: colors.dangerSolid },
  toggleLocked: { backgroundColor: colors.slateBg, borderColor: colors.border },
  toggleText: { fontFamily: fonts.bold, fontSize: 13, color: colors.text },
  infoBanner: {
    marginTop: 12,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.sm,
    padding: 10,
  },
  infoBannerText: { fontFamily: fonts.medium, fontSize: 12, color: colors.primaryText, lineHeight: 18 },
  label: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text, marginTop: 16, marginBottom: 6 },
  select: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 56,
  },
  selName: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text },
  selSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  selPlaceholder: { flex: 1, fontFamily: fonts.regular, fontSize: 14.5, color: colors.textMuted },
  binTag: {
    alignSelf: "flex-start",
    marginTop: 3,
    backgroundColor: colors.slateBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  binTagText: { fontFamily: fonts.semibold, fontSize: 11, color: colors.textMuted, fontVariant: ["tabular-nums"] },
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
  prevTitle: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted },
  prevRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  prevNum: { fontFamily: fonts.bold, fontSize: 24, color: colors.text, fontVariant: ["tabular-nums"] },
  prevUnit: { fontFamily: fonts.semibold, fontSize: 14, color: colors.textMuted },
  warn: { fontFamily: fonts.bold, fontSize: 12, marginTop: 6 },
  note: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: 13,
    paddingVertical: 10,
    minHeight: 68,
    textAlignVertical: "top",
  },
  overlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: "78%" },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  closeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  search: {
    minHeight: 46,
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.text,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  opt: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  empty: { textAlign: "center", marginTop: 24, fontFamily: fonts.regular, color: colors.textMuted },
  tutupBanner: {
    marginTop: 12,
    backgroundColor: colors.dangerBg,
    borderWidth: 1.5,
    borderColor: colors.dangerSolid,
    gap: 6,
  },
  tutupHead: { flexDirection: "row", alignItems: "center", gap: 7 },
  dotRed: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.dangerSolid },
  tutupTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.danger },
  tutupDesc: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.dangerSub, lineHeight: 18 },
  tutupBtn: {
    alignSelf: "flex-start",
    minHeight: 40,
    justifyContent: "center",
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.dangerSolid,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  tutupBtnText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.danger },
});
