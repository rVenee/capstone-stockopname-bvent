import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Card from "../../components/Card";
import FotoBarang from "../../components/FotoBarang";
import Pagination, { paginate } from "../../components/Pagination";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { formatSelisih } from "../../data/opname";

export default function OpnameHitung() {
  const { items, draft, setDraftNilai } = useBarang();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "belum">("all");
  const [page, setPage] = useState(1);

  const terisi = Object.values(draft).filter((v) => v.trim() !== "").length;
  const belumCount = Math.max(0, items.length - terisi);
  const persen = items.length ? Math.round((terisi / items.length) * 100) : 0;

  const data = items.filter(
    (b) =>
      b.nama.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "all" || (draft[b.id] ?? "").trim() === "")
  );
  const { items: halaman, current, totalPages } = paginate(data, page);

  const keRingkasan = () => {
    if (terisi === 0) {
      Alert.alert("Belum ada hitungan", "Isi jumlah fisik minimal satu barang.");
      return;
    }
    router.push("/opname-ringkasan" as any);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Hitung Fisik Opname" subtitle={`${terisi} / ${items.length} dihitung`}>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Cari nama barang..."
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
        keyExtractor={(b) => b.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 4 }}>
            <Card style={{ padding: 12 }}>
              <View style={styles.progHead}>
                <Text style={styles.progress}>Progres Hitungan</Text>
                <Text style={styles.progressNum}>
                  {terisi} / {items.length} ({persen}%)
                </Text>
              </View>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${persen}%` }]} />
              </View>
            </Card>

            <View style={styles.chips}>
              {(
                [
                  { key: "all", label: `Semua (${items.length})` },
                  { key: "belum", label: `Belum dihitung (${belumCount})` },
                ] as const
              ).map((f) => {
                const on = f.key === filter;
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => {
                      setFilter(f.key);
                      setPage(1);
                    }}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{f.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        }
        ListEmptyComponent={
          <Card style={{ alignItems: "center", padding: 20 }}>
            <Text style={styles.kosong}>
              {filter === "belum" ? "Semua barang sudah dihitung." : "Barang tidak ditemukan."}
            </Text>
          </Card>
        }
        ListFooterComponent={<Pagination current={current} total={totalPages} onChange={setPage} />}
        renderItem={({ item: b }) => {
          const v = draft[b.id] ?? "";
          const terhitung = v.trim() !== "";
          const selisih = terhitung ? Number(v) - b.stok : 0;
          return (
            <View style={styles.row}>
              <FotoBarang gambar={b.gambar} nama={b.nama} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.nama} numberOfLines={1}>
                  {b.nama}
                </Text>
                <View style={styles.binTag}>
                  <Text style={styles.binTagText}>
                    {b.lokasi ? `${b.lokasi} · ` : ""}Sistem {b.stok} {b.satuan}
                  </Text>
                </View>
                {terhitung ? (
                  <View style={{ marginTop: 6, alignSelf: "flex-start" }}>
                    <StatusBadge
                      label={selisih === 0 ? "Sesuai" : `Selisih ${formatSelisih(selisih)}`}
                      variant={selisih === 0 ? "success" : selisih > 0 ? "info" : "danger"}
                    />
                  </View>
                ) : null}
              </View>
              <View style={{ alignItems: "center" }}>
                <TextInput
                  style={[styles.input, terhitung && styles.inputFilled]}
                  value={v}
                  onChangeText={(t) => setDraftNilai(b.id, t.replace(/\D/g, ""))}
                  keyboardType="numeric"
                  placeholder="Isi"
                  placeholderTextColor={colors.textMuted}
                />
                <Text style={styles.unit}>{b.satuan}</Text>
              </View>
            </View>
          );
        }}
      />

      <View style={styles.footer}>
        <PrimaryButton label={`Lihat Ringkasan & Terapkan (${terisi}/${items.length})`} onPress={keRingkasan} />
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
  progHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  progress: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.text },
  progressNum: { fontFamily: fonts.bold, fontSize: 13, color: colors.primary, fontVariant: ["tabular-nums"] },
  bar: { height: 7, borderRadius: 4, backgroundColor: colors.border, marginTop: 8, overflow: "hidden" },
  barFill: { height: 7, borderRadius: 4, backgroundColor: colors.primary },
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
  nama: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text },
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
  input: {
    width: 68,
    height: 46,
    textAlign: "center",
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.inputBg,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    fontVariant: ["tabular-nums"],
  },
  inputFilled: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  unit: { fontFamily: fonts.semibold, fontSize: 10.5, color: colors.textMuted, marginTop: 3 },
  kosong: { textAlign: "center", fontFamily: fonts.medium, fontSize: 13.5, color: colors.textMuted },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, backgroundColor: colors.background },
});
