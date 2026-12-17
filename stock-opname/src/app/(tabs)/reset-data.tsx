import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Card from "../../components/Card";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useNotif } from "../../data/NotifContext";
import { useUser } from "../../data/UserContext";
import { request } from "../../services/api";

type HasilReset = { barang: number; transaksi: number; sesiOpname: number };

export default function ResetData() {
  const { user, izin } = useUser();
  const { refresh } = useBarang();
  const { tampilNotif } = useNotif();
  const [ketik, setKetik] = useState("");
  const [sibuk, setSibuk] = useState(false);

  // "PT Jaya Abadi - JYA112" -> "JYA112"
  const kode = (user.perusahaan.split(" - ").pop() ?? "").trim();
  const cocok = kode.length > 0 && ketik.trim().toUpperCase() === kode.toUpperCase();

  if (!izin.resetData) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="Reset Data Perusahaan" />
        <Card style={{ margin: 16 }}>
          <Text style={styles.pesan}>Hanya Leader yang dapat mereset data perusahaan.</Text>
        </Card>
      </View>
    );
  }

  const jalankan = () => {
    if (!cocok || sibuk) return;
    Alert.alert(
      "Hapus semua data?",
      `Semua barang, transaksi, hasil stock opname, dan riwayat impor milik ${user.perusahaan} akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Ya, hapus semua",
          style: "destructive",
          onPress: async () => {
            setSibuk(true);
            try {
              const h = await request<HasilReset>("/data/reset", {
                method: "POST",
                body: { konfirmasi: ketik.trim() },
                timeout: 60000,
              });
              await refresh();
              setKetik("");
              tampilNotif({
                judul: "Data Perusahaan Direset",
                pesan: `${h.barang} barang dan ${h.transaksi} transaksi dihapus.`,
                varian: "warning",
              });
              router.back();
            } catch (e: any) {
              Alert.alert("Reset gagal", e?.message ?? "Terjadi kesalahan.");
            } finally {
              setSibuk(false);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Reset Data Perusahaan" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Card style={styles.peringatan}>
          <View style={styles.baris}>
            <Ionicons name="shield-outline" size={22} color={colors.danger} />
            <Text style={styles.judul}>Zona Bahaya: Tindakan Permanen</Text>
          </View>
          <Text style={styles.teks}>Yang akan dihapus dari {user.perusahaan}:</Text>
          <Text style={styles.butir}>· Semua barang beserta foto dan kategorinya</Text>
          <Text style={styles.butir}>· Seluruh riwayat transaksi stok</Text>
          <Text style={styles.butir}>· Seluruh hasil stock opname</Text>
          <Text style={styles.butir}>· Catatan riwayat impor</Text>
          <Text style={[styles.teks, { marginTop: 6, fontFamily: fonts.semibold }]}>
            Akun pengguna dan profil perusahaan tidak ikut terhapus.
          </Text>
        </Card>

        <Pressable style={styles.ekspor} onPress={() => router.push("/kelola-data" as any)}>
          <Ionicons name="download-outline" size={20} color={colors.primaryText} />
          <Text style={styles.eksporText}>Simpan cadangan dulu lewat Impor &amp; Ekspor Data</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>

        <Text style={styles.label}>
          Ketik kode perusahaan <Text style={styles.kode}>{kode}</Text> untuk konfirmasi
        </Text>
        <TextInput
          style={[styles.input, cocok && { borderColor: colors.dangerSolid }]}
          value={ketik}
          onChangeText={setKetik}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="Ketik kode perusahaan di sini"
          placeholderTextColor={colors.textMuted}
        />

        <View style={{ marginTop: 18 }}>
          <PrimaryButton
            label="Hapus Semua Data"
            variant="danger"
            onPress={jalankan}
            loading={sibuk}
            disabled={!cocok}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 60 },
  pesan: { textAlign: "center", fontFamily: fonts.medium, color: colors.textMuted },
  peringatan: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1.5,
    borderColor: colors.dangerSolid,
    gap: 5,
  },
  baris: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  judul: { flex: 1, fontFamily: fonts.bold, fontSize: 15, color: colors.danger },
  teks: { fontFamily: fonts.regular, fontSize: 13, color: colors.dangerSub, lineHeight: 19 },
  butir: { fontFamily: fonts.regular, fontSize: 13, color: colors.dangerSub, lineHeight: 20, paddingLeft: 4 },
  ekspor: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 14,
  },
  eksporText: { flex: 1, fontFamily: fonts.bold, fontSize: 13, color: colors.primaryText },
  label: { fontFamily: fonts.bold, fontSize: 13, color: colors.text, marginTop: 20, marginBottom: 8 },
  kode: { fontFamily: fonts.bold, color: colors.danger },
  input: {
    minHeight: 48,
    fontFamily: fonts.bold,
    fontSize: 16,
    letterSpacing: 1,
    color: colors.text,
    backgroundColor: colors.white,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    paddingHorizontal: 14,
  },
});
