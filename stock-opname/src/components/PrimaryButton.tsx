import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { colors, fonts, radius } from "../constants/theme";

type Variant = "filled" | "outline" | "danger" | "dangerSoft";

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
};

export default function PrimaryButton({
  label,
  onPress,
  variant = "filled",
  loading = false,
  disabled = false,
}: Props) {
  const mati = loading || disabled;

  const boxStyle =
    variant === "filled"
      ? styles.filled
      : variant === "danger"
        ? styles.danger
        : variant === "dangerSoft"
          ? styles.dangerSoft
          : styles.outline;

  const textColor =
    variant === "filled" || variant === "danger"
      ? colors.white
      : variant === "dangerSoft"
        ? colors.danger
        : colors.primary;

  return (
    <Pressable
      onPress={mati ? undefined : onPress}
      disabled={mati}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: mati, busy: loading }}
      style={({ pressed }) => [
        styles.btn,
        boxStyle,
        mati && styles.disabled,
        !mati && pressed && { opacity: 0.86 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text style={[styles.text, { color: textColor }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  filled: {
    backgroundColor: colors.primary,
  },
  outline: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  danger: {
    backgroundColor: colors.dangerSolid,
  },
  dangerSoft: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  disabled: {
    opacity: 0.55,
  },
  text: {
    fontFamily: fonts.bold,
    fontSize: 15,
  },
});
