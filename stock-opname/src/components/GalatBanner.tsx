import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts, radius, shadow } from "../constants/theme";
import { useBarang } from "../data/BarangContext";

export default function GalatBanner() {
  const { galat, memuat, refresh } = useBarang();
  const insets = useSafeAreaInsets();
  if (!galat) return null;

  return (
    <View style={[styles.box, { bottom: Math.max(insets.bottom, 10) + 74 }]}>
      <Ionicons name="warning-outline" size={20} color={colors.danger} />
      <Text style={styles.text}>{galat}</Text>
      <Pressable
        onPress={refresh}
        disabled={memuat}
        accessibilityRole="button"
        accessibilityLabel="Muat Ulang Data"
        style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.coba}>{memuat ? "Memuat..." : "Muat Ulang"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: "absolute",
    left: 14,
    right: 14,
    backgroundColor: colors.dangerBg,
    borderWidth: 1.5,
    borderColor: colors.dangerSolid,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    ...shadow,
  },
  text: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    color: colors.danger,
    lineHeight: 18,
  },
  btn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerSolid,
    alignItems: "center",
    justifyContent: "center",
  },
  coba: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.white,
  },
});
