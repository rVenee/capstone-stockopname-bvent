import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import AvatarProfil from "../../components/AvatarProfil";
import Card from "../../components/Card";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import { colors, fonts, radius } from "../../constants/theme";
import { useNotif } from "../../data/NotifContext";
import { useUser } from "../../data/UserContext";
import { pilihFoto, SumberFoto } from "../../services/foto";
import { hapusFotoProfil, unggahFotoProfil, useFotoProfil } from "../../services/fotoProfil";

export default function ProfileEdit() {
  const { user, simpanProfil } = useUser();
  const { tampilNotif } = useNotif();
  const { nama: fotoNama } = useFotoProfil();
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [telepon, setTelepon] = useState("");
  const [passBaru, setPassBaru] = useState("");
  const [tampilSandi, setTampilSandi] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [fotoSibuk, setFotoSibuk] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setNama(user.nama);
      setEmail(user.email);
      setTelepon(user.telepon);
      setPassBaru("");
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );

  const ambilFoto = async (sumber: SumberFoto) => {
    if (fotoSibuk) return;
    try {
      const uri = await pilihFoto(sumber);
      if (!uri) return;
      setFotoSibuk(true);
      await unggahFotoProfil(uri);
      tampilNotif({ judul: "Foto Profil Diperbarui", varian: "success" });
    } catch (e: any) {
      Alert.alert("Foto profil", e?.message ?? "Tidak dapat memproses foto.");
    } finally {
      setFotoSibuk(false);
    }
  };

  const hapusFoto = () =>
    Alert.alert("Hapus foto profil?", "Foto profilmu akan dihapus.", [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          setFotoSibuk(true);
          try {
            await hapusFotoProfil();
            tampilNotif({ judul: "Foto Profil Dihapus", varian: "info" });
          } catch (e: any) {
            Alert.alert("Gagal", e?.message ?? "Terjadi kesalahan.");
          } finally {
            setFotoSibuk(false);
          }
        },
      },
    ]);

  const simpan = async () => {
    if (menyimpan) return;
    if (!nama.trim()) {
      Alert.alert("Data belum lengkap", "Nama lengkap tidak boleh kosong.");
      return;
    }
    if (!email.includes("@")) {
      Alert.alert("Email tidak valid", "Periksa kembali alamat email.");
      return;
    }
    if (passBaru && passBaru.length < 6) {
      Alert.alert("Kata sandi terlalu pendek", "Kata sandi baru minimal 6 karakter.");
      return;
    }
    setMenyimpan(true);
    try {
      await simpanProfil({
        nama: nama.trim(),
        email: email.trim(),
        telepon: telepon.trim(),
        passwordBaru: passBaru || undefined,
      });
      tampilNotif({ judul: "Profil Diperbarui", pesan: "Perubahan akun berhasil disimpan.", varian: "success" });
      router.back();
    } catch (e: any) {
      Alert.alert("Gagal menyimpan", e?.message ?? "Terjadi kesalahan.");
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Ubah Profil" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Card style={styles.fotoCard}>
          <View style={styles.fotoRow}>
            <View>
              <AvatarProfil size={64} bordered />
              {fotoSibuk ? (
                <View style={styles.overlay}>
                  <ActivityIndicator color={colors.white} />
                </View>
              ) : null}
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <View style={styles.fotoBtnsRow}>
                <Pressable style={styles.camBtn} onPress={() => ambilFoto("kamera")} disabled={fotoSibuk}>
                  <Ionicons name="camera-outline" size={16} color={colors.white} />
                  <Text style={styles.camText}>Kamera</Text>
                </Pressable>
                <Pressable style={styles.galBtn} onPress={() => ambilFoto("galeri")} disabled={fotoSibuk}>
                  <Ionicons name="images-outline" size={16} color={colors.primary} />
                  <Text style={styles.galText}>Galeri</Text>
                </Pressable>
              </View>
              {fotoNama ? (
                <Pressable style={styles.delFotoBtn} onPress={hapusFoto} disabled={fotoSibuk}>
                  <Ionicons name="trash-outline" size={15} color={colors.danger} />
                  <Text style={styles.delFotoText}>Hapus Foto Profil</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </Card>

        <Text style={styles.label}>Nama Lengkap</Text>
        <TextInput style={styles.input} value={nama} onChangeText={setNama} placeholder="Masukkan nama lengkap" placeholderTextColor={colors.textMuted} />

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

        <Text style={styles.label}>Nomor Telepon</Text>
        <TextInput
          style={styles.input}
          value={telepon}
          onChangeText={setTelepon}
          keyboardType="phone-pad"
          placeholder="+62..."
          placeholderTextColor={colors.textMuted}
        />

        <Text style={styles.label}>Kata Sandi Baru (opsional)</Text>
        <View style={styles.passRow}>
          <TextInput
            style={styles.passInput}
            value={passBaru}
            onChangeText={setPassBaru}
            secureTextEntry={!tampilSandi}
            placeholder="Kosongkan jika tidak diganti"
            placeholderTextColor={colors.textMuted}
          />
          <Pressable
            onPress={() => setTampilSandi((v) => !v)}
            style={styles.eyeBtn}
            accessibilityLabel={tampilSandi ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
          >
            <Ionicons name={tampilSandi ? "eye-off-outline" : "eye-outline"} size={20} color={colors.textMuted} />
          </Pressable>
        </View>

        <View style={{ marginTop: 22 }}>
          <PrimaryButton label="Simpan Perubahan" onPress={simpan} loading={menyimpan} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 40 },
  fotoCard: { padding: 12 },
  fotoRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 32,
    backgroundColor: "rgba(15,23,42,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  fotoBtnsRow: { flexDirection: "row", gap: 8 },
  camBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
  },
  camText: { fontFamily: fonts.bold, fontSize: 13, color: colors.white },
  galBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  galText: { fontFamily: fonts.bold, fontSize: 13, color: colors.primary },
  delFotoBtn: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  delFotoText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.danger },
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
    paddingHorizontal: 14,
    fontVariant: ["tabular-nums"],
  },
  passRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    backgroundColor: colors.inputBg,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    paddingLeft: 14,
    paddingRight: 4,
  },
  passInput: { flex: 1, fontFamily: fonts.regular, fontSize: 14.5, color: colors.text, paddingVertical: 10 },
  eyeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
