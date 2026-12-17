import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AvatarProfil from "../../components/AvatarProfil";
import VentLogo from "../../components/VentLogo";
import { colors, fonts, radius, shadow } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useNotif } from "../../data/NotifContext";
import { ringkasTransaksi } from "../../data/transaksi";
import { namaDepan, useUser } from "../../data/UserContext";
import { api } from "../../services/api";

const secondaryMenus = [
  { label: "Daftar Barang", icon: "cube-outline", href: "/barang" },
  { label: "Tren & Prediksi", icon: "trending-up-outline", href: "/tren" },
  { label: "Tanya Stok AI", icon: "chatbox-ellipses-outline", href: "/chat" },
  { label: "Riwayat Stok", icon: "time-outline", href: "/riwayat" },
] as const;

export default function Home() {
  const insets = useSafeAreaInsets();
  const { user, izin } = useUser();
  const { items, draft, transaksi, toko, setToko } = useBarang();
  const { jumlahBelumDibaca, tampilNotif } = useNotif();
  const [sibukToko, setSibukToko] = useState(false);

  const liveText = transaksi[0] ? ringkasTransaksi(transaksi[0]) : "Belum ada aktivitas transaksi";
  const kritisCount = items.filter((b) => b.stok < b.stokMin).length;
  const terisiDraft = Object.values(draft).filter((v) => v.trim() !== "").length;

  const toggleToko = async () => {
    if (!toko || sibukToko) return;
    setSibukToko(true);
    try {
      const res = await api.tokoSetHariIni(!toko.bukaHariIni);
      setToko(res);
      tampilNotif({
        judul: res.bukaHariIni ? "Toko Dibuka" : "Toko Ditutup Hari Ini",
        pesan: res.bukaHariIni
          ? "Semua pencatatan masuk, keluar, dan opname aktif."
          : "Barang Keluar dikunci sementara; Barang Masuk & Opname tetap aktif.",
        varian: res.bukaHariIni ? "success" : "warning",
      });
    } catch (e: any) {
      Alert.alert("Gagal mengubah status toko", e?.message ?? "Terjadi kesalahan.");
    } finally {
      setSibukToko(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 10 }]}
    >
      <View style={styles.topBrandBar}>
        <View style={styles.brandRow}>
          <VentLogo size={24} />
          <Text style={styles.brandName}>B Vent</Text>
        </View>
        <View style={styles.topActions}>
          <Pressable
            onPress={() => router.push("/notifikasi" as any)}
            accessibilityRole="button"
            accessibilityLabel={`Pusat Notifikasi, ${jumlahBelumDibaca} belum dibaca`}
            style={({ pressed }) => [styles.bellBtn, pressed && { opacity: 0.8 }]}
            hitSlop={6}
          >
            <Ionicons name="notifications-outline" size={20} color={colors.text} />
            {jumlahBelumDibaca > 0 ? (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>
                  {jumlahBelumDibaca > 9 ? "9+" : jumlahBelumDibaca}
                </Text>
              </View>
            ) : null}
          </Pressable>
          <Pressable
            onPress={() => router.navigate("/profile" as any)}
            accessibilityRole="button"
            accessibilityLabel="Buka Profil Akun"
            hitSlop={4}
          >
            <AvatarProfil size={44} />
          </Pressable>
        </View>
      </View>

      <View style={styles.greetingWrap}>
        <Text style={styles.welcome}>Halo, {namaDepan(user.nama) || "Petugas"}</Text>
        <View style={styles.companyTag}>
          <Text style={styles.companyTagText}>{user.perusahaan}</Text>
        </View>
      </View>

      {toko ? (
        <View style={[styles.tokoCard, !toko.bukaHariIni && styles.tokoClosed]}>
          <View style={{ flex: 1 }}>
            <View style={styles.tokoHead}>
              <View
                style={[
                  styles.dot,
                  { backgroundColor: toko.bukaHariIni ? colors.successDot : colors.dangerSolid },
                ]}
              />
              <Text style={[styles.tokoTitle, !toko.bukaHariIni && { color: colors.danger }]}>
                {toko.bukaHariIni ? "Toko Buka" : "Toko Sedang Tutup"}
              </Text>
            </View>
            <Text style={styles.tokoSub} numberOfLines={2}>
              {toko.alasanHariIni}
            </Text>
            {!izin.kelolaBarang && !toko.bukaHariIni ? (
              <Text style={styles.tokoHint}>
                Barang keluar dinonaktifkan; barang masuk &amp; opname tetap aktif.
              </Text>
            ) : null}
          </View>
          {izin.kelolaBarang ? (
            <View style={styles.tokoActions}>
              <Pressable
                style={[
                  styles.tokoActionBtn,
                  toko.bukaHariIni ? styles.tokoBtnDanger : styles.tokoBtnSuccess,
                ]}
                onPress={toggleToko}
                disabled={sibukToko}
                accessibilityRole="button"
                accessibilityLabel={toko.bukaHariIni ? "Tutup toko hari ini" : "Buka toko hari ini"}
              >
                <Text
                  style={[
                    styles.tokoBtnText,
                    { color: toko.bukaHariIni ? colors.danger : colors.success },
                  ]}
                >
                  {toko.bukaHariIni ? "Tutup" : "Buka"}
                </Text>
              </Pressable>
              <Pressable
                style={styles.tokoJadwalBtn}
                onPress={() => router.push("/operasional-toko" as any)}
                accessibilityRole="button"
                accessibilityLabel="Atur Jadwal Toko"
              >
                <Text style={styles.tokoJadwalText}>Jadwal</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.strip, kritisCount > 0 ? styles.stripWarn : styles.stripNormal]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.stripTitle, { color: kritisCount > 0 ? colors.warning : colors.primaryText }]}>
            {kritisCount > 0
              ? `${kritisCount} barang di bawah stok minimum`
              : "Semua stok di atas batas minimum"}
          </Text>
          <Text
            style={[styles.stripSub, { color: kritisCount > 0 ? colors.warningSub : colors.text }]}
            numberOfLines={1}
          >
            Aktivitas terbaru: {liveText}
          </Text>
        </View>
        <Pressable
          onPress={() => router.push((kritisCount > 0 ? "/rekomendasi" : "/riwayat") as any)}
          accessibilityRole="button"
          accessibilityLabel={kritisCount > 0 ? "Cek Rekomendasi Restock" : "Lihat Riwayat Stok"}
          style={[
            styles.stripBtn,
            { borderColor: kritisCount > 0 ? colors.warning : colors.primary },
          ]}
        >
          <Text
            style={[
              styles.stripBtnText,
              { color: kritisCount > 0 ? colors.warning : colors.primary },
            ]}
          >
            {kritisCount > 0 ? "Cek" : "Riwayat"}
          </Text>
        </Pressable>
      </View>

      <Text style={styles.section}>Tugas Harian Utama</Text>
      <View style={styles.primaryRow}>
        <Pressable
          style={({ pressed }) => [styles.primaryCardMain, pressed && { opacity: 0.85 }]}
          onPress={() => router.push("/transaksi" as any)}
          accessibilityRole="button"
        >
          <View style={styles.primaryIconSolid}>
            <Ionicons name="swap-vertical" size={20} color={colors.white} />
          </View>
          <View>
            <Text style={styles.primaryCardTitle}>Catat Transaksi</Text>
            <Text style={styles.primaryCardSub}>Masuk &amp; keluar stok</Text>
          </View>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.primaryCardAlt, pressed && { opacity: 0.85 }]}
          onPress={() => router.push("/opname" as any)}
          accessibilityRole="button"
        >
          <View style={styles.primaryIconSoft}>
            <Ionicons name="clipboard-outline" size={20} color={colors.primary} />
          </View>
          <View>
            <Text style={styles.primaryCardTitle}>Stock Opname</Text>
            <Text style={styles.primaryCardSubAlt}>
              {terisiDraft > 0 ? `Draf ${terisiDraft}/${items.length} barang` : "Cocokkan fisik rak"}
            </Text>
          </View>
        </Pressable>
      </View>

      <Text style={styles.section}>Direktori Inventaris &amp; AI</Text>
      <View style={styles.dirGrid}>
        {secondaryMenus.map((m) => (
          <Pressable
            key={m.href}
            style={({ pressed }) => [styles.dirCard, pressed && { opacity: 0.85 }]}
            onPress={() => router.push(m.href as any)}
            accessibilityRole="button"
          >
            <Ionicons name={m.icon} size={20} color={colors.primary} />
            <Text style={styles.dirLabel}>{m.label}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 28, gap: 12 },
  topBrandBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandName: {
    fontFamily: fonts.bold,
    fontSize: 17,
    letterSpacing: 0.4,
    color: colors.text,
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  bellBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: colors.dangerSolid,
    borderWidth: 1.5,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  bellBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    color: colors.white,
  },
  greetingWrap: {
    gap: 4,
  },
  welcome: {
    fontFamily: fonts.bold,
    fontSize: 25,
    lineHeight: 30,
    color: colors.text,
  },
  companyTag: {
    alignSelf: "flex-start",
    backgroundColor: colors.slateBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xs,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  companyTagText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.4,
  },
  tokoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    ...shadow,
  },
  tokoClosed: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerSolid,
  },
  tokoHead: { flexDirection: "row", alignItems: "center", gap: 7 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  tokoTitle: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text },
  tokoSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  tokoHint: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.danger, marginTop: 4 },
  tokoActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  tokoActionBtn: {
    minHeight: 44,
    minWidth: 56,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  tokoBtnDanger: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  tokoBtnSuccess: {
    backgroundColor: colors.successBg,
    borderWidth: 1,
    borderColor: colors.successBorder,
  },
  tokoBtnText: { fontFamily: fonts.bold, fontSize: 12.5 },
  tokoJadwalBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  tokoJadwalText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.primary },
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 12,
  },
  stripWarn: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warningBorder,
  },
  stripNormal: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
  },
  stripTitle: { fontFamily: fonts.bold, fontSize: 13 },
  stripSub: { fontFamily: fonts.medium, fontSize: 11.5, marginTop: 2, fontVariant: ["tabular-nums"] },
  stripBtn: {
    minHeight: 44,
    minWidth: 54,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  stripBtnText: { fontFamily: fonts.bold, fontSize: 12.5 },
  section: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.text,
    marginTop: 4,
    marginBottom: -2,
  },
  primaryRow: {
    flexDirection: "row",
    gap: 10,
  },
  primaryCardMain: {
    flex: 1,
    minHeight: 100,
    backgroundColor: colors.primarySoft,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radius.md,
    padding: 12,
    justifyContent: "space-between",
  },
  primaryCardAlt: {
    flex: 1,
    minHeight: 100,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: 12,
    justifyContent: "space-between",
  },
  primaryIconSolid: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryIconSoft: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryCardTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.text,
    marginTop: 8,
  },
  primaryCardSub: {
    fontFamily: fonts.semibold,
    fontSize: 11.5,
    color: colors.primaryText,
    marginTop: 1,
  },
  primaryCardSubAlt: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: colors.textMuted,
    marginTop: 1,
  },
  dirGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  dirCard: {
    width: "48.5%",
    minHeight: 58,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  dirLabel: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.text,
  },
});
