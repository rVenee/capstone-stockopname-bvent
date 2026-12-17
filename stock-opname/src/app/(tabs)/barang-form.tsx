import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import BarcodeScanner from "../../components/BarcodeScanner";
import Card from "../../components/Card";
import FotoBarang from "../../components/FotoBarang";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useNotif } from "../../data/NotifContext";
import { formatTanggal, keTanggalIso } from "../../data/barang";
import { hapusFoto, pilihFoto, SumberFoto, unggahFoto } from "../../services/foto";

const num = (t: string) => Number(t.replace(/\D/g, "")) || 0;

// Pilihan berbentuk chip, dengan opsi "+ Baru" untuk mengetik nilai sendiri
function PilihanTeks({
  opsi,
  nilai,
  onChange,
  placeholder,
}: {
  opsi: string[];
  nilai: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  const [baru, setBaru] = useState(false);
  const daftar = baru || !nilai || opsi.includes(nilai) ? opsi : [...opsi, nilai];
  return (
    <View>
      <View style={styles.chips}>
        {daftar.map((o) => {
          const on = !baru && o === nilai;
          return (
            <Pressable
              key={o}
              onPress={() => {
                setBaru(false);
                onChange(o);
              }}
              accessibilityRole="button"
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{o}</Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => {
            setBaru(true);
            onChange("");
          }}
          accessibilityRole="button"
          style={[styles.chip, baru && styles.chipOn]}
        >
          <Text style={[styles.chipText, baru && styles.chipTextOn]}>+ Baru</Text>
        </Pressable>
      </View>
      {baru ? (
        <TextInput
          style={[styles.input, { marginTop: 8 }]}
          value={nilai}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          autoFocus
        />
      ) : null}
    </View>
  );
}

export default function BarangForm() {
  const { id, kode: kodeParam } = useLocalSearchParams<{ id?: string; kode?: string }>();
  const { getById, tambah, ubah, segarkan, kategori: daftarKategori, satuan: daftarSatuan } = useBarang();
  const { tampilNotif } = useNotif();
  const editing = !!id;

  const [nama, setNama] = useState("");
  const [kode, setKode] = useState("");
  const [kategori, setKategori] = useState("");
  const [lokasi, setLokasi] = useState("");
  const [satuan, setSatuan] = useState("");
  const [stok, setStok] = useState("");
  const [stokMin, setStokMin] = useState("");
  const [harga, setHarga] = useState("");
  const [pemasok, setPemasok] = useState("");
  const [kedaluwarsa, setKedaluwarsa] = useState("");
  const [gambarLama, setGambarLama] = useState<string | null>(null);
  const [fotoLokal, setFotoLokal] = useState<string | null>(null);
  const [hapusFotoLama, setHapusFotoLama] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const b = id ? getById(id) : undefined;
      setNama(b?.nama ?? "");
      setKode(b?.kode ?? kodeParam ?? "");
      setKategori(b?.kategori ?? daftarKategori[0] ?? "Lainnya");
      setLokasi(b?.lokasi ?? "");
      setSatuan(b?.satuan ?? daftarSatuan[0] ?? "pcs");
      setStok(b ? String(b.stok) : "");
      setStokMin(b ? String(b.stokMin) : "");
      setHarga(b ? String(b.harga) : "");
      setPemasok(b?.pemasok ?? "");
      setKedaluwarsa(b?.kedaluwarsa ? formatTanggal(b.kedaluwarsa) : "");
      setGambarLama(b?.gambar ?? null);
      setFotoLokal(null);
      setHapusFotoLama(false);
      setScanOpen(false);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, kodeParam])
  );

  const ambilFoto = async (sumber: SumberFoto) => {
    try {
      const uri = await pilihFoto(sumber);
      if (uri) {
        setFotoLokal(uri);
        setHapusFotoLama(false);
      }
    } catch (e: any) {
      Alert.alert("Foto", e?.message ?? "Tidak dapat mengambil foto.");
    }
  };

  const hapusFotoPilihan = () => {
    setFotoLokal(null);
    if (gambarLama) setHapusFotoLama(true);
  };

  const punyaFoto = !!fotoLokal || (!!gambarLama && !hapusFotoLama);

  const simpan = async () => {
    if (menyimpan) return;
    if (!nama.trim() || !kode.trim()) {
      Alert.alert("Data belum lengkap", "Nama barang dan kode barang wajib diisi.");
      return;
    }
    if (!kategori.trim() || !satuan.trim()) {
      Alert.alert("Data belum lengkap", "Kategori dan satuan wajib diisi.");
      return;
    }
    const exp = keTanggalIso(kedaluwarsa);
    if (exp === undefined) {
      Alert.alert("Tanggal tidak valid", "Tanggal kedaluwarsa memakai format HH-BB-TTTT, mis. 31-12-2026.");
      return;
    }
    const data = {
      nama: nama.trim(),
      kode: kode.trim(),
      kategori: kategori.trim(),
      lokasi: lokasi.trim(),
      satuan: satuan.trim(),
      stok: num(stok),
      stokMin: num(stokMin),
      harga: num(harga),
      emoji: "📦", // nilai kompatibilitas kolom database; tidak dirender di UI
      pemasok: pemasok.trim(),
      kedaluwarsa: exp,
    };

    setMenyimpan(true);
    const hasil = editing && id ? await ubah(id, data) : await tambah(data);
    if (!hasil.ok) {
      setMenyimpan(false);
      Alert.alert("Gagal menyimpan", hasil.error);
      return;
    }

    // Foto diunggah setelah barangnya tersimpan (butuh id barang)
    let peringatan: string | null = null;
    try {
      if (fotoLokal) await unggahFoto(hasil.barang.id, fotoLokal);
      else if (hapusFotoLama && gambarLama) await hapusFoto(hasil.barang.id);
      if (fotoLokal || hapusFotoLama) await segarkan();
    } catch (e: any) {
      peringatan = e?.message ?? "Foto gagal diproses.";
    }
    setMenyimpan(false);
    if (peringatan) {
      Alert.alert("Barang tersimpan", `Data barang disimpan, namun foto belum terunggah: ${peringatan}`);
    } else {
      tampilNotif({
        judul: editing ? "Barang Diperbarui" : "Barang Ditambahkan",
        pesan: `${data.nama} (${data.stok} ${data.satuan})`,
        varian: "success",
      });
    }
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title={editing ? "Edit Barang" : "Tambah Barang"} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Card style={styles.fotoCard}>
          <View style={styles.fotoRow}>
            {fotoLokal ? (
              <Image source={{ uri: fotoLokal }} style={styles.fotoBaru} />
            ) : (
              <FotoBarang gambar={hapusFotoLama ? null : gambarLama} size={90} />
            )}
            <View style={{ flex: 1, gap: 8 }}>
              <Pressable style={styles.fotoBtn} onPress={() => ambilFoto("kamera")}>
                <Ionicons name="camera-outline" size={18} color={colors.white} />
                <Text style={styles.fotoBtnText}>Ambil Foto</Text>
              </Pressable>
              <Pressable style={styles.fotoBtnOutline} onPress={() => ambilFoto("galeri")}>
                <Ionicons name="images-outline" size={18} color={colors.primary} />
                <Text style={styles.fotoBtnTextOutline}>Pilih dari Galeri</Text>
              </Pressable>
              {punyaFoto ? (
                <Pressable onPress={hapusFotoPilihan} hitSlop={8} style={{ alignItems: "center", paddingVertical: 4 }}>
                  <Text style={styles.hapusFoto}>Hapus foto</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </Card>

        <Text style={styles.label}>Nama Barang *</Text>
        <TextInput
          style={styles.input}
          value={nama}
          onChangeText={setNama}
          placeholder="Contoh: Beras Premium 5kg"
          placeholderTextColor={colors.textMuted}
        />

        <Text style={styles.label}>Kode Barcode *</Text>
        <View style={styles.inputRow}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            value={kode}
            onChangeText={setKode}
            placeholder="Contoh: 899100100999"
            placeholderTextColor={colors.textMuted}
          />
          <Pressable
            style={styles.scanBtn}
            onPress={() => setScanOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Pindai Barcode"
          >
            <Ionicons name="scan" size={22} color={colors.white} />
          </Pressable>
        </View>

        <Text style={styles.label}>Kategori</Text>
        <PilihanTeks opsi={daftarKategori} nilai={kategori} onChange={setKategori} placeholder="Nama kategori baru" />

        <Text style={styles.label}>Satuan</Text>
        <PilihanTeks opsi={daftarSatuan} nilai={satuan} onChange={setSatuan} placeholder="Satuan baru, mis. karung" />

        <View style={styles.two}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Lokasi Rak</Text>
            <TextInput
              style={styles.input}
              value={lokasi}
              onChangeText={setLokasi}
              placeholder="Mis. Rak A-01"
              placeholderTextColor={colors.textMuted}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Harga (Rp)</Text>
            <TextInput
              style={styles.input}
              value={harga}
              onChangeText={setHarga}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
            />
          </View>
        </View>

        <View style={styles.two}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Stok</Text>
            <TextInput
              style={styles.input}
              value={stok}
              onChangeText={setStok}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Stok Minimum</Text>
            <TextInput
              style={styles.input}
              value={stokMin}
              onChangeText={setStokMin}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
            />
          </View>
        </View>

        <View style={styles.two}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Kedaluwarsa (opsional)</Text>
            <TextInput
              style={styles.input}
              value={kedaluwarsa}
              onChangeText={setKedaluwarsa}
              placeholder="DD-MM-YYYY"
              placeholderTextColor={colors.textMuted}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Pemasok (opsional)</Text>
            <TextInput
              style={styles.input}
              value={pemasok}
              onChangeText={setPemasok}
              placeholder="Nama pemasok"
              placeholderTextColor={colors.textMuted}
            />
          </View>
        </View>

        <View style={{ marginTop: 22 }}>
          <PrimaryButton
            label={editing ? "Simpan Perubahan" : "Simpan Data Barang"}
            onPress={simpan}
            loading={menyimpan}
          />
        </View>
      </ScrollView>

      <Modal visible={scanOpen} animationType="slide" onRequestClose={() => setScanOpen(false)}>
        <View style={styles.modal}>
          <View style={styles.modalHead}>
            <Text style={styles.modalTitle}>Pindai Barcode</Text>
            <Pressable
              onPress={() => setScanOpen(false)}
              style={styles.closeBtn}
              hitSlop={8}
              accessibilityLabel="Tutup pemindai"
            >
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>
          <BarcodeScanner
            aktif={scanOpen}
            tinggi={380}
            onScan={(k) => {
              setKode(k);
              setScanOpen(false);
            }}
          />
          <Text style={styles.modalHint}>Arahkan kamera ke barcode, kodenya akan terisi otomatis.</Text>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 40 },
  fotoCard: { padding: 12 },
  fotoRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  fotoBaru: { width: 90, height: 90, borderRadius: radius.md, backgroundColor: colors.slateBg },
  fotoBtn: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
  },
  fotoBtnOutline: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
  },
  fotoBtnText: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.white },
  fotoBtnTextOutline: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.primary },
  hapusFoto: { fontFamily: fonts.bold, fontSize: 13, color: colors.danger },
  label: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text, marginTop: 14, marginBottom: 6 },
  input: {
    minHeight: 48,
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.text,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: 13,
    fontVariant: ["tabular-nums"],
  },
  inputRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  scanBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text },
  chipTextOn: { color: colors.white },
  two: { flexDirection: "row", gap: 10 },
  modal: { flex: 1, backgroundColor: colors.white, padding: 20, paddingTop: 50 },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  modalTitle: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  modalHint: { fontFamily: fonts.regular, fontSize: 13.5, color: colors.textMuted, textAlign: "center", marginTop: 16 },
});
