import { useEffect, useState } from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router, usePathname } from "expo-router";
import { colors, fonts, radius, shadow } from "../constants/theme";

const items = [
  { name: "home", label: "Home", icon: "home-outline", iconActive: "home" },
  { name: "scan", label: "Scan", icon: "scan-outline", iconActive: "scan" },
  { name: "profile", label: "Profil", icon: "person-outline", iconActive: "person" },
] as const;

// Menentukan tab yang menyala dari alamat layar saat ini. Layar menu (barang, tren, notifikasi, dst.)
// dianggap bagian dari tab Home; layar pengguna, operasional toko, dan impor/ekspor bagian dari tab Profil.
function tabAktif(pathname: string): "home" | "scan" | "profile" {
  if (pathname.startsWith("/scan")) return "scan";
  if (
    ["/profile", "/pengguna", "/kelola-data", "/impor", "/reset-data", "/operasional-toko"].some((p) =>
      pathname.startsWith(p)
    )
  ) {
    return "profile";
  }
  return "home";
}

// Props dari Tabs sengaja diabaikan: di Expo Router 58 bentuknya berubah,
// jadi navigasi memakai `router` yang stabil.
export default function BottomNav(_props: any) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [keyboardTampil, setKeyboardTampil] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardTampil(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardTampil(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (keyboardTampil) return null;

  const active = tabAktif(pathname);

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={styles.bar}>
        {items.map((it) => {
          const focused = active === it.name;
          if (it.name === "scan") {
            return (
              <View key={it.name} style={styles.scanWrap}>
                <Pressable
                  onPress={() => router.dismissTo("/scan" as any)}
                  accessibilityRole="button"
                  accessibilityLabel="Pindai Barcode"
                  style={({ pressed }) => [
                    styles.scanFab,
                    focused && styles.scanFabActive,
                    pressed && { opacity: 0.9 },
                  ]}
                  hitSlop={6}
                >
                  <Ionicons name="scan" size={24} color={colors.white} />
                </Pressable>
              </View>
            );
          }
          return (
            <Pressable
              key={it.name}
              onPress={() => router.dismissTo(`/${it.name}` as any)}
              accessibilityRole="button"
              accessibilityLabel={it.label}
              style={({ pressed }) => [styles.item, pressed && { opacity: 0.75 }]}
              hitSlop={8}
            >
              <View style={[styles.activeIndicator, focused && styles.activeIndicatorOn]} />
              <Ionicons
                name={focused ? it.iconActive : it.icon}
                size={21}
                color={focused ? colors.primary : colors.textMuted}
              />
              <Text style={[styles.label, focused && styles.labelOn]}>{it.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  bar: {
    flexDirection: "row",
    height: 54,
    alignItems: "center",
    justifyContent: "space-around",
  },
  item: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 72,
    minHeight: 46,
    gap: 2,
  },
  activeIndicator: {
    width: 22,
    height: 3,
    borderRadius: 2,
    backgroundColor: "transparent",
    marginBottom: 2,
  },
  activeIndicatorOn: {
    backgroundColor: colors.primary,
  },
  label: {
    color: colors.textMuted,
    fontFamily: fonts.semibold,
    fontSize: 11,
  },
  labelOn: {
    color: colors.primary,
    fontFamily: fonts.bold,
  },
  scanWrap: {
    alignItems: "center",
    marginTop: -22,
  },
  scanFab: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.primary,
    borderWidth: 3.5,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    ...shadow,
  },
  scanFabActive: {
    borderColor: colors.primaryBorder,
  },
});
