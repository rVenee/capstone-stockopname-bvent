import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import AvatarProfil from "../../components/AvatarProfil";
import Card from "../../components/Card";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useNotif } from "../../data/NotifContext";
import { labelPeran, useUser } from "../../data/UserContext";

const varianPeran = { leader: "info", admin: "warning", staff: "success" } as const;

export default function Profile() {
  const { user, izin, logout } = useUser();
  const { toko } = useBarang();
  const { jumlahBelumDibaca } = useNotif();

  const keluar = () =>
    Alert.alert("Keluar Akun", "Yakin ingin keluar dari akun ini?", [
      { text: "Batal", style: "cancel" },
      {
        text: "Keluar",
        style: "destructive",
        onPress: () => {
          logout();
          router.replace("/login");
        },
      },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="Profil Akun"
        showBack={false}
        right={
          <Pressable
            onPress={() => router.push("/profile-edit" as any)}
            accessibilityRole="button"
            style={styles.editBtn}
          >
            <Text style={styles.editBtnText}>Edit Profil</Text>
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={styles.body}>
        <Card style={styles.profileCard}>
          <AvatarProfil size={64} bordered />
          <Text style={styles.nama}>{user.nama}</Text>
          <View style={styles.badges}>
            {user.peran ? (
              <StatusBadge label={labelPeran(user.peran)} variant={varianPeran[user.peran]} />
            ) : null}
            <View style={styles.binTag}>
              <Text style={styles.binTagText}>{user.perusahaan}</Text>
            </View>
          </View>
          <View style={styles.contactRow}>
            <Text style={styles.contactText} numberOfLines={1}>
              {user.email}
            </Text>
            <Text style={styles.contactTextNum}>{user.telepon || "-"}</Text>
          </View>
        </Card>

        <View style={styles.menuGroup}>
          <Pressable style={styles.menuRow} onPress={() => router.push("/notifikasi" as any)}>
            <View style={styles.menuIcon}>
              <Ionicons name="notifications-outline" size={20} color={colors.primaryText} />
            </View>
            <Text style={styles.menuText}>Pusat Notifikasi</Text>
            {jumlahBelumDibaca > 0 ? (
              <StatusBadge label={`${jumlahBelumDibaca} baru`} variant="danger" />
            ) : null}
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <Pressable style={styles.menuRow} onPress={() => router.push("/operasional-toko" as any)}>
            <View style={styles.menuIcon}>
              <Ionicons name="storefront-outline" size={20} color={colors.primaryText} />
            </View>
            <Text style={styles.menuText}>Status &amp; Jadwal Toko</Text>
            {toko ? (
              <StatusBadge
                label={toko.bukaHariIni ? "Buka" : "Tutup"}
                variant={toko.bukaHariIni ? "success" : "danger"}
              />
            ) : null}
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <Pressable style={styles.menuRow} onPress={() => router.push("/kelola-data" as any)}>
            <View style={styles.menuIcon}>
              <Ionicons name="swap-horizontal-outline" size={20} color={colors.primaryText} />
            </View>
            <Text style={styles.menuText}>Impor &amp; Ekspor Data</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          {izin.kelolaPengguna ? (
            <Pressable style={styles.menuRow} onPress={() => router.push("/pengguna" as any)}>
              <View style={styles.menuIcon}>
                <Ionicons name="people-outline" size={20} color={colors.primaryText} />
              </View>
              <Text style={styles.menuText}>Manajemen Pengguna</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}

          {izin.resetData ? (
            <Pressable style={[styles.menuRow, styles.menuDanger]} onPress={() => router.push("/reset-data" as any)}>
              <View style={styles.menuIconDanger}>
                <Ionicons name="trash-outline" size={19} color={colors.danger} />
              </View>
              <Text style={[styles.menuText, { color: colors.danger }]}>Reset Data Perusahaan</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.danger} />
            </Pressable>
          ) : null}
        </View>

        <Pressable style={styles.logoutBtn} onPress={keluar} accessibilityRole="button">
          <Text style={styles.logoutText}>Keluar Akun</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  editBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  editBtnText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.primary },
  body: { padding: 16, paddingBottom: 40, gap: 14 },
  profileCard: { alignItems: "center", padding: 16 },
  nama: { fontFamily: fonts.bold, fontSize: 18, color: colors.text, marginTop: 10, textAlign: "center" },
  badges: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap", justifyContent: "center" },
  binTag: {
    backgroundColor: colors.slateBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xs,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  binTagText: { fontFamily: fonts.bold, fontSize: 11, color: colors.textMuted },
  contactRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 12,
    paddingTop: 10,
    gap: 10,
  },
  contactText: { flex: 1, fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted },
  contactTextNum: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, fontVariant: ["tabular-nums"] },
  menuGroup: { gap: 9 },
  menuRow: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  menuDanger: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerBorder,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  menuIconDanger: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  menuText: { flex: 1, fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  logoutBtn: {
    minHeight: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  logoutText: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.danger },
});
