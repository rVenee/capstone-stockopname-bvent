import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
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
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { useBarang } from "../../data/BarangContext";
import { useNotif } from "../../data/NotifContext";
import {
  bacaBerkas,
  BacaHasil,
  Bidang,
  HasilImpor,
  Jenis,
  OpsiImpor,
  pratinjauImpor,
  terapkanImpor,
} from "../../services/imporApi";

const TIDAK_DIPAKAI = "(Tidak dipakai)";

export default function Impor() {
  const { uri, nama, jenis: jenisAwal } = useLocalSearchParams<{
    uri: string;
    nama: string;
    jenis?: string;
  }>();
  const { segarkan } = useBarang();
  const { tampilNotif } = useNotif();

  const [baca, setBaca] = useState<BacaHasil | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [jenis, setJenis] = useState<Jenis>(jenisAwal === "riwayat" ? "riwayat" : "barang");
  const [pemetaan, setPemetaan] = useState<Record<string, string | null>>({});
  const [kursTeks, setKursTeks] = useState("1");
  const [lewati, setLewati] = useState(true);
  const [simulasi, setSimulasi] = useState(false);
  const [urutan, setUrutan] = useState<OpsiImpor["urutanTanggal"]>("auto");
  const [jenisBawaan, setJenisBawaan] = useState<"masuk" | "keluar">("keluar");
  const [pratinjau, setPratinjau] = useState<HasilImpor | null>(null);
  const [akhir, setAkhir] = useState<HasilImpor | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [pilih, setPilih] = useState<Bidang | null>(null);

  useEffect(() => {
    let batal = false;
    if (!uri) return;
    bacaBerkas(uri, nama ?? "data.csv")
      .then((h) => {
        if (batal) return;
        setBaca(h);
        setPemetaan(h.saran[jenis] ?? {});
      })
      .catch((e) => {
        if (!batal) setGalat(e?.message ?? "File tidak dapat dibaca.");
      });
    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri]);

  const gantiJenis = (j: Jenis) => {
    if (!baca || j === jenis) return;
    setJenis(j);
    setPemetaan(baca.saran[j] ?? {});
    setPratinjau(null);
  };

  const pilihKolom = (kolom: string | null) => {
    if (!pilih) return;
    setPemetaan((prev) => ({ ...prev, [pilih.key]: kolom }));
    setPratinjau(null);
    setPilih(null);
  };

  const kurs = Number(kursTeks.replace(",", "."));

  const badan = () => {
    const opsi: OpsiImpor = {
      kurs: kurs > 0 ? kurs : 1,
      lewatiNonaktif: lewati,
      urutanTanggal: urutan,
      jenisBawaan,
      simulasi,
      hariSimulasi: 30,
    };
    return { berkasId: baca!.berkasId, namaFile: baca!.nama, jenis, pemetaan, opsi };
  };

  const cek = (): string | null => {
    if (!baca) return "File belum dibaca.";
    for (const b of baca.bidang[jenis]) {
      if (b.wajib && !pemetaan[b.key]) return `Pilih kolom untuk "${b.label}".`;
    }
    if (jenis === "riwayat" && !pemetaan.kode && !pemetaan.nama) {
      return 'Pilih kolom "Kode barang" atau "Nama barang".';
    }
    if (jenis === "barang" && !(kurs > 0)) return "Kurs harus lebih dari 0.";
    return null;
  };

  const jalankanPratinjau = async () => {
    const masalah = cek();
    if (masalah) {
      Alert.alert("Pemetaan belum lengkap", masalah);
      return;
    }
    setSibuk(true);
    try {
      setPratinjau(await pratinjauImpor(badan()));
    } catch (e: any) {
      Alert.alert("Pratinjau gagal", e?.message ?? "Terjadi kesalahan.");
    } finally {
      setSibuk(false);
    }
  };

  const terapkan = () => {
    if (!pratinjau) return;
    Alert.alert(
      "Terapkan impor?",
      jenis === "barang"
        ? `${pratinjau.baru} barang baru ditambahkan dan ${pratinjau.diperbarui} barang diperbarui.`
        : `${pratinjau.valid} transaksi riwayat ditambahkan. Stok barang tidak berubah.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Terapkan",
          onPress: async () => {
            setSibuk(true);
            try {
              const h = await terapkanImpor(badan());
              await segarkan();
              setAkhir(h);
              tampilNotif({
                judul: "Impor Selesai",
                pesan:
                  h.jenis === "barang"
                    ? `${h.baru} baru, ${h.diperbarui} diperbarui.`
                    : `${h.valid} transaksi ditambahkan.`,
                varian: "success",
              });
            } catch (e: any) {
              Alert.alert("Impor gagal", e?.message ?? "Terjadi kesalahan.");
            } finally {
              setSibuk(false);
            }
          },
        },
      ]
    );
  };

  if (galat) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="Pemetaan Kolom Impor" />
        <Card style={{ margin: 16, backgroundColor: colors.dangerBg, borderColor: colors.dangerSolid }}>
          <Text style={[styles.pesan, { color: colors.danger }]}>{galat}</Text>
        </Card>
      </View>
    );
  }

  if (!baca) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="Pemetaan Kolom Impor" />
        <View style={{ padding: 24, alignItems: "center", gap: 12 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.pesan}>Membaca {nama ?? "file"}...</Text>
        </View>
      </View>
    );
  }

  if (akhir) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="Impor Selesai" />
        <ScrollView contentContainerStyle={styles.body}>
          <Card style={{ alignItems: "center", gap: 10, padding: 20 }}>
            <View style={styles.doneIcon}>
              <Ionicons name="checkmark-circle" size={34} color={colors.success} />
            </View>
            <Text style={styles.judulBesar}>Impor Berhasil</Text>
            {akhir.jenis === "barang" ? (
              <Text style={styles.teksTengah}>
                {akhir.baru} barang baru, {akhir.diperbarui} diperbarui
                {akhir.dilewati ? `, ${akhir.dilewati} dilewati` : ""}.
                {akhir.simulasi ? `\n${akhir.simulasi} baris riwayat simulasi dibuat.` : ""}
              </Text>
            ) : (
              <Text style={styles.teksTengah}>{akhir.valid} transaksi riwayat ditambahkan.</Text>
            )}
            {akhir.jumlahError ? (
              <Text style={styles.kecil}>{akhir.jumlahError} baris dilewati karena bermasalah.</Text>
            ) : null}
          </Card>
          <View style={{ marginTop: 16 }}>
            <PrimaryButton label="Selesai" onPress={() => router.back()} />
          </View>
        </ScrollView>
      </View>
    );
  }

  const bidang = baca.bidang[jenis];
  const contoh = (kolom: string | null | undefined) => {
    if (!kolom) return "";
    const i = baca.kolom.indexOf(kolom);
    return i >= 0 ? baca.contoh[0]?.[i] ?? "" : "";
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Pemetaan Kolom Impor" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Card style={styles.fileCard}>
          <Ionicons name="document-text-outline" size={24} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.judul}>{baca.nama}</Text>
            <Text style={styles.kecil}>
              {baca.jumlahBaris} baris · {baca.kolom.length} kolom terdeteksi
            </Text>
          </View>
        </Card>

        <View style={styles.typeRow}>
          <Text style={styles.sectionTitle}>Jenis Data</Text>
          <View style={styles.chips}>
            {(["barang", "riwayat"] as Jenis[]).map((j) => {
              const on = j === jenis;
              return (
                <Pressable key={j} onPress={() => gantiJenis(j)} style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>
                    {j === "barang" ? "Daftar Barang" : "Riwayat"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        {baca.jenisSaran !== jenis ? (
          <Text style={styles.petunjuk}>
            Dari isinya, file ini sepertinya berisi{" "}
            {baca.jenisSaran === "barang" ? "daftar barang" : "riwayat penjualan"}.
          </Text>
        ) : null}

        <Card style={{ paddingVertical: 6 }}>
          <Text style={[styles.sectionTitle, { paddingVertical: 6 }]}>Pasangkan Kolom</Text>
          {bidang.map((b, i) => {
            const kolom = pemetaan[b.key];
            return (
              <Pressable
                key={b.key}
                style={[styles.baris, i === bidang.length - 1 && { borderBottomWidth: 0 }]}
                onPress={() => setPilih(b)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.barisLabel}>
                    {b.label}
                    {b.wajib ? " *" : ""}
                  </Text>
                  <Text
                    style={[styles.barisNilai, !kolom && { color: b.wajib ? colors.danger : colors.textMuted }]}
                    numberOfLines={1}
                  >
                    {kolom
                      ? `${kolom}${contoh(kolom) ? ` (mis. ${contoh(kolom)})` : ""}`
                      : b.wajib
                        ? "Belum dipilih"
                        : "Tidak dipakai"}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Pressable>
            );
          })}
        </Card>

        <Card style={{ gap: 12 }}>
          <Text style={styles.sectionTitle}>Pengaturan Impor</Text>
          {jenis === "barang" ? (
            <>
              {pemetaan.harga ? (
                <View>
                  <Text style={styles.barisLabel}>Kurs harga</Text>
                  <TextInput
                    style={styles.input}
                    value={kursTeks}
                    onChangeText={(t) => {
                      setKursTeks(t);
                      setPratinjau(null);
                    }}
                    keyboardType="decimal-pad"
                  />
                  <Text style={styles.petunjuk}>
                    Harga di file dikalikan angka ini. Isi 1 bila sudah rupiah.
                  </Text>
                </View>
              ) : null}
              {pemetaan.status ? (
                <View style={styles.saklar}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.barisLabel}>Lewati barang nonaktif</Text>
                    <Text style={styles.petunjuk}>Baris berstatus Discontinued/Nonaktif tidak diimpor.</Text>
                  </View>
                  <Switch
                    value={lewati}
                    onValueChange={(v) => {
                      setLewati(v);
                      setPratinjau(null);
                    }}
                    trackColor={{ true: colors.primary, false: colors.border }}
                    thumbColor={colors.white}
                  />
                </View>
              ) : null}
              {pemetaan.volume ? (
                <View style={styles.saklar}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.barisLabel}>Buat riwayat penjualan simulasi</Text>
                    <Text style={styles.petunjuk}>
                      Membagi volume penjualan ke 30 hari terakhir agar Tren dapat dicoba.
                    </Text>
                  </View>
                  <Switch
                    value={simulasi}
                    onValueChange={(v) => {
                      setSimulasi(v);
                      setPratinjau(null);
                    }}
                    trackColor={{ true: colors.primary, false: colors.border }}
                    thumbColor={colors.white}
                  />
                </View>
              ) : null}
            </>
          ) : !pemetaan.jenis ? (
            <View>
              <Text style={styles.barisLabel}>Semua baris dianggap</Text>
              <View style={[styles.chips, { marginTop: 8 }]}>
                {(["keluar", "masuk"] as const).map((j) => {
                  const on = j === jenisBawaan;
                  return (
                    <Pressable
                      key={j}
                      onPress={() => {
                        setJenisBawaan(j);
                        setPratinjau(null);
                      }}
                      style={[styles.chip, on && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>
                        {j === "keluar" ? "Barang keluar (penjualan)" : "Barang masuk"}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {jenis === "riwayat" || pemetaan.kedaluwarsa ? (
            <View>
              <Text style={styles.barisLabel}>Urutan tanggal di file</Text>
              <View style={[styles.chips, { marginTop: 8 }]}>
                {(
                  [
                    ["auto", "Otomatis"],
                    ["hari-bulan", "Hari/Bulan"],
                    ["bulan-hari", "Bulan/Hari"],
                  ] as const
                ).map(([k, l]) => {
                  const on = k === urutan;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => {
                        setUrutan(k);
                        setPratinjau(null);
                      }}
                      style={[styles.chip, on && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{l}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </Card>

        <PrimaryButton
          label="Lihat Pratinjau Hasil"
          variant={pratinjau ? "outline" : "filled"}
          onPress={jalankanPratinjau}
          loading={sibuk && !pratinjau}
        />

        {pratinjau ? (
          <View style={{ gap: 10 }}>
            <Card
              style={{
                backgroundColor: colors.successBg,
                borderColor: colors.successBorder,
                gap: 6,
              }}
            >
              <View style={styles.typeRow}>
                <Text style={[styles.sectionTitle, { color: colors.success }]}>Pratinjau Hasil Bacaan</Text>
                <StatusBadge
                  label={`${pratinjau.jumlahError} error`}
                  variant={pratinjau.jumlahError > 0 ? "warning" : "success"}
                />
              </View>
              {pratinjau.jenis === "barang" ? (
                <Text style={[styles.teks, { color: colors.success }]}>
                  <Text style={styles.tebal}>{pratinjau.baru}</Text> barang baru ·{" "}
                  <Text style={styles.tebal}>{pratinjau.diperbarui}</Text> diperbarui
                  {pratinjau.dilewati ? ` · ${pratinjau.dilewati} dilewati` : ""}
                </Text>
              ) : (
                <Text style={[styles.teks, { color: colors.success }]}>
                  <Text style={styles.tebal}>{pratinjau.valid}</Text> transaksi siap ditambahkan
                </Text>
              )}
              {pratinjau.simulasi ? (
                <Text style={[styles.teks, { color: colors.success }]}>
                  {pratinjau.simulasi} barang diberi riwayat simulasi
                </Text>
              ) : null}
              {pratinjau.peringatan.map((p) => (
                <View key={p} style={styles.infoNoticeRow}>
                  <Ionicons name="information-circle-outline" size={16} color={colors.primaryText} />
                  <Text style={styles.peringatan}>{p}</Text>
                </View>
              ))}
              {pratinjau.contoh.length > 0 ? (
                <View style={styles.contoh}>
                  <Text style={styles.kecil}>Contoh hasil bacaan:</Text>
                  {pratinjau.contoh.slice(0, 3).map((c, i) => (
                    <Text key={i} style={styles.contohBaris} numberOfLines={2}>
                      {pratinjau.jenis === "barang"
                        ? `${c.kode} · ${c.nama}${c.stok != null ? ` · stok ${c.stok}` : ""}${c.harga != null ? ` · Rp ${Math.round(c.harga).toLocaleString("id-ID")}` : ""}`
                        : `${c.tanggal} · ${c.jenis} ${c.jumlah}`}
                    </Text>
                  ))}
                </View>
              ) : null}
              {pratinjau.error.length > 0 ? (
                <View style={styles.contoh}>
                  <Text style={[styles.kecil, { color: colors.danger }]}>Baris bermasalah (akan dilewati):</Text>
                  {pratinjau.error.slice(0, 8).map((e) => (
                    <Text key={e.baris} style={styles.errorBaris}>
                      Baris {e.baris}: {e.pesan}
                    </Text>
                  ))}
                  {pratinjau.jumlahError > 8 ? (
                    <Text style={styles.kecil}>dan {pratinjau.jumlahError - 8} lainnya</Text>
                  ) : null}
                </View>
              ) : null}
            </Card>

            <PrimaryButton
              label="Terapkan Impor Data"
              onPress={terapkan}
              loading={sibuk}
              disabled={pratinjau.valid === 0}
            />
          </View>
        ) : null}
      </ScrollView>

      <Modal visible={!!pilih} animationType="slide" transparent onRequestClose={() => setPilih(null)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{pilih?.label}</Text>
              <Pressable onPress={() => setPilih(null)} style={styles.closeBtn} hitSlop={8}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <FlatList
              data={[null, ...baca.kolom]}
              keyExtractor={(k) => k ?? "__kosong"}
              renderItem={({ item: k }) => (
                <Pressable style={styles.opsiBaris} onPress={() => pilihKolom(k)}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.opsiNama}>{k ?? TIDAK_DIPAKAI}</Text>
                    {k ? (
                      <Text style={styles.kecil} numberOfLines={1}>
                        mis. {contoh(k) || "(kosong)"}
                      </Text>
                    ) : null}
                  </View>
                  {(k ?? null) === (pilih ? pemetaan[pilih.key] ?? null : null) ? (
                    <Ionicons name="checkmark" size={20} color={colors.primary} />
                  ) : null}
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 60, gap: 12 },
  fileCard: { flexDirection: "row", alignItems: "center", gap: 10 },
  pesan: { textAlign: "center", fontFamily: fonts.medium, fontSize: 13.5, color: colors.textMuted },
  judul: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text },
  judulBesar: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  doneIcon: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.successBg,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  typeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  teks: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, lineHeight: 19 },
  teksTengah: { fontFamily: fonts.regular, fontSize: 14, color: colors.text, textAlign: "center", lineHeight: 21 },
  tebal: { fontFamily: fonts.bold },
  kecil: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.textMuted, fontVariant: ["tabular-nums"] },
  petunjuk: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, lineHeight: 17, marginTop: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: fonts.bold, fontSize: 12, color: colors.text },
  chipTextOn: { color: colors.white },
  baris: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  barisLabel: { fontFamily: fonts.bold, fontSize: 13, color: colors.text },
  barisNilai: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  input: {
    minHeight: 46,
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.text,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    marginTop: 6,
  },
  saklar: { flexDirection: "row", alignItems: "center", gap: 12 },
  infoNoticeRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 4 },
  peringatan: { flex: 1, fontFamily: fonts.medium, fontSize: 12, color: colors.primaryText, lineHeight: 17 },
  contoh: { marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.successBorder, gap: 4 },
  contohBaris: { fontFamily: fonts.medium, fontSize: 12, color: colors.text },
  errorBaris: { fontFamily: fonts.medium, fontSize: 12, color: colors.danger },
  overlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: "75%" },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.text, flex: 1 },
  closeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  opsiBaris: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  opsiNama: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
});
