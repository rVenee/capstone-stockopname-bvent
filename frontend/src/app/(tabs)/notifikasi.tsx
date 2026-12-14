import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import Card from "../../components/Card";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { ItemNotif, useNotif, VarianNotif } from "../../data/NotifContext";

const ikonMap: Record<VarianNotif, { icon: any; bg: string; fg: string }> = {
  danger: { icon: "alert-circle-outline", bg: colors.dangerBg, fg: colors.danger },
  warning: { icon: "time-outline", bg: colors.warningBg, fg: colors.warning },
  info: { icon: "clipboard-outline", bg: colors.primarySoft, fg: colors.primaryText },
  success: { icon: "checkmark-circle-outline", bg: colors.successBg, fg: colors.success },
};

export default function Notifikasi() {
  const { daftarNotif, jumlahBelumDibaca, tandaiDibaca, tandaiSemuaDibaca } = useNotif();
  const [filter, setFilter] = useState<"semua" | "kritis" | "operasional">("semua");

  const jumlahKritis = daftarNotif.filter((n) => n.kategori === "kritis").length;
  const jumlahOps = daftarNotif.filter((n) => n.kategori === "operasional").length;

  const data = daftarNotif.filter((n) => filter === "semua" || n.kategori === filter);

  const buka = (item: ItemNotif) => {
    tandaiDibaca(item.id);
    router.push({ pathname: item.rute, params: item.params } as any);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="Pusat Notifikasi"
        subtitle={
          jumlahBelumDibaca > 0 ? `${jumlahBelumDibaca} belum dibaca` : "Semua sudah dibaca"
        }
        right={
          <Pressable
            onPress={tandaiSemuaDibaca}
            disabled={jumlahBelumDibaca === 0}
            accessibilityRole="button"
            accessibilityLabel="Tandai semua notifikasi sudah dibaca"
            style={[styles.readAllBtn, jumlahBelumDibaca === 0 && { opacity: 0.45 }]}
          >
            <Text style={styles.readAllText}>Tandai Dibaca</Text>
          </Pressable>
        }
      />

      <View style={styles.chipsWrap}>
        {(
          [
            { key: "semua", label: `Semua (${daftarNotif.length})` },
            { key: "kritis", label: `Kritis (${jumlahKritis})` },
            { key: "operasional", label: `Operasional (${jumlahOps})` },
          ] as const
        ).map((c) => {
          const on = c.key === filter;
          return (
            <Pressable
              key={c.key}
              onPress={() => setFilter(c.key)}
              accessibilityRole="button"
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{c.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={data}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Card style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons name="checkmark-circle-outline" size={28} color={colors.success} />
            </View>
            <Text style={styles.emptyTitle}>Tidak Ada Peringatan Baru</Text>
            <Text style={styles.emptyDesc}>
              {filter === "kritis"
                ? "Tidak ada barang di bawah batas minimum atau mendekati kedaluwarsa saat ini."
                : "Seluruh stok berada di atas batas minimum dan operasional toko berjalan normal."}
            </Text>
            <View style={{ width: "100%", marginTop: 6 }}>
              <PrimaryButton
                label="Buka Daftar Barang"
                variant="outline"
                onPress={() => router.push("/barang" as any)}
              />
            </View>
          </Card>
        }
        ListFooterComponent={
          <View style={styles.footerInfo}>
            <Text style={styles.footerInfoText}>
              Peringatan dibuat otomatis dari stok minimum, tanggal kedaluwarsa, draf opname, dan
              jadwal toko aktif.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const ic = ikonMap[item.varian];
          return (
            <Pressable
              onPress={() => buka(item)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.itemCard,
                !item.dibaca && styles.itemCardUnread,
                pressed && { opacity: 0.86 },
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: ic.bg }]}>
                <Ionicons name={ic.icon} size={20} color={ic.fg} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.itemHead}>
                  <StatusBadge label={item.tag} variant={item.varian} />
                  <View style={styles.itemHeadRight}>
                    {!item.dibaca ? <View style={styles.unreadDot} /> : null}
                    <Text style={styles.aksiText}>{item.aksiLabel}</Text>
                  </View>
                </View>
                <Text style={styles.itemTitle}>{item.judul}</Text>
                <Text style={styles.itemDetail}>{item.detail}</Text>
                <View style={styles.metaTag}>
                  <Text style={styles.metaTagText}>{item.meta}</Text>
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  readAllBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  readAllText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primaryText,
  },
  chipsWrap: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
    flexWrap: "wrap",
  },
  chip: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  chipOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.text,
  },
  chipTextOn: {
    color: colors.white,
  },
  list: {
    padding: 16,
    paddingBottom: 32,
    gap: 10,
  },
  itemCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 12,
  },
  itemCardUnread: {
    borderColor: colors.primaryBorder,
    borderWidth: 1.5,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  itemHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  itemHeadRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  aksiText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
  },
  itemTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.text,
    marginTop: 6,
  },
  itemDetail: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 2,
    lineHeight: 18,
  },
  metaTag: {
    alignSelf: "flex-start",
    marginTop: 7,
    backgroundColor: colors.slateBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xs,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  metaTagText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
  emptyCard: {
    alignItems: "center",
    padding: 22,
    gap: 8,
    marginTop: 12,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.successBg,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
    marginTop: 2,
  },
  emptyDesc: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 19,
  },
  footerInfo: {
    marginTop: 6,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.sm,
    padding: 12,
  },
  footerInfoText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.primaryText,
    lineHeight: 18,
  },
});
