import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "../constants/theme";
import { MesinPrediksi } from "../services/api";

type Props = {
  nilai: MesinPrediksi;
  onChange: (mesin: MesinPrediksi) => void;
  agSiap: boolean;
  memuat?: boolean;
};

export default function MesinSwitch({ nilai, onChange, agSiap, memuat = false }: Props) {
  const opsi: { key: MesinPrediksi; label: string; icon: "hardware-chip-outline" | "stats-chart-outline"; disabled: boolean }[] = [
    { key: "autogluon", label: "AutoGluon", icon: "hardware-chip-outline", disabled: !agSiap },
    { key: "statistik", label: "Statistik", icon: "stats-chart-outline", disabled: false },
  ];

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {opsi.map((o) => {
          const aktif = nilai === o.key;
          return (
            <Pressable
              key={o.key}
              disabled={o.disabled}
              onPress={() => {
                if (!o.disabled && !aktif) onChange(o.key);
              }}
              accessibilityRole="button"
              accessibilityLabel={
                o.disabled ? `${o.label}, belum dilatih` : `Gunakan mesin prediksi ${o.label}`
              }
              accessibilityState={{ selected: aktif, disabled: o.disabled }}
              style={({ pressed }) => [
                styles.seg,
                aktif && styles.segOn,
                o.disabled && styles.segDisabled,
                pressed && !o.disabled && !aktif && { opacity: 0.8 },
              ]}
            >
              {aktif && memuat ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Ionicons
                  name={o.icon}
                  size={16}
                  color={aktif ? colors.white : o.disabled ? colors.textMuted : colors.text}
                />
              )}
              <Text
                style={[
                  styles.label,
                  aktif && styles.labelOn,
                  o.disabled && styles.labelDisabled,
                ]}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!agSiap ? (
        <Text style={styles.hint}>Latih model AutoGluon terlebih dahulu untuk membandingkan kedua mesin.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  row: {
    flexDirection: "row",
    backgroundColor: colors.inputBg,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    padding: 3,
    gap: 4,
  },
  seg: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.tag,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  segOn: {
    backgroundColor: colors.primary,
  },
  segDisabled: {
    opacity: 0.5,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.text,
  },
  labelOn: {
    color: colors.white,
  },
  labelDisabled: {
    color: colors.textMuted,
  },
  hint: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: colors.textMuted,
    lineHeight: 16,
  },
});
