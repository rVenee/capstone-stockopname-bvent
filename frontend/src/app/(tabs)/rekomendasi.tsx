import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import Card from "../../components/Card";
import FotoBarang from "../../components/FotoBarang";
import MesinSwitch from "../../components/MesinSwitch";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useNotif } from "../../data/NotifContext";
import { api, MesinPrediksi, ModelStatus, Saran } from "../../services/api";
import { bagikanExcel } from "../../services/ekspor";

export default function Rekomendasi() {
  const params = useLocalSearchParams<{ hari?: string; mesin?: string }>();
  const { tampilNotif } = useNotif();
  const hari = Number(params.hari) || 30;
  const [mesin, setMesin] = useState<MesinPrediksi>(
    params.mesin === "statistik" ? "statistik" : "autogluon"
  );
  const [model, setModel] = useState<ModelStatus | null>(null);
  const [saran, setSaran] = useState<Saran[] | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);

  useEffect(() => {
    if (params.mesin === "statistik" || params.mesin === "autogluon") setMesin(params.mesin);
  }, [params.mesin]);

  const agSiap = Boolean(model?.terlatih);
  const mesinAktif: MesinPrediksi = model ? (agSiap ? mesin : "statistik") : mesin;

  const muat = useCallback(
    (batalRef?: { batal: boolean }) => {
      setMemuat(true);
      api
        .rekomendasi(hari, mesin)
        .then((d) => {
          if (!batalRef?.batal) {
            setSaran(d);
            setGalat(null);
          }
        })
        .catch((e) => {
          if (!batalRef?.batal) setGalat(e?.message ?? "Gagal memuat rekomendasi.");
        })
        .finally(() => {
          if (!batalRef?.batal) setMemuat(false);
        });
      api
        .statusModel()
        .then((m) => {
          if (!batalRef?.batal) setModel(m);
        })
        .catch(() => {});
    },
    [hari, mesin]
  );

  useFocusEffect(
    useCallback(() => {
      const ref = { batal: false };
      muat(ref);
      return () => {
        ref.batal = true;
      };
    }, [muat])
  );

  const ekspor = async () => {
    if (!saran) return;
    try {
      await bagikanExcel(
        `rekomendasi-restock-${mesinAktif}-${hari}-hari`,
        ["Barang", "Kode", "Status", "Jumlah Restock", "Satuan", "Selesaikan Sebelum", "Rata-rata Terjual per Hari", "Alasan"],
        saran.map((s) => [
          s.barang.nama,
          s.barang.kode,
          s.label,
          s.jumlah,
          s.barang.satuan,
          s.batas,
          Math.round(s.rata * 10) / 10,
          s.alasan,
        ])
      );
      tampilNotif({
        judul: "Laporan Excel Disiapkan",
        pesan: `rekomendasi-restock-${mesinAktif}-${hari}-hari.xlsx siap dibagikan.`,
        varian: "success",
      });
    } catch (e: any) {
      Alert.alert("Ekspor gagal", e?.message ?? "Terjadi kesalahan.");
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="Rekomendasi Restock"
        subtitle={`Berdasarkan tren ${hari} hari · ${mesinAktif === "autogluon" ? "AutoGluon" : "Statistik"}`}
      />
      <ScrollView contentContainerStyle={styles.body}>
        <MesinSwitch
          nilai={mesinAktif}
          onChange={setMesin}
          agSiap={agSiap}
          memuat={memuat && Boolean(saran)}
        />
        {memuat && !saran ? (
          <Card style={{ alignItems: "center", padding: 28, gap: 10 }}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.kosong}>Menghitung prioritas restock...</Text>
          </Card>
        ) : galat && !saran ? (
          <Card style={styles.errCard}>
            <View style={styles.errHead}>
              <Ionicons name="warning-outline" size={20} color={colors.danger} />
              <Text style={styles.errTitle}>Gagal Memuat Rekomendasi</Text>
            </View>
            <Text style={styles.errDesc}>{galat}</Text>
            <PrimaryButton label="Muat Ulang Data" variant="danger" onPress={() => muat()} />
          </Card>
        ) : saran && saran.length === 0 ? (
          <Card style={{ alignItems: "center", padding: 24, gap: 8 }}>
            <View style={styles.safeIcon}>
              <Ionicons name="checkmark-circle-outline" size={28} color={colors.success} />
            </View>
            <Text style={styles.safeTitle}>Stok Masih Aman</Text>
            <Text style={styles.kosong}>
              Belum ada barang yang perlu direstock dalam horizon {hari} hari ke depan.
            </Text>
          </Card>
        ) : (
          saran?.map((s) => (
            <Card key={s.barang.id} style={styles.card}>
              <View style={styles.head}>
                <FotoBarang gambar={s.barang.gambar} nama={s.barang.nama} size={42} />
                <Text style={styles.nama} numberOfLines={1}>
                  {s.barang.nama}
                </Text>
                <StatusBadge label={s.label} variant={s.variant} />
              </View>
              <View style={styles.boxes}>
                <View style={styles.box}>
                  <Text style={styles.boxL}>Saran restock</Text>
                  <Text style={styles.boxVBlue}>
                    +{s.jumlah} {s.barang.satuan}
                  </Text>
                </View>
                <View style={styles.box}>
                  <Text style={styles.boxL}>Batas pesan</Text>
                  <Text style={styles.boxV}>Sebelum {s.batas}</Text>
                </View>
              </View>
              <Text style={styles.alasan}>
                <Text style={{ fontFamily: fonts.bold }}>Alasan: </Text>
                {s.alasan}
              </Text>
            </Card>
          ))
        )}

        {saran && saran.length > 0 ? (
          <View style={{ marginTop: 4 }}>
            <PrimaryButton label="Unduh Laporan Excel (.xlsx)" variant="outline" onPress={ekspor} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 36, gap: 12 },
  card: { gap: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  nama: { flex: 1, fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  boxes: { flexDirection: "row", gap: 8 },
  box: {
    flex: 1,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: 10,
  },
  boxL: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.textMuted },
  boxVBlue: { fontFamily: fonts.bold, fontSize: 16, color: colors.primaryText, marginTop: 2, fontVariant: ["tabular-nums"] },
  boxV: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text, marginTop: 2, fontVariant: ["tabular-nums"] },
  alasan: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.text, lineHeight: 19, fontVariant: ["tabular-nums"] },
  safeIcon: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.successBg,
    alignItems: "center",
    justifyContent: "center",
  },
  safeTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  kosong: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.textMuted, textAlign: "center", lineHeight: 19 },
  errCard: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1.5,
    borderColor: colors.dangerSolid,
    gap: 8,
  },
  errHead: { flexDirection: "row", alignItems: "center", gap: 7 },
  errTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.danger },
  errDesc: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.dangerSub, lineHeight: 18 },
});
