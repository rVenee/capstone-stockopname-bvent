import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Card from "../../components/Card";
import FotoBarang from "../../components/FotoBarang";
import Pagination, { paginate } from "../../components/Pagination";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useNotif } from "../../data/NotifContext";
import { useUser } from "../../data/UserContext";
import { buatBaris, formatSelisih, ringkasSesi } from "../../data/opname";

export default function OpnameRingkasan() {
  const { items, draft, terapkanOpname } = useBarang();
  const { izin } = useUser();
  const { tampilNotif } = useNotif();
  const [catatan, setCatatan] = useState("");
  const [page, setPage] = useState(1);
  const [menerapkan, setMenerapkan] = useState(false);

  const baris = useMemo(
    () =>
      buatBaris(items, draft).sort(
        (a, b) => Number(b.selisih !== 0) - Number(a.selisih !== 0) || Math.abs(b.selisih) - Math.abs(a.selisih)
      ),
    [items, draft]
  );
  const r = ringkasSesi(baris);
  const { items: halaman, current, totalPages } = paginate(baris, page);

  const stats = [
    { n: r.diperiksa, label: "Diperiksa", bg: colors.primarySoft, fg: colors.primaryText, bd: colors.primaryBorder },
    { n: r.sesuai, label: "Sesuai", bg: colors.successBg, fg: colors.success, bd: colors.successBorder },
    { n: r.selisih, label: "Selisih", bg: colors.dangerBg, fg: colors.danger, bd: colors.dangerBorder },
  ];

  const terapkan = () => {
    if (menerapkan) return;
    Alert.alert(
      "Terapkan penyesuaian?",
      r.selisih > 0
        ? `Stok ${r.selisih} barang akan disesuaikan dengan hitungan fisik dan dicatat di Riwayat Stok.`
        : "Semua barang sesuai. Sesi opname akan disimpan.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Terapkan",
          onPress: async () => {
            setMenerapkan(true);
            const hasil = await terapkanOpname(catatan);
            setMenerapkan(false);
            if (!hasil.ok) {
              Alert.alert("Gagal", hasil.error);
              return;
            }
            setCatatan("");
            setPage(1);
            tampilNotif({
              judul: "Stock Opname Diterapkan",
              pesan: `${r.diperiksa} barang selesai dicocokkan ke sistem.`,
              varian: "success",
            });
            router.navigate("/opname" as any);
          },
        },
      ]
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Ringkasan Selisih" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.stats}>
          {stats.map((s) => (
            <View key={s.label} style={[styles.stat, { backgroundColor: s.bg, borderColor: s.bd }]}>
              <Text style={[styles.statN, { color: s.fg }]}>{s.n}</Text>
              <Text style={[styles.statL, { color: s.fg }]}>{s.label}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.section}>Hasil Hitungan</Text>
        {baris.length === 0 ? (
          <Card>
            <Text style={styles.kosong}>Belum ada barang yang dihitung. Kembali dan isi jumlah fisik.</Text>
          </Card>
        ) : (
          <View style={{ gap: 9 }}>
            {halaman.map((b) => (
              <View key={b.barangId} style={styles.row}>
                <FotoBarang gambar={b.gambar} nama={b.nama} size={42} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.nama} numberOfLines={1}>
                    {b.nama}
                  </Text>
                  <Text style={styles.sub}>
                    Sistem {b.sistem} -&gt; Fisik {b.fisik} {b.satuan}
                  </Text>
                </View>
                <StatusBadge
                  label={b.selisih === 0 ? "Sesuai" : formatSelisih(b.selisih)}
                  variant={b.selisih === 0 ? "success" : b.selisih > 0 ? "info" : "danger"}
                />
              </View>
            ))}
            <Pagination current={current} total={totalPages} onChange={setPage} />
          </View>
        )}

        {izin.terapkanOpname ? (
          <>
            <Text style={styles.label}>Catatan Sesi (opsional)</Text>
            <TextInput
              style={styles.note}
              value={catatan}
              onChangeText={setCatatan}
              placeholder="Contoh: Opname akhir bulan"
              placeholderTextColor={colors.textMuted}
              multiline
            />
            <Text style={styles.info}>
              Menerapkan akan menyesuaikan stok sistem dengan hitungan fisik dan mencatat tiap selisih di Riwayat Stok.
            </Text>
          </>
        ) : (
          <Card style={styles.infoCard}>
            <Text style={styles.infoIzin}>
              Hanya Admin atau Leader yang dapat menerapkan penyesuaian stok. Hitunganmu sudah tersimpan, minta Admin untuk menerapkannya.
            </Text>
          </Card>
        )}

        <View style={{ gap: 10, marginTop: 18 }}>
          {izin.terapkanOpname ? (
            <PrimaryButton label="Terapkan Penyesuaian Stok" onPress={terapkan} loading={menerapkan} />
          ) : null}
          <PrimaryButton
            label="Kembali & Edit Hitungan"
            variant="outline"
            onPress={() => router.back()}
            disabled={menerapkan}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 40 },
  stats: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, borderRadius: radius.md, borderWidth: 1, paddingVertical: 12, alignItems: "center" },
  statN: { fontFamily: fonts.bold, fontSize: 22, fontVariant: ["tabular-nums"] },
  statL: { fontFamily: fonts.bold, fontSize: 11.5, marginTop: 2 },
  section: { fontFamily: fonts.bold, fontSize: 14, color: colors.text, marginTop: 18, marginBottom: 10 },
  kosong: { fontFamily: fonts.regular, fontSize: 13.5, color: colors.textMuted, textAlign: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  nama: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  sub: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted, marginTop: 2, fontVariant: ["tabular-nums"] },
  label: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text, marginTop: 18, marginBottom: 6 },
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
    minHeight: 62,
    textAlignVertical: "top",
  },
  info: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 8, lineHeight: 18 },
  infoCard: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder, marginTop: 16 },
  infoIzin: { fontFamily: fonts.medium, fontSize: 13, color: colors.primaryText, lineHeight: 19 },
});
