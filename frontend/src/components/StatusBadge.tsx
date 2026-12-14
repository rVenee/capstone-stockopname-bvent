import { StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "../constants/theme";

type Variant = "danger" | "warning" | "success" | "info" | "neutral";

const map: Record<Variant, { bg: string; fg: string; border?: string }> = {
  danger: { bg: colors.dangerBg, fg: colors.danger },
  warning: { bg: colors.warningBg, fg: colors.warning },
  success: { bg: colors.successBg, fg: colors.success },
  info: { bg: colors.primarySoft, fg: colors.primaryText, border: colors.primaryBorder },
  neutral: { bg: colors.slateBg, fg: colors.slateText, border: colors.border },
};

export default function StatusBadge({ label, variant }: { label: string; variant: Variant }) {
  const c = map[variant];
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: c.bg },
        c.border ? { borderWidth: 1, borderColor: c.border } : null,
      ]}
    >
      <Text style={[styles.text, { color: c.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.tag,
  },
  text: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
  },
});
