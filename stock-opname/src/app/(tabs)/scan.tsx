import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import BarcodeScanner from "../../components/BarcodeScanner";
import Card from "../../components/Card";
import FotoBarang from "../../components/FotoBarang";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useUser } from "../../data/UserContext";
import { Barang, getStatus } from "../../data/barang";
import { cariByKode } from "../../data/kode";

type Hasil = { kode: string; barang?: Barang };

export default function Scan() {
  const { items } = useBarang();
  const { izin } = useUser();
  const [fokus, setFokus] = useState(false);
  const [senter, setSenter] = useState(false);
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const [manual, setManual] = useState("");

  // Kamera hanya menyala saat tab Scan sedang dibuka
  useFocusEffect(
    useCallback(() => {
      setFokus(true);
      return () => {
        setFokus(false);
        setSenter(false);
      };
    }, [])
  );

  const proses = (kode: string) => {
    const k = kode.trim();
    if (!k) return;
    setHasil({ kode: k, barang: cariByKode(items, k) });
  };

  const scanLagi = () => {
    setHasil(null);
    setManual("");
  };

  const b = hasil?.barang;
  const s = b ? getStatus(b) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="Pemindai Barcode"
        subtitle="Arahkan kamera ke barcode barang"
        showBack={false}
        right={
          <Pressable
            onPress={() => setSenter((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={senter ? "Matikan senter" : "Nyalakan senter"}
            style={[styles.torchBtn, senter && styles.torchOn]}
          >
            <Ionicons name={senter ? "flash" : "flash-outline"} size={20} color={colors.white} />
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <BarcodeScanner aktif={fokus && !hasil} senter={senter} onScan={proses} />

        {!hasil ? (
          <>
            <Text style={styles.label}>Atau ketik kode barcode</Text>
            <View style={styles.manualRow}>
              <TextInput
                style={styles.input}
                value={manual}
                onChangeText={setManual}
                keyboardType="numeric"
                placeholder="Contoh: 899276113201"
                placeholderTextColor={colors.textMuted}
                onSubmitEditing={() => proses(manual)}
              />
              <Pressable
                style={styles.cari}
                onPress={() => proses(manual)}
                accessibilityRole="button"
                accessibilityLabel="Cari kode barcode"
              >
                <Ionicons name="search" size={20} color={colors.white} />
              </Pressable>
            </View>
          </>
        ) : b && s ? (
          <Card style={{ marginTop: 14, gap: 14 }}>
            <View style={styles.head}>
              <FotoBarang gambar={b.gambar} nama={b.nama} size={52} />
              <View style={{ flex: 1 }}>
                <Text style={styles.nama}>{b.nama}</Text>
                <View style={styles.binTag}>
                  <Text style={styles.binTagText}>
                    {b.lokasi ? `${b.lokasi} · ` : ""}Stok {b.stok} {b.satuan} · {b.kode}
                  </Text>
                </View>
              </View>
              <StatusBadge label={s.label} variant={s.variant} />
            </View>
            <View style={{ gap: 8 }}>
              <PrimaryButton
                label="Catat Transaksi Barang Ini"
                onPress={() => router.push({ pathname: "/transaksi", params: { id: b.id } } as any)}
              />
              <PrimaryButton
                label="Lihat Detail Barang"
                variant="outline"
                onPress={() => router.push({ pathname: "/barang-detail", params: { id: b.id } } as any)}
              />
              <Pressable onPress={scanLagi} style={styles.lagi}>
                <Text style={styles.lagiText}>Pindai Ulang</Text>
              </Pressable>
            </View>
          </Card>
        ) : (
          <Card style={{ marginTop: 14, gap: 12 }}>
            <Text style={styles.nama}>Barang Belum Terdaftar</Text>
            <Text style={styles.sub}>Kode {hasil.kode} tidak ditemukan di katalog perusahaan.</Text>
            <View style={{ gap: 8 }}>
              {izin.kelolaBarang ? (
                <PrimaryButton
                  label="Tambah Barang Baru"
                  onPress={() => router.push({ pathname: "/barang-form", params: { kode: hasil.kode } } as any)}
                />
              ) : null}
              <Pressable onPress={scanLagi} style={styles.lagi}>
                <Text style={styles.lagiText}>Pindai Ulang</Text>
              </Pressable>
            </View>
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  torchBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  torchOn: {
    backgroundColor: colors.primary,
  },
  body: { padding: 16, paddingBottom: 36 },
  label: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text, marginTop: 18, marginBottom: 6 },
  manualRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: {
    flex: 1,
    minHeight: 48,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    fontVariant: ["tabular-nums"],
  },
  cari: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  nama: { fontFamily: fonts.bold, fontSize: 15.5, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  binTag: {
    alignSelf: "flex-start",
    marginTop: 4,
    backgroundColor: colors.slateBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  binTagText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
  lagi: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  lagiText: { fontFamily: fonts.bold, fontSize: 14, color: colors.primary },
});
