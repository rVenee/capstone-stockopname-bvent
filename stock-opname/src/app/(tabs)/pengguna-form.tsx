import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import Card from "../../components/Card";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import { colors, fonts, radius } from "../../constants/theme";
import { useNotif } from "../../data/NotifContext";
import { labelPeran, Peran, useUser } from "../../data/UserContext";
import { penggunaApi } from "../../services/penggunaApi";

export default function PenggunaForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { user } = useUser();
  const { tampilNotif } = useNotif();
  const editing = !!id;

  // Leader boleh membuat semua peran, Admin hanya Staff
  const opsiPeran: Peran[] = user.peran === "leader" ? ["staff", "admin", "leader"] : ["staff"];

  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [telepon, setTelepon] = useState("");
  const [password, setPassword] = useState("");
  const [peran, setPeran] = useState<Peran>("staff");
  const [aktif, setAktif] = useState(true);
  const [memuat, setMemuat] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setPassword("");
      if (!id) {
        setNama("");
        setEmail("");
        setTelepon("");
        setPeran("staff");
        setAktif(true);
        setMemuat(false);
        return;
      }
      let batal = false;
      setMemuat(true);
      penggunaApi
        .daftar()
        .then((daftar) => {
          const p = daftar.find((x) => x.id === id);
          if (batal || !p) return;
          setNama(p.nama);
          setEmail(p.email);
          setTelepon(p.telepon);
          setPeran(p.peran);
          setAktif(p.aktif);
        })
        .catch((e) => Alert.alert("Gagal memuat", e?.message ?? "Terjadi kesalahan."))
        .finally(() => {
          if (!batal) setMemuat(false);
        });
      return () => {
        batal = true;
      };
    }, [id])
  );

  const simpan = async () => {
    if (menyimpan) return;
    if (!nama.trim()) {
      Alert.alert("Data belum lengkap", "Nama lengkap wajib diisi.");
      return;
    }
    if (!email.includes("@")) {
      Alert.alert("Email tidak valid", "Periksa kembali alamat email.");
      return;
    }
    if (!editing && password.length < 6) {
      Alert.alert("Kata sandi terlalu pendek", "Kata sandi minimal 6 karakter.");
      return;
    }
    if (editing && password && password.length < 6) {
      Alert.alert("Kata sandi terlalu pendek", "Kata sandi baru minimal 6 karakter.");
      return;
    }
    setMenyimpan(true);
    try {
      if (editing && id) {
        await penggunaApi.ubah(id, {
          nama: nama.trim(),
          email: email.trim(),
          telepon: telepon.trim(),
          peran,
          aktif,
          passwordBaru: password || undefined,
        });
      } else {
        await penggunaApi.tambah({
          nama: nama.trim(),
          email: email.trim(),
          telepon: telepon.trim(),
          password,
          peran,
        });
      }
      tampilNotif({
        judul: editing ? "Pengguna Diperbarui" : "Pengguna Ditambahkan",
        pesan: `${nama.trim()} (${labelPeran(peran)})`,
        varian: "success",
      });
      router.back();
    } catch (e: any) {
      Alert.alert("Gagal menyimpan", e?.message ?? "Terjadi kesalahan.");
    } finally {
      setMenyimpan(false);
    }
  };

  const nonaktifkan = () =>
    Alert.alert(
      "Nonaktifkan akun?",
      `${nama} tidak akan bisa login lagi. Riwayat transaksinya tetap tersimpan.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Nonaktifkan",
          style: "destructive",
          onPress: async () => {
            try {
              await penggunaApi.nonaktifkan(id!);
              tampilNotif({ judul: "Akun Dinonaktifkan", pesan: nama, varian: "info" });
              router.back();
            } catch (e: any) {
              Alert.alert("Gagal", e?.message ?? "Terjadi kesalahan.");
            }
          },
        },
      ]
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title={editing ? "Edit Pengguna" : "Tambah Pengguna"} />
      {memuat ? (
        <ActivityIndicator style={{ marginTop: 60 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>Nama Lengkap</Text>
          <TextInput
            style={styles.input}
            value={nama}
            onChangeText={setNama}
            placeholder="Masukkan nama lengkap"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Email Akun</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="nama@perusahaan.co.id"
            placeholderTextColor={colors.textMuted}
          />

          <View style={styles.two}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Nomor Telepon</Text>
              <TextInput
                style={styles.input}
                value={telepon}
                onChangeText={setTelepon}
                keyboardType="phone-pad"
                placeholder="+62..."
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{editing ? "Sandi Baru (opsional)" : "Kata Sandi"}</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder={editing ? "Min. 6 karakter" : "Min. 6 karakter"}
                placeholderTextColor={colors.textMuted}
              />
            </View>
          </View>

          <Text style={styles.label}>Peran Akses</Text>
          <View style={styles.chips}>
            {opsiPeran.map((p) => {
              const on = p === peran;
              return (
                <Pressable
                  key={p}
                  onPress={() => setPeran(p)}
                  style={[styles.chip, on && styles.chipOn]}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{labelPeran(p)}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.roleInfoBox}>
            <Text style={styles.roleInfoText}>
              {user.peran === "admin"
                ? "Admin hanya dapat mengelola akun Staff."
                : "Leader: semua hak akses. Admin: kelola data dan akun Staff. Staff: mencatat transaksi dan menghitung opname."}
            </Text>
          </View>

          {editing ? (
            <Card style={styles.switchCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>Akun Aktif</Text>
                <Text style={styles.switchHint}>Akun nonaktif tidak dapat masuk aplikasi.</Text>
              </View>
              <Switch
                value={aktif}
                onValueChange={setAktif}
                trackColor={{ true: colors.primary, false: colors.border }}
                thumbColor={colors.white}
              />
            </Card>
          ) : null}

          <View style={{ gap: 10, marginTop: 20 }}>
            <PrimaryButton
              label={editing ? "Simpan Perubahan" : "Tambah Pengguna"}
              onPress={simpan}
              loading={menyimpan}
            />
            {editing && aktif ? (
              <PrimaryButton label="Nonaktifkan Akun" variant="dangerSoft" onPress={nonaktifkan} />
            ) : null}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 40 },
  label: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text, marginTop: 14, marginBottom: 6 },
  input: {
    minHeight: 48,
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.text,
    backgroundColor: colors.inputBg,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    paddingHorizontal: 13,
    fontVariant: ["tabular-nums"],
  },
  two: { flexDirection: "row", gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flex: 1,
    minWidth: 84,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: fonts.bold, fontSize: 13, color: colors.text },
  chipTextOn: { color: colors.white },
  roleInfoBox: {
    marginTop: 10,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.sm,
    padding: 10,
  },
  roleInfoText: { fontFamily: fonts.medium, fontSize: 12, color: colors.primaryText, lineHeight: 17 },
  switchCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
  },
  switchLabel: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  switchHint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 1 },
});
