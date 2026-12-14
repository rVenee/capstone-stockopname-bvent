import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import PrimaryButton from "../components/PrimaryButton";
import VentLogo from "../components/VentLogo";
import { colors, fonts, radius } from "../constants/theme";
import { useUser } from "../data/UserContext";

export default function Login() {
  const insets = useSafeAreaInsets();
  const { login } = useUser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tampilSandi, setTampilSandi] = useState(false);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  const masuk = async () => {
    if (memuat) return;
    setGalat(null);
    if (!email.trim() || !password) {
      setGalat("Email akun dan kata sandi wajib diisi.");
      return;
    }
    if (!email.includes("@")) {
      setGalat("Format email belum valid. Periksa kembali alamat email Anda.");
      return;
    }
    setMemuat(true);
    try {
      await login(email, password);
      router.replace("/");
    } catch (e: any) {
      setGalat(e?.message ?? "Email atau kata sandi salah.");
    } finally {
      setMemuat(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar style="light" />
      <View style={[styles.hero, { paddingTop: insets.top + 16 }]}>
        <VentLogo size={54} />
        <Text style={styles.logoText}>B Vent</Text>
        <Text style={styles.heroSub}>Manajemen Inventaris &amp; Stock Opname</Text>
      </View>

      <ScrollView
        style={styles.sheet}
        contentContainerStyle={[styles.sheetContent, { paddingBottom: Math.max(insets.bottom, 24) }]}
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <Text style={styles.title}>Masuk ke Akun</Text>
          <Text style={styles.subtitle}>Gunakan email dan kata sandi terdaftar</Text>

          {galat ? (
            <View accessibilityRole="alert" style={styles.errBox}>
              <Ionicons name="alert-circle" size={18} color={colors.danger} />
              <Text style={styles.errText}>{galat}</Text>
            </View>
          ) : null}

          <Text style={styles.label}>Email Akun</Text>
          <TextInput
            style={styles.input}
            placeholder="nama@perusahaan.co.id"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              if (galat) setGalat(null);
            }}
          />

          <Text style={styles.label}>Kata Sandi</Text>
          <View style={styles.passRow}>
            <TextInput
              style={styles.passInput}
              placeholder="Masukkan kata sandi"
              placeholderTextColor={colors.textMuted}
              secureTextEntry={!tampilSandi}
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                if (galat) setGalat(null);
              }}
              returnKeyType="go"
              onSubmitEditing={masuk}
            />
            <Pressable
              onPress={() => setTampilSandi((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={tampilSandi ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              style={styles.eyeBtn}
              hitSlop={6}
            >
              <Ionicons name={tampilSandi ? "eye-off-outline" : "eye-outline"} size={20} color={colors.textMuted} />
            </Pressable>
          </View>

          <PrimaryButton label="Masuk ke Ruang Kerja" onPress={masuk} loading={memuat} />
        </View>

        <Text style={styles.helpText}>Kendala akses? Hubungi Leader atau Admin toko Anda.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navy },
  hero: {
    height: 220,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 16,
  },
  logoText: {
    color: colors.white,
    fontFamily: fonts.bold,
    fontSize: 30,
    letterSpacing: 0.8,
    marginTop: 10,
  },
  heroSub: {
    color: colors.primaryLight,
    fontFamily: fonts.medium,
    fontSize: 13,
    marginTop: 2,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  sheetContent: {
    flexGrow: 1,
    justifyContent: "space-between",
    padding: 24,
    paddingTop: 26,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 22,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 13.5,
    color: colors.textMuted,
    marginTop: 3,
    marginBottom: 18,
  },
  errBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerSolid,
    borderRadius: radius.sm,
    padding: 12,
    marginBottom: 14,
  },
  errText: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    color: colors.danger,
    lineHeight: 18,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.text,
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  passRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingLeft: 14,
    paddingRight: 4,
    marginBottom: 22,
  },
  passInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
    paddingVertical: 10,
  },
  eyeBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  helpText: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: 24,
  },
});
