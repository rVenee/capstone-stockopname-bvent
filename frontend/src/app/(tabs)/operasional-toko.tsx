import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Card from "../../components/Card";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useNotif } from "../../data/NotifContext";
import { useUser } from "../../data/UserContext";
import { api, JadwalKhusus } from "../../services/api";

const HARI_LABEL = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const POLA_TGL = /^\d{4}-\d{2}-\d{2}$/;

function tambahHariIso(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export default function OperasionalToko() {
  const { toko, setToko } = useBarang();
  const { izin } = useUser();
  const { tampilNotif } = useNotif();

  const sudahInisialisasi = useRef(Boolean(toko));
  const [memuat, setMemuat] = useState(!toko);
  const [sibuk, setSibuk] = useState(false);
  const [catatanHariIni, setCatatanHariIni] = useState("");
  const [hariRutin, setHariRutin] = useState<number[]>(toko?.hariTutupMingguan ?? []);

  const [mulai, setMulai] = useState(toko?.tanggalHariIni ?? "");
  const [selesai, setSelesai] = useState("");
  const [jadwalBuka, setJadwalBuka] = useState(false);
  const [catatanJadwal, setCatatanJadwal] = useState("");

  useFocusEffect(
    useCallback(() => {
      let batal = false;
      api
        .tokoStatus()
        .then((s) => {
          if (batal) return;
          sudahInisialisasi.current = true;
          setToko(s);
          setHariRutin(s.hariTutupMingguan);
          setMulai((prev) => prev || s.tanggalHariIni);
        })
        .catch(() => {})
        .finally(() => {
          if (!batal) setMemuat(false);
        });
      return () => {
        batal = true;
      };
    }, [setToko])
  );

  useEffect(() => {
    if (toko && !sudahInisialisasi.current) {
      sudahInisialisasi.current = true;
      setHariRutin(toko.hariTutupMingguan);
      setMulai((prev) => prev || toko.tanggalHariIni);
      setMemuat(false);
    }
  }, [toko]);

  const ubahHariIni = async () => {
    if (!toko || sibuk) return;
    setSibuk(true);
    try {
      const targetBuka = !toko.bukaHariIni;
      const res = await api.tokoSetHariIni(targetBuka, catatanHariIni.trim());
      setToko(res);
      setCatatanHariIni("");
      tampilNotif({
        judul: res.bukaHariIni ? "Toko Dibuka" : "Toko Ditutup Hari Ini",
        pesan: res.alasanHariIni,
        varian: res.bukaHariIni ? "success" : "warning",
      });
    } catch (e: any) {
      Alert.alert("Gagal mengubah status", e?.message ?? "Terjadi kesalahan.");
    } finally {
      setSibuk(false);
    }
  };

  const toggleHariRutin = (idx: number) => {
    if (!izin.kelolaBarang) return;
    setHariRutin((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const simpanHariRutin = async () => {
    if (sibuk) return;
    if (hariRutin.length >= 7) {
      Alert.alert("Tidak valid", "Toko tidak boleh tutup rutin 7 hari penuh. Gunakan jadwal tanggal khusus.");
      return;
    }
    setSibuk(true);
    try {
      const res = await api.tokoSetHariRutin(hariRutin);
      setToko(res);
      setHariRutin(res.hariTutupMingguan);
      tampilNotif({
        judul: "Hari Rutin Disimpan",
        pesan: "Jadwal libur rutin mingguan dan perhitungan AI diperbarui.",
        varian: "success",
      });
    } catch (e: any) {
      Alert.alert("Gagal menyimpan", e?.message ?? "Terjadi kesalahan.");
    } finally {
      setSibuk(false);
    }
  };

  const tambahJadwal = async () => {
    if (sibuk) return;
    const m = mulai.trim();
    const s = selesai.trim();
    if (!POLA_TGL.test(m)) {
      Alert.alert("Tanggal tidak valid", "Gunakan format YYYY-MM-DD, misalnya 2026-12-25.");
      return;
    }
    if (s && !POLA_TGL.test(s)) {
      Alert.alert("Tanggal selesai tidak valid", "Gunakan format YYYY-MM-DD atau kosongkan untuk 1 hari.");
      return;
    }
    setSibuk(true);
    try {
      const res = await api.tokoTambahJadwal({
        mulai: m,
        selesai: s || undefined,
        buka: jadwalBuka,
        catatan: catatanJadwal.trim(),
      });
      setToko(res);
      setSelesai("");
      setCatatanJadwal("");
      tampilNotif({
        judul: "Jadwal Khusus Disimpan",
        pesan: "Kalender operasional dan proyeksi AI telah disesuaikan.",
        varian: "success",
      });
    } catch (e: any) {
      Alert.alert("Gagal menambah jadwal", e?.message ?? "Terjadi kesalahan.");
    } finally {
      setSibuk(false);
    }
  };

  const hapusJadwal = (j: JadwalKhusus) => {
    const labelTgl = j.mulai === j.selesai ? j.mulai : `${j.mulai} s/d ${j.selesai}`;
    Alert.alert("Hapus jadwal?", `Jadwal tanggal ${labelTgl} akan dihapus.`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          setSibuk(true);
          try {
            const res = await api.tokoHapusJadwal(j.mulai, j.selesai);
            setToko(res);
            tampilNotif({ judul: "Jadwal Dihapus", pesan: labelTgl, varian: "info" });
          } catch (e: any) {
            Alert.alert("Gagal menghapus", e?.message ?? "Terjadi kesalahan.");
          } finally {
            setSibuk(false);
          }
        },
      },
    ]);
  };

  const buka = toko?.bukaHariIni ?? true;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Status & Jadwal Toko" subtitle="Kalender operasional harian" />
      {memuat ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Card style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>Status Hari Ini</Text>
                <Text style={styles.mutedNum}>{toko?.tanggalHariIni ?? "-"}</Text>
              </View>
              <StatusBadge label={buka ? "Toko Buka" : "Toko Tutup"} variant={buka ? "success" : "danger"} />
            </View>
            <Text style={styles.desc}>{toko?.alasanHariIni ?? "Operasional normal"}</Text>
            {!buka ? (
              <Text style={styles.warnText}>
                Saat toko tutup, pencatatan Barang Keluar dinonaktifkan sementara. Barang Masuk dan Stock Opname tetap dapat dilakukan.
              </Text>
            ) : null}

            {izin.kelolaBarang ? (
              <View style={{ gap: 10, marginTop: 4 }}>
                <TextInput
                  style={styles.input}
                  placeholder={buka ? "Alasan tutup (opsional, mis. Tutup awal)" : "Catatan buka (opsional)"}
                  placeholderTextColor={colors.textMuted}
                  value={catatanHariIni}
                  onChangeText={setCatatanHariIni}
                />
                <PrimaryButton
                  label={buka ? "Tutup Toko Hari Ini" : "Buka Toko Sekarang"}
                  variant={buka ? "outline" : "filled"}
                  onPress={ubahHariIni}
                  loading={sibuk}
                />
              </View>
            ) : (
              <Text style={styles.muted}>Hanya Leader atau Admin yang dapat mengubah status operasional toko.</Text>
            )}
          </Card>

          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Hari Libur Rutin Mingguan</Text>
            <Text style={styles.desc}>
              Pilih hari di mana toko rutin tutup setiap minggu. Hari tutup tidak dihitung sebagai penjualan 0 pada prediksi AI.
            </Text>
            <View style={styles.dayRow}>
              {HARI_LABEL.map((lbl, idx) => {
                const tutup = hariRutin.includes(idx);
                return (
                  <Pressable
                    key={lbl}
                    onPress={() => toggleHariRutin(idx)}
                    accessibilityRole="button"
                    style={[styles.dayChip, tutup ? styles.dayClosed : styles.dayOpen]}
                  >
                    <Text style={[styles.dayText, tutup && { color: colors.danger }]}>{lbl}</Text>
                    <Text style={[styles.daySub, tutup && { color: colors.danger }]}>{tutup ? "Tutup" : "Buka"}</Text>
                  </Pressable>
                );
              })}
            </View>
            {izin.kelolaBarang ? (
              <PrimaryButton label="Simpan Hari Rutin" variant="outline" onPress={simpanHariRutin} loading={sibuk} />
            ) : null}
          </Card>

          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Jadwal Libur / Tanggal Khusus</Text>
            <Text style={styles.desc}>
              Hari berstatus tutup dilewati dari rata-rata penjualan 0 agar tren tidak dianggap turun palsu, dan prediksi ke depan pada tanggal tutup disetel 0.
            </Text>

            {izin.kelolaBarang ? (
              <View style={styles.formBox}>
                {toko?.tanggalHariIni ? (
                  <View style={styles.quickRow}>
                    <Pressable style={styles.quickChip} onPress={() => { setMulai(toko.tanggalHariIni); setSelesai(""); }}>
                      <Text style={styles.quickText}>Hari Ini</Text>
                    </Pressable>
                    <Pressable
                      style={styles.quickChip}
                      onPress={() => { setMulai(tambahHariIso(toko.tanggalHariIni, 1)); setSelesai(""); }}
                    >
                      <Text style={styles.quickText}>Besok</Text>
                    </Pressable>
                    <Pressable
                      style={styles.quickChip}
                      onPress={() => { setMulai(tambahHariIso(toko.tanggalHariIni, -1)); setSelesai(""); }}
                    >
                      <Text style={styles.quickText}>Kemarin</Text>
                    </Pressable>
                  </View>
                ) : null}

                <View style={styles.dateRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Tanggal mulai</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textMuted}
                      value={mulai}
                      onChangeText={setMulai}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Sampai (opsional)</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textMuted}
                      value={selesai}
                      onChangeText={setSelesai}
                    />
                  </View>
                </View>

                <View style={styles.toggleRow}>
                  <Pressable
                    style={[styles.toggleBtn, !jadwalBuka && styles.toggleDanger]}
                    onPress={() => setJadwalBuka(false)}
                  >
                    <Text style={[styles.toggleText, !jadwalBuka && { color: colors.white }]}>Tutup / Libur</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.toggleBtn, jadwalBuka && styles.toggleSuccess]}
                    onPress={() => setJadwalBuka(true)}
                  >
                    <Text style={[styles.toggleText, jadwalBuka && { color: colors.white }]}>Buka Khusus</Text>
                  </Pressable>
                </View>

                <TextInput
                  style={styles.input}
                  placeholder="Catatan (mis. Libur Nasional / Tutup inventaris)"
                  placeholderTextColor={colors.textMuted}
                  value={catatanJadwal}
                  onChangeText={setCatatanJadwal}
                />

                <PrimaryButton label="Simpan Jadwal Khusus" onPress={tambahJadwal} loading={sibuk} />
              </View>
            ) : null}

            <View style={{ gap: 8, marginTop: 6 }}>
              {!toko?.jadwalKhusus?.length ? (
                <Text style={styles.muted}>Belum ada jadwal tanggal khusus.</Text>
              ) : (
                toko.jadwalKhusus.map((j) => (
                  <View key={`${j.mulai}-${j.selesai}`} style={styles.jadwalRow}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={styles.jadwalHead}>
                        <Text style={styles.jadwalTgl}>
                          {j.mulai === j.selesai ? j.mulai : `${j.mulai} s/d ${j.selesai} (${j.jumlahHari} hari)`}
                        </Text>
                        <StatusBadge
                          label={j.buka ? "Buka Khusus" : "Tutup"}
                          variant={j.buka ? "success" : "danger"}
                        />
                      </View>
                      {j.catatan ? <Text style={styles.muted}>{j.catatan}</Text> : null}
                    </View>
                    {izin.kelolaBarang ? (
                      <Pressable
                        onPress={() => hapusJadwal(j)}
                        style={styles.delBtn}
                        hitSlop={6}
                        disabled={sibuk}
                        accessibilityLabel="Hapus jadwal"
                      >
                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                      </Pressable>
                    ) : null}
                  </View>
                ))
              )}
            </View>
          </Card>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 44, gap: 14 },
  card: { gap: 10 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  desc: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  muted: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textMuted, lineHeight: 18 },
  mutedNum: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.textMuted, fontVariant: ["tabular-nums"] },
  warnText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.danger,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    padding: 10,
    borderRadius: radius.sm,
    lineHeight: 18,
  },
  dayRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  dayChip: {
    minWidth: 44,
    flexGrow: 1,
    minHeight: 48,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
  dayOpen: { backgroundColor: colors.white, borderColor: colors.borderStrong },
  dayClosed: { backgroundColor: colors.dangerBg, borderColor: colors.danger },
  dayText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text },
  daySub: { fontFamily: fonts.semibold, fontSize: 10.5, color: colors.textMuted },
  formBox: { gap: 10, paddingTop: 4 },
  quickRow: { flexDirection: "row", gap: 8 },
  quickChip: {
    minHeight: 36,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    paddingHorizontal: 12,
    borderRadius: radius.tag,
    alignItems: "center",
    justifyContent: "center",
  },
  quickText: { fontFamily: fonts.bold, fontSize: 12, color: colors.primaryText },
  dateRow: { flexDirection: "row", gap: 10 },
  fieldLabel: { fontFamily: fonts.bold, fontSize: 12, color: colors.text, marginBottom: 4 },
  input: {
    minHeight: 46,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    fontVariant: ["tabular-nums"],
  },
  toggleRow: { flexDirection: "row", gap: 8 },
  toggleBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  toggleDanger: { backgroundColor: colors.dangerSolid, borderColor: colors.dangerSolid },
  toggleSuccess: { backgroundColor: colors.success, borderColor: colors.success },
  toggleText: { fontFamily: fonts.bold, fontSize: 13, color: colors.text },
  jadwalRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
  },
  jadwalHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  jadwalTgl: { fontFamily: fonts.bold, fontSize: 13, color: colors.text, flex: 1, fontVariant: ["tabular-nums"] },
  delBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
