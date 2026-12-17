import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "../constants/theme";

export const PER_PAGE = 10;

export function paginate<T>(data: T[], page: number, perPage = PER_PAGE) {
  const totalPages = Math.max(1, Math.ceil(data.length / perPage));
  const current = Math.min(Math.max(1, page), totalPages);
  return {
    items: data.slice((current - 1) * perPage, current * perPage),
    current,
    totalPages,
  };
}

function daftarNomor(current: number, total: number): (number | "...")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, current - 1, current, current + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: (number | "...")[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push("...");
    out.push(n);
  });
  return out;
}

type Props = { current: number; total: number; onChange: (p: number) => void };

export default function Pagination({ current, total, onChange }: Props) {
  if (total <= 1) return null;
  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onChange(current - 1)}
        disabled={current === 1}
        accessibilityRole="button"
        accessibilityLabel="Halaman sebelumnya"
        style={[styles.btn, current === 1 && styles.btnDisabled]}
        hitSlop={4}
      >
        <Ionicons name="chevron-back" size={18} color={colors.text} />
      </Pressable>

      {daftarNomor(current, total).map((n, i) =>
        n === "..." ? (
          <Text key={`d${i}`} style={styles.dots}>
            ...
          </Text>
        ) : (
          <Pressable
            key={n}
            onPress={() => onChange(n)}
            accessibilityRole="button"
            accessibilityLabel={`Halaman ${n}`}
            style={[styles.btn, n === current && styles.active]}
          >
            <Text style={[styles.text, n === current && styles.textActive]}>
              {String(n).padStart(2, "0")}
            </Text>
          </Pressable>
        )
      )}

      <Pressable
        onPress={() => onChange(current + 1)}
        disabled={current === total}
        accessibilityRole="button"
        accessibilityLabel="Halaman berikutnya"
        style={[styles.btn, current === total && styles.btnDisabled]}
        hitSlop={4}
      >
        <Ionicons name="chevron-forward" size={18} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 14,
    flexWrap: "wrap",
  },
  btn: {
    minWidth: 44,
    height: 44,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    paddingHorizontal: 8,
  },
  btnDisabled: {
    opacity: 0.4,
  },
  active: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  text: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  textActive: {
    color: colors.white,
  },
  dots: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textMuted,
    paddingHorizontal: 4,
  },
});
