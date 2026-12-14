import { Redirect } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import VentLogo from "../components/VentLogo";
import { colors, fonts } from "../constants/theme";
import { useBarang } from "../data/BarangContext";
import { useUser } from "../data/UserContext";

export default function Index() {
  const { siap, masuk } = useUser();
  const { dataSiap } = useBarang();
  const insets = useSafeAreaInsets();

  // Tunggu pengecekan sesi dan pemuatan data pertama selesai
  if (!siap || (masuk && !dataSiap)) {
    return (
      <View style={[styles.root, { paddingBottom: Math.max(insets.bottom, 24) }]}>
        <View style={styles.center}>
          <VentLogo size={76} />
          <Text style={styles.brand}>B Vent</Text>
          <Text style={styles.sub}>MANAJEMEN INVENTARIS &amp; STOCK OPNAME</Text>

          <View style={styles.loaderBox}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.loadingText}>Menyiapkan ruang kerja &amp; jadwal toko...</Text>
          </View>
        </View>
        <Text style={styles.footer}>B Vent Mobile</Text>
      </View>
    );
  }

  return <Redirect href={masuk ? "/home" : "/login"} />;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.white,
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: {
    fontFamily: fonts.bold,
    fontSize: 32,
    letterSpacing: 0.8,
    color: colors.text,
    marginTop: 14,
  },
  sub: {
    fontFamily: fonts.bold,
    fontSize: 11,
    letterSpacing: 1.1,
    color: colors.textMuted,
    marginTop: 4,
    textAlign: "center",
  },
  loaderBox: {
    marginTop: 44,
    alignItems: "center",
    gap: 10,
  },
  loadingText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.primary,
    textAlign: "center",
  },
  footer: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textMuted,
  },
});
