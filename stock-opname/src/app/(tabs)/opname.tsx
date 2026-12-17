import { router } from "expo-router";
import { useState } from "react";
import { Alert, FlatList, StyleSheet, Text, View } from "react-native";
import Card from "../../components/Card";
import Pagination, { paginate } from "../../components/Pagination";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { formatSelisih, ringkasSesi } from "../../data/opname";
import { formatWaktu } from "../../data/transaksi";

export default function Opname() {
  const { sesi, draft, items, mulaiOpname } = useBarang();
  const [page, setPage] = useState(1);
  const [memulai, setMemulai] = useState(false);
  const terisi = Object.values(draft).filter((v) => v.trim() !== "").length;
  const persen = items.length ? Math.round((terisi / items.length) * 100) : 0;
  const { items: halaman, current, totalPages } = paginate(sesi, page);

  const mulai = () => {
    const buka = async () => {
      setMemulai(true);
      const hasil = await mulaiOpname();
      setMemulai(false);
      if (!hasil.ok) {
        Alert.alert("Gagal memulai sesi", hasil.error);
        return;
      }
      router.push("/opname-hitung" as any);
    };
    if (terisi > 0) {
      Alert.alert("Mulai sesi baru?", "Hitungan sesi yang sedang berjalan akan dihapus.", [
        { text: "Batal", style: "cancel" },
        { text: "Mulai Baru", style: "destructive", onPress: buka },
      ]);
    } else {
      buka();
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Stock Opname" />
      <FlatList
        data={halaman}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Card>
              <Text style={styles.judul}>Cocokkan stok sistem dengan fisik</Text>
              <Text style={styles.teks}>
                Hitung barang di rak gudang, masukkan jumlah fisiknya, lalu terapkan selisihnya ke sistem.
              </Text>
              <View style={{ marginTop: 12 }}>
                <PrimaryButton label="Mulai Sesi Opname Baru" onPress={mulai} loading={memulai} />
              </View>
            </Card>

            {terisi > 0 ? (
              <Card style={styles.activeCard}>
                <View style={styles.activeHead}>
                  <Text style={styles.judul}>Sesi Sedang Berjalan</Text>
                  <StatusBadge label={`${persen}% Selesai`} variant="info" />
                </View>
                <Text style={styles.activeSub}>
                  {terisi} dari {items.length} barang sudah dihitung fisiknya.
                </Text>
                <View style={{ marginTop: 10 }}>
                  <PrimaryButton
                    label="Lanjutkan Menghitung"
                    variant="outline"
                    onPress={() => router.push("/opname-hitung" as any)}
                  />
                </View>
              </Card>
            ) : null}

            <Text style={styles.section}>Riwayat Sesi Opname</Text>
          </View>
        }
        ListEmptyComponent={
          <Card style={{ alignItems: "center", padding: 20 }}>
            <Text style={styles.kosong}>Belum ada sesi stock opname yang tersimpan.</Text>
          </Card>
        }
        ListFooterComponent={<Pagination current={current} total={totalPages} onChange={setPage} />}
        renderItem={({ item: s }) => {
          const r = ringkasSesi(s.baris);
          const selisih = s.baris.filter((b) => b.selisih !== 0);
          return (
            <Card style={{ marginTop: 8 }}>
              <View style={styles.activeHead}>
                <Text style={styles.waktu}>{formatWaktu(s.waktu)}</Text>
                <StatusBadge label="Selesai" variant="neutral" />
              </View>
              {s.catatan ? <Text style={styles.catatan}>Catatan: {s.catatan}</Text> : null}
              <View style={styles.badges}>
                <StatusBadge label={`${r.diperiksa} diperiksa`} variant="info" />
                <StatusBadge label={`${r.sesuai} sesuai`} variant="success" />
                {r.selisih > 0 ? <StatusBadge label={`${r.selisih} selisih`} variant="danger" /> : null}
              </View>
              {selisih.length > 0 ? (
                <View style={styles.diffBox}>
                  {selisih.map((b) => (
                    <Text key={b.barangId} style={styles.baris}>
                      · {b.nama}: sistem {b.sistem} -&gt; fisik {b.fisik} ({formatSelisih(b.selisih)} {b.satuan})
                    </Text>
                  ))}
                </View>
              ) : null}
            </Card>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 36 },
  judul: { fontFamily: fonts.bold, fontSize: 15.5, color: colors.text },
  teks: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginTop: 4, lineHeight: 19 },
  activeCard: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  activeHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  activeSub: {
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    color: colors.primaryText,
    marginTop: 4,
    fontVariant: ["tabular-nums"],
  },
  section: { fontFamily: fonts.bold, fontSize: 14, color: colors.text, marginTop: 6 },
  kosong: { textAlign: "center", fontFamily: fonts.medium, fontSize: 13.5, color: colors.textMuted },
  waktu: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.text, fontVariant: ["tabular-nums"] },
  catatan: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textMuted, marginTop: 3 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  diffBox: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 4,
  },
  baris: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.text, fontVariant: ["tabular-nums"] },
});
