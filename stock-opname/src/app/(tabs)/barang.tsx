import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Card from "../../components/Card";
import FotoBarang from "../../components/FotoBarang";
import Pagination, { paginate } from "../../components/Pagination";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useUser } from "../../data/UserContext";
import { getStatus } from "../../data/barang";

export default function Barang() {
  const { items, kategori } = useBarang();
  const { izin } = useUser();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Semua");
  const [page, setPage] = useState(1);

  const filters = ["Semua", ...kategori];

  const q = query.trim().toLowerCase();
  const data = items.filter(
    (b) =>
      (filter === "Semua" || b.kategori === filter) &&
      (b.nama.toLowerCase().includes(q) || b.kode.toLowerCase().includes(q))
  );
  const { items: halaman, current, totalPages } = paginate(data, page);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="Daftar Barang"
        subtitle={`${items.length} produk terdaftar`}
        right={
          izin.kelolaBarang ? (
            <Pressable
              onPress={() => router.push({ pathname: "/barang-form" } as any)}
              accessibilityRole="button"
              accessibilityLabel="Tambah Barang"
              style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.85 }]}
            >
              <Ionicons name="add" size={22} color={colors.white} />
            </Pressable>
          ) : null
        }
      >
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Cari nama atau kode barcode..."
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={(t) => {
              setQuery(t);
              setPage(1);
            }}
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} accessibilityLabel="Hapus pencarian" hitSlop={6}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </ScreenHeader>

      <View>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={filters}
          keyExtractor={(f) => f}
          contentContainerStyle={styles.chips}
          renderItem={({ item: f }) => {
            const on = f === filter;
            return (
              <Pressable
                onPress={() => {
                  setFilter(f);
                  setPage(1);
                }}
                accessibilityRole="button"
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{f}</Text>
              </Pressable>
            );
          }}
        />
      </View>

      <View style={styles.metaRow}>
        <Text style={styles.sectionTitle}>Katalog Stok</Text>
        <Text style={styles.metaCount}>
          Menampilkan {halaman.length} dari {data.length}
        </Text>
      </View>

      <FlatList
        data={halaman}
        keyExtractor={(b) => b.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          items.length === 0 ? (
            <Card style={styles.emptyCard}>
              <View style={styles.emptyIconBox}>
                <Ionicons name="cube-outline" size={30} color={colors.textMuted} />
              </View>
              <Text style={styles.emptyTitle}>Katalog Masih Kosong</Text>
              <Text style={styles.emptyDesc}>
                Belum ada barang yang dicatat. Tambahkan barang pertama atau impor daftar stok dari
                berkas Excel / CSV.
              </Text>
              {izin.kelolaBarang ? (
                <View style={{ width: "100%", gap: 8, marginTop: 6 }}>
                  <PrimaryButton
                    label="Tambah Barang Pertama"
                    onPress={() => router.push({ pathname: "/barang-form" } as any)}
                  />
                  {izin.kelolaData ? (
                    <PrimaryButton
                      label="Impor dari Excel / CSV"
                      variant="outline"
                      onPress={() => router.push("/kelola-data" as any)}
                    />
                  ) : null}
                </View>
              ) : null}
            </Card>
          ) : (
            <Card style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Barang Tidak Ditemukan</Text>
              <Text style={styles.emptyDesc}>
                Tidak ada produk yang cocok dengan filter atau kata kunci pencarian saat ini.
              </Text>
              <View style={{ width: "100%", marginTop: 6 }}>
                <PrimaryButton
                  label="Reset Pencarian & Filter"
                  variant="outline"
                  onPress={() => {
                    setQuery("");
                    setFilter("Semua");
                    setPage(1);
                  }}
                />
              </View>
            </Card>
          )
        }
        ListFooterComponent={<Pagination current={current} total={totalPages} onChange={setPage} />}
        renderItem={({ item: b }) => {
          const s = getStatus(b);
          return (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
              onPress={() => router.push({ pathname: "/barang-detail", params: { id: b.id } } as any)}
              accessibilityRole="button"
            >
              <FotoBarang gambar={b.gambar} nama={b.nama} size={46} />
              <View style={{ flex: 1 }}>
                <Text style={styles.nama} numberOfLines={1}>
                  {b.nama}
                </Text>
                <View style={styles.binTag}>
                  <Text style={styles.binTagText} numberOfLines={1}>
                    {b.lokasi ? `${b.lokasi} · ` : ""}Stok {b.stok} {b.satuan} · Min {b.stokMin}
                  </Text>
                </View>
              </View>
              <StatusBadge label={s.label} variant={s.variant} />
            </Pressable>
          );
        }}
      />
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
    alignItems: "center",
  },
  chipOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text },
  chipTextOn: { color: colors.white },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginTop: 6,
    marginBottom: 4,
  },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  metaCount: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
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
  binTagText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
  emptyCard: { alignItems: "center", padding: 22, gap: 8, marginTop: 12 },
  emptyIconBox: {
    width: 60,
    height: 60,
    borderRadius: radius.md,
    backgroundColor: colors.slateBg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.text, marginTop: 2 },
  emptyDesc: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 19,
  },
});
