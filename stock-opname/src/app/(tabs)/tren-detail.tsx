import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Card from "../../components/Card";
import FotoBarang from "../../components/FotoBarang";
import MesinSwitch from "../../components/MesinSwitch";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import TrendChart from "../../components/TrendChart";
import { colors, fonts, radius } from "../../constants/theme";
import { api, MesinPrediksi, ModelStatus, TrenItem } from "../../services/api";

const WINDOWS = [7, 14, 30];

export default function TrenDetail() {
  const params = useLocalSearchParams<{ id: string; hari?: string; mesin?: string }>();
  const [hari, setHari] = useState(Number(params.hari) || 7);
  const [mesin, setMesin] = useState<MesinPrediksi>(
    params.mesin === "statistik" ? "statistik" : "autogluon"
  );
  const [model, setModel] = useState<ModelStatus | null>(null);
  const [a, setA] = useState<TrenItem | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);

  useEffect(() => {
    if (params.hari) setHari(Number(params.hari));
    if (params.mesin === "statistik" || params.mesin === "autogluon") setMesin(params.mesin);
  }, [params.hari, params.id, params.mesin]);

  const agSiap = Boolean(model?.terlatih);
  const mesinAktif: MesinPrediksi = model ? (agSiap ? mesin : "statistik") : mesin;

  const muat = useCallback(
    (batalRef?: { batal: boolean }) => {
      if (!params.id) return;
      setMemuat(true);
      api
        .trenBarang(params.id, hari, mesin)
        .then((d) => {
          if (!batalRef?.batal) {
            setA(d);
            setGalat(null);
          }
        })
        .catch((e) => {
          if (!batalRef?.batal) setGalat(e?.message ?? "Gagal memuat tren barang.");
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
    [params.id, hari, mesin]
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

  const tampil = a && a.barang.id === params.id ? a : null;

  if (!tampil || !tampil.riwayat || !tampil.prediksi) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="Detail Tren" />
        <View style={{ padding: 16 }}>
          {memuat ? (
            <Card style={{ alignItems: "center", padding: 28, gap: 10 }}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.loadingText}>Menghitung proyeksi stok...</Text>
            </Card>
          ) : (
            <Card style={styles.errCard}>
              <View style={styles.errHead}>
                <Ionicons name="warning-outline" size={20} color={colors.danger} />
                <Text style={styles.errTitle}>Gagal Memuat Detail Tren</Text>
              </View>
              <Text style={styles.errDesc}>{galat ?? "Barang tidak ditemukan."}</Text>
              <PrimaryButton label="Muat Ulang Data" variant="danger" onPress={() => muat()} />
            </Card>
          )}
        </View>
      </View>
    );
  }

  const b = tampil.barang;
  const stats = [
    { n: String(b.stok), label: "Stok kini", bg: colors.white, fg: colors.text, bd: colors.border },
    {
      n: `±${Math.round(tampil.stokAkhir)}`,
      label: `Prediksi ${hari}hr`,
      bg: colors.warningBg,
      fg: colors.warning,
      bd: colors.warningBorder,
    },
    { n: String(b.stokMin), label: "Stok minimum", bg: colors.white, fg: colors.text, bd: colors.border },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title={`Tren ${b.nama.split(" ")[0]}`} />
      <ScrollView contentContainerStyle={styles.body}>
        <Card style={styles.topCard}>
          <FotoBarang gambar={b.gambar} nama={b.nama} size={50} />
          <View style={{ flex: 1 }}>
            <Text style={styles.nama}>{b.nama}</Text>
            <View style={styles.binTag}>
              <Text style={styles.binTagText}>
                {b.lokasi ? `${b.lokasi} · ` : ""}Kode {b.kode}
              </Text>
            </View>
          </View>
          <StatusBadge label={tampil.status.label} variant={tampil.status.variant} />
        </Card>

        <MesinSwitch
          nilai={mesinAktif}
          onChange={setMesin}
          agSiap={agSiap}
          memuat={memuat && Boolean(tampil)}
        />

        <View style={styles.chips}>
          {WINDOWS.map((w) => {
            const on = w === hari;
            return (
              <Pressable key={w} onPress={() => setHari(w)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{w} Hari</Text>
              </Pressable>
            );
          })}
        </View>

        <Card style={{ padding: 12 }}>
          <TrendChart
            judul={`Kapan stok ${b.nama.split(" ")[0]} menyentuh batas minimum ${b.stokMin} ${b.satuan}?`}
            riwayat={tampil.riwayat}
            prediksi={tampil.prediksi}
            stokMin={b.stokMin}
          />
        </Card>

        <View style={styles.stats}>
          {stats.map((s) => (
            <View key={s.label} style={[styles.stat, { backgroundColor: s.bg, borderColor: s.bd }]}>
              <Text style={[styles.statN, { color: s.fg }]}>{s.n}</Text>
              <Text style={[styles.statL, { color: s.fg }]}>{s.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.aiCard}>
          <View style={styles.aiHead}>
            <Text style={styles.aiTitle}>Ringkasan Prediksi Stok</Text>
            <StatusBadge
              label={mesinAktif === "autogluon" ? "AutoGluon" : "Statistik"}
              variant={mesinAktif === "autogluon" ? "success" : "info"}
            />
          </View>
          <Text style={styles.aiText}>{tampil.penjelasan}</Text>
        </View>

        <View style={{ marginTop: 6 }}>
          <PrimaryButton
            label="Buka Rekomendasi Restock"
            onPress={() =>
              router.push({
                pathname: "/rekomendasi",
                params: { hari: String(hari), mesin: mesinAktif },
              } as any)
            }
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 36, gap: 12 },
  topCard: { flexDirection: "row", alignItems: "center", gap: 11, padding: 12 },
  nama: { fontFamily: fonts.bold, fontSize: 15.5, color: colors.text },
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
  chips: { flexDirection: "row", gap: 8 },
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
  stats: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, borderRadius: radius.md, borderWidth: 1, paddingVertical: 11, alignItems: "center" },
  statN: { fontFamily: fonts.bold, fontSize: 20, fontVariant: ["tabular-nums"] },
  statL: { fontFamily: fonts.bold, fontSize: 11, marginTop: 2 },
  aiCard: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    padding: 13,
    gap: 6,
  },
  aiHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  aiTitle: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.primaryText },
  aiText: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, lineHeight: 20, fontVariant: ["tabular-nums"] },
  loadingText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.textMuted },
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
