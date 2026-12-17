import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Card from "../../components/Card";
import FotoBarang from "../../components/FotoBarang";
import MesinSwitch from "../../components/MesinSwitch";
import Pagination, { paginate } from "../../components/Pagination";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useNotif } from "../../data/NotifContext";
import { useUser } from "../../data/UserContext";
import { api, MesinPrediksi, ModelStatus, TrenRingkasan } from "../../services/api";

const WINDOWS = [7, 14, 30];
const warnaVar = {
  danger: colors.danger,
  warning: colors.warning,
  success: colors.success,
  info: colors.primaryText,
};

export default function Tren() {
  const { izin } = useUser();
  const { tampilNotif } = useNotif();
  const [hari, setHari] = useState(7);
  const [mesin, setMesin] = useState<MesinPrediksi>("autogluon");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TrenRingkasan | null>(null);
  const [model, setModel] = useState<ModelStatus | null>(null);
  const [melatih, setMelatih] = useState(false);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);

  const agSiap = Boolean(model?.terlatih);
  const mesinAktif: MesinPrediksi = model ? (agSiap ? mesin : "statistik") : mesin;

  const muat = useCallback(
    (batalRef?: { batal: boolean }) => {
      setMemuat(true);
      api
        .tren(hari, mesin)
        .then((d) => {
          if (!batalRef?.batal) {
            setData(d);
            setGalat(null);
          }
        })
        .catch((e) => {
          if (!batalRef?.batal) setGalat(e?.message ?? "Gagal memuat data tren.");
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

  useEffect(() => {
    if (model?.status !== "berjalan") return;
    let batal = false;
    const timer = setInterval(() => {
      api
        .statusModel()
        .then((m) => {
          if (batal) return;
          setModel(m);
          if (m.status === "selesai") {
            setMesin("autogluon");
            tampilNotif({
              judul: "Pelatihan AutoGluon Selesai",
              pesan: m.modelTerbaik ? `Model aktif: ${m.modelTerbaik}` : "Proyeksi terbaru siap digunakan.",
              varian: "success",
            });
            api
              .tren(hari, "autogluon")
              .then((d) => {
                if (!batal) setData(d);
              })
              .catch(() => {});
          } else if (m.status === "gagal") {
            tampilNotif({
              judul: "Pelatihan AutoGluon Gagal",
              pesan: m.pesan ?? "Periksa data histori transaksi.",
              varian: "danger",
            });
          }
        })
        .catch(() => {});
    }, 4000);
    return () => {
      batal = true;
      clearInterval(timer);
    };
  }, [model?.status, hari, tampilNotif]);

  const latihModelAI = async () => {
    if (melatih || model?.status === "berjalan") return;
    setMelatih(true);
    try {
      const m = await api.latihModel();
      setModel(m);
      tampilNotif({
        judul: "Pelatihan Model Dimulai",
        pesan: "Status AutoGluon diperiksa otomatis setiap 4 detik.",
        varian: "info",
      });
    } catch (e: any) {
      Alert.alert("Gagal melatih model", e?.message ?? "Terjadi kesalahan.");
    } finally {
      setMelatih(false);
    }
  };

  const daftar = (data?.daftar ?? []).filter((a) =>
    a.barang.nama.toLowerCase().includes(query.trim().toLowerCase())
  );
  const { items: halaman, current, totalPages } = paginate(daftar, page);

  const stats = [
    { n: data?.akanHabis ?? 0, label: "Habis < 7 hr", bg: colors.dangerBg, fg: colors.danger, bd: colors.dangerBorder },
    { n: data?.menipis ?? 0, label: "Stok Menipis", bg: colors.warningBg, fg: colors.warning, bd: colors.warningBorder },
    { n: data?.total ?? 0, label: "Total Barang", bg: colors.primarySoft, fg: colors.primaryText, bd: colors.primaryBorder },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Tren & Prediksi">
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Cari barang pada proyeksi..."
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={(t) => {
              setQuery(t);
              setPage(1);
            }}
          />
        </View>
      </ScreenHeader>

      <FlatList
        data={halaman}
        keyExtractor={(a) => a.barang.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            <View style={styles.stats}>
              {stats.map((s) => (
                <View key={s.label} style={[styles.stat, { backgroundColor: s.bg, borderColor: s.bd }]}>
                  <Text style={[styles.statN, { color: s.fg }]}>{memuat && !data ? "-" : s.n}</Text>
                  <Text style={[styles.statL, { color: s.fg }]}>{s.label}</Text>
                </View>
              ))}
            </View>

            {model ? (
              <Card style={styles.modelCard}>
                <View style={styles.modelHead}>
                  <View style={styles.modelTitleRow}>
                    <Ionicons name="hardware-chip-outline" size={18} color={colors.success} />
                    <Text style={styles.modelTitle}>Mesin Prediksi AI</Text>
                  </View>
                  <StatusBadge
                    label={
                      model.status === "berjalan"
                        ? "Melatih..."
                        : mesinAktif === "autogluon"
                          ? "AutoGluon"
                          : "Statistik"
                    }
                    variant={
                      model.status === "berjalan"
                        ? "warning"
                        : mesinAktif === "autogluon"
                          ? "success"
                          : "info"
                    }
                  />
                </View>
                <Text style={styles.modelDesc}>
                  {model.status === "berjalan"
                    ? "Pelatihan model prediksi berjalan di latar belakang. Status diperiksa setiap 4 detik..."
                    : agSiap && mesinAktif === "statistik"
                      ? "Mode pembanding: menampilkan model statistik bawaan (model AutoGluon tetap tersimpan)."
                      : agSiap
                        ? `${model.modelTerbaik ?? "AutoGluon"}${model.mae != null ? ` · MAE ±${model.mae.toFixed(2)}/hari` : ""}${model.dilatih ? ` · Dilatih ${model.dilatih}` : ""}`
                        : model.tersedia
                          ? "AutoGluon siap dilatih. Saat ini memakai model statistik bawaan."
                          : "Aktif memakai model statistik adaptif bawaan (AutoGluon opsional belum dipasang di server)."}
                </Text>
                <MesinSwitch
                  nilai={mesinAktif}
                  onChange={(m) => {
                    setMesin(m);
                    setPage(1);
                  }}
                  agSiap={agSiap}
                  memuat={memuat && Boolean(data)}
                />
                {model.status === "gagal" && model.pesan ? (
                  <Text style={styles.modelErr}>{model.pesan}</Text>
                ) : null}
                {izin.kelolaData && model.tersedia ? (
                  <PrimaryButton
                    label={model.terlatih ? "Latih Ulang Model AutoGluon" : "Latih Model AutoGluon"}
                    variant="outline"
                    onPress={latihModelAI}
                    loading={melatih || model.status === "berjalan"}
                  />
                ) : null}
              </Card>
            ) : null}

            <View style={styles.projHeader}>
              <Text style={styles.sectionTitle}>Proyeksi Stok</Text>
              <View style={styles.chips}>
                {WINDOWS.map((w) => {
                  const on = w === hari;
                  return (
                    <Pressable
                      key={w}
                      onPress={() => {
                        setHari(w);
                        setPage(1);
                      }}
                      style={[styles.chip, on && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{w} Hr</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        }
        ListEmptyComponent={
          memuat ? (
            <View style={{ gap: 9, marginTop: 4 }}>
              <Text style={styles.loadingHint}>Memuat proyeksi permintaan...</Text>
              {[1, 2, 3].map((k) => (
                <View key={k} style={styles.skelRow}>
                  <View style={styles.skelThumb} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={[styles.skelLine, { width: "68%" }]} />
                    <View style={[styles.skelLine, { width: "45%", backgroundColor: colors.slateBg }]} />
                  </View>
                  <View style={styles.skelPill} />
                </View>
              ))}
            </View>
          ) : galat ? (
            <Card style={styles.errCard}>
              <View style={styles.errHead}>
                <Ionicons name="warning-outline" size={20} color={colors.danger} />
                <Text style={styles.errTitle}>Gagal Memuat Data Tren</Text>
              </View>
              <Text style={styles.errDesc}>{galat}</Text>
              <PrimaryButton label="Muat Ulang Data" variant="danger" onPress={() => muat()} />
            </Card>
          ) : (
            <Card style={{ alignItems: "center", padding: 20 }}>
              <Text style={styles.empty}>Barang tidak ditemukan pada daftar proyeksi.</Text>
            </Card>
          )
        }
        ListFooterComponent={<Pagination current={current} total={totalPages} onChange={setPage} />}
        renderItem={({ item: a }) => (
          <Pressable
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
            onPress={() =>
              router.push({
                pathname: "/tren-detail",
                params: { id: a.barang.id, hari: String(hari), mesin: mesinAktif },
              } as any)
            }
          >
            <FotoBarang gambar={a.barang.gambar} nama={a.barang.nama} size={46} />
            <View style={{ flex: 1 }}>
              <Text style={styles.nama} numberOfLines={1}>
                {a.barang.nama}
              </Text>
              <Text style={[styles.sub, { color: warnaVar[a.status.variant] }]}>
                Stok {a.barang.stok} -&gt; ±{Math.round(a.stokAkhir)} ({hari} hari)
              </Text>
            </View>
            <StatusBadge label={a.status.label} variant={a.status.variant} />
          </Pressable>
        )}
      />

      <View style={styles.footer}>
        <PrimaryButton
          label="Lihat Rekomendasi Stok"
          onPress={() =>
            router.push({
              pathname: "/rekomendasi",
              params: { hari: String(hari), mesin: mesinAktif },
            } as any)
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
  list: { padding: 16, paddingBottom: 16, gap: 9 },
  stats: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, borderRadius: radius.md, borderWidth: 1, paddingVertical: 11, paddingHorizontal: 6, alignItems: "center" },
  statN: { fontFamily: fonts.bold, fontSize: 22, fontVariant: ["tabular-nums"] },
  statL: { fontFamily: fonts.bold, fontSize: 11, textAlign: "center", marginTop: 2 },
  modelCard: { gap: 8, padding: 12 },
  modelHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  modelTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  modelTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  modelDesc: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, lineHeight: 18, fontVariant: ["tabular-nums"] },
  modelErr: { fontFamily: fonts.medium, fontSize: 12, color: colors.danger, lineHeight: 18 },
  projHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text },
  chips: { flexDirection: "row", gap: 6 },
  chip: {
    minHeight: 36,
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
  nama: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text },
  sub: { fontFamily: fonts.bold, fontSize: 12, marginTop: 2, fontVariant: ["tabular-nums"] },
  loadingHint: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.textMuted },
  skelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  skelThumb: { width: 46, height: 46, borderRadius: radius.sm, backgroundColor: colors.slateBg },
  skelLine: { height: 12, borderRadius: 4, backgroundColor: colors.border },
  skelPill: { width: 68, height: 24, borderRadius: radius.tag, backgroundColor: colors.slateBg },
  errCard: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1.5,
    borderColor: colors.dangerSolid,
    gap: 8,
  },
  errHead: { flexDirection: "row", alignItems: "center", gap: 7 },
  errTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.danger },
  errDesc: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.dangerSub, lineHeight: 18 },
  empty: { textAlign: "center", fontFamily: fonts.medium, fontSize: 13.5, color: colors.textMuted },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, backgroundColor: colors.background },
});
