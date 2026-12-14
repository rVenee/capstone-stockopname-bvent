import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts, radius, shadow } from "../constants/theme";
import { useNotif, VarianNotif } from "../data/NotifContext";

const tema: Record<VarianNotif, { bg: string; border: string; fg: string; icon: any }> = {
  success: { bg: colors.successBg, border: colors.successDot, fg: colors.success, icon: "checkmark-circle" },
  warning: { bg: colors.warningBg, border: colors.warning, fg: colors.warning, icon: "alert-circle" },
  danger: { bg: colors.dangerBg, border: colors.dangerSolid, fg: colors.danger, icon: "shield-outline" },
  info: { bg: colors.primarySoft, border: colors.primary, fg: colors.primaryText, icon: "information-circle" },
};

export default function NotifBar() {
  const { toast, tutupToast } = useNotif();
  const insets = useSafeAreaInsets();
  if (!toast) return null;

  const t = tema[toast.varian];

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 8 }]}>
      <View
        accessibilityRole="alert"
        style={[styles.bar, { backgroundColor: t.bg, borderColor: t.border }]}
      >
        <Ionicons name={t.icon} size={20} color={t.fg} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.judul, { color: t.fg }]} numberOfLines={1}>
            {toast.judul}
          </Text>
          {toast.pesan ? (
            <Text style={[styles.pesan, { color: t.fg }]} numberOfLines={2}>
              {toast.pesan}
            </Text>
          ) : null}
        </View>
        {toast.aksiLabel && toast.onAksi ? (
          <Pressable
            onPress={() => {
              const fn = toast.onAksi;
              tutupToast();
              fn?.();
            }}
            style={[styles.aksiBtn, { borderColor: t.border }]}
            hitSlop={4}
          >
            <Text style={[styles.aksiText, { color: t.fg }]}>{toast.aksiLabel}</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={tutupToast}
          style={styles.tutupBtn}
          accessibilityLabel="Tutup notifikasi"
          hitSlop={6}
        >
          <Ionicons name="close" size={18} color={t.fg} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 14,
    right: 14,
    zIndex: 200,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 10,
    ...shadow,
  },
  judul: {
    fontFamily: fonts.bold,
    fontSize: 13,
    lineHeight: 17,
  },
  pesan: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 1,
  },
  aksiBtn: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: radius.tag,
    borderWidth: 1,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  aksiText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
  },
  tutupBtn: {
    minWidth: 38,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.tag,
  },
});
