import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import VentLogo from "../../components/VentLogo";
import { colors, fonts, radius } from "../../constants/theme";
import { useNotif } from "../../data/NotifContext";
import { namaDepan, useUser } from "../../data/UserContext";
import { AIReply, askAI, Tabel } from "../../services/chatService";
import { bagikanCsv } from "../../services/ekspor";

const SARAN = ["Stok di bawah minimum?", "Barang paling laku bulan ini?", "Kapan restock Beras?"];

type Pesan = {
  id: string;
  role: "user" | "ai";
  text: string;
  loading?: boolean;
  reply?: AIReply;
};

function TabelView({ tabel }: { tabel: Tabel }) {
  return (
    <View style={styles.tabel}>
      <View style={styles.trow}>
        {tabel.headers.map((h, i) => (
          <Text key={h} style={[styles.th, { flex: i === 0 ? 2 : 1 }]}>
            {h}
          </Text>
        ))}
      </View>
      {tabel.rows.map((r, ri) => (
        <View key={ri} style={[styles.trow, styles.trowLine]}>
          {r.map((c, ci) => (
            <Text
              key={ci}
              style={[
                styles.td,
                { flex: ci === 0 ? 2 : 1 },
                tabel.merahKolom === ci && { color: colors.danger, fontFamily: fonts.bold },
              ]}
            >
              {c}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

export default function Chat() {
  const { user } = useUser();
  const { tampilNotif } = useNotif();
  const nama = namaDepan(user.nama);
  const [messages, setMessages] = useState<Pesan[]>([]);
  const [input, setInput] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const listRef = useRef<FlatList<Pesan>>(null);

  const kirim = async (q: string) => {
    const teks = q.trim();
    if (!teks || sibuk) return;
    setInput("");
    const t = Date.now();
    const idAI = `a${t}`;
    setMessages((prev) => [
      ...prev,
      { id: `u${t}`, role: "user", text: teks },
      { id: idAI, role: "ai", text: "", loading: true },
    ]);
    setSibuk(true);
    try {
      const reply = await askAI(teks);
      setMessages((prev) =>
        prev.map((m) => (m.id === idAI ? { id: idAI, role: "ai", text: reply.text, reply } : m))
      );
    } catch (e: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === idAI
            ? {
                id: idAI,
                role: "ai",
                text: e?.message || "Maaf, terjadi kendala saat menghubungi AI. Coba lagi sebentar lagi.",
                reply: { status: "gagal", text: "" },
              }
            : m
        )
      );
    } finally {
      setSibuk(false);
    }
  };

  const jalankanTindakan = async (key: "rekomendasi" | "csv", reply: AIReply) => {
    if (key === "rekomendasi") {
      kirim("Buatkan rekomendasi restock");
    } else if (reply.csv) {
      try {
        await bagikanCsv("hasil-chat-stok", reply.csv);
        tampilNotif({
          judul: "File CSV Siap",
          pesan: "hasil-chat-stok.csv siap dibagikan atau disimpan.",
          varian: "success",
        });
      } catch (e: any) {
        Alert.alert("Ekspor CSV gagal", e?.message ?? "Terjadi kesalahan.");
      }
    } else {
      Alert.alert("Ekspor CSV", "Tidak ada data untuk diekspor.");
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Tanya Stok AI" subtitle="Asisten Inventaris Read-Only" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListHeaderComponent={
            <View>
              <View style={[styles.bubble, styles.welcomeBubble]}>
                <Text style={styles.aiText}>
                  Halo{nama ? ` ${nama}` : ""}! Tanyakan data stok, barang keluar, atau jadwal restock dalam bahasa sehari-hari.
                </Text>
              </View>
              <View style={styles.chips}>
                {SARAN.map((s) => (
                  <Pressable key={s} style={styles.chip} onPress={() => kirim(s)}>
                    <Text style={styles.chipText}>{s}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          }
          renderItem={({ item: m }) => {
            if (m.role === "user") {
              return (
                <View style={[styles.bubble, styles.user]}>
                  <Text style={styles.userText}>{m.text}</Text>
                </View>
              );
            }
            if (m.loading) {
              return (
                <View style={[styles.bubble, styles.ai, styles.loadingRow]}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.aiText}>AI sedang menyusun jawaban...</Text>
                </View>
              );
            }
            const r = m.reply;
            return (
              <View style={[styles.bubble, styles.ai]}>
                <View style={styles.aiCardHead}>
                  <View style={styles.aiBrandRow}>
                    <VentLogo size={16} />
                    <Text style={styles.aiBrandText}>B Vent Asisten</Text>
                  </View>
                  <StatusBadge label="Sistem Prediksi" variant="info" />
                </View>

                {r?.status === "ditolak" ? (
                  <View style={styles.refusalTag}>
                    <Ionicons name="shield-outline" size={16} color={colors.danger} />
                    <Text style={[styles.tagText, { color: colors.danger }]}>
                      Diblokir validator keamanan
                    </Text>
                  </View>
                ) : r?.status === "gagal" ? (
                  <View style={styles.warnTag}>
                    <Ionicons name="alert-circle-outline" size={16} color={colors.warning} />
                    <Text style={[styles.tagText, { color: colors.warning }]}>
                      Pertanyaan belum dipahami
                    </Text>
                  </View>
                ) : null}

                <Text style={styles.aiText}>{m.text}</Text>
                {r?.tabel ? <TabelView tabel={r.tabel} /> : null}
                {r?.tindakan?.length ? (
                  <View style={styles.actions}>
                    {r.tindakan.map((t, i) => (
                      <Pressable
                        key={t.key}
                        style={[styles.actBtn, i === 0 ? styles.actFilled : styles.actOutline]}
                        onPress={() => jalankanTindakan(t.key, r)}
                      >
                        {t.key === "csv" && i === 0 ? (
                          <Ionicons name="download-outline" size={15} color={colors.white} />
                        ) : null}
                        <Text style={[styles.actText, { color: i === 0 ? colors.white : colors.primary }]}>
                          {t.key === "csv" ? "Unduh File CSV" : t.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          }}
        />

        <View style={styles.inputWrap}>
          <TextInput
            style={styles.input}
            placeholder="Tulis pertanyaan stok..."
            placeholderTextColor={colors.textMuted}
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => kirim(input)}
            returnKeyType="send"
            editable={!sibuk}
          />
          <Pressable
            style={[styles.send, (sibuk || !input.trim()) && { opacity: 0.45 }]}
            onPress={() => kirim(input)}
            disabled={sibuk || !input.trim()}
            accessibilityRole="button"
            accessibilityLabel="Kirim Pertanyaan"
          >
            <Ionicons name="send" size={18} color={colors.white} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 14, paddingBottom: 10, gap: 10 },
  bubble: { maxWidth: "94%", borderRadius: radius.md, padding: 12 },
  welcomeBubble: {
    alignSelf: "flex-start",
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  ai: {
    alignSelf: "flex-start",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  user: {
    alignSelf: "flex-end",
    backgroundColor: colors.primary,
  },
  aiCardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 10,
  },
  aiBrandRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  aiBrandText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text },
  aiText: { fontFamily: fonts.regular, fontSize: 13.5, color: colors.text, lineHeight: 20 },
  userText: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.white, lineHeight: 20 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  refusalTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.tag,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 8,
  },
  warnTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.warningBg,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: radius.tag,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 8,
  },
  tagText: { fontFamily: fonts.bold, fontSize: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 10 },
  chip: {
    minHeight: 38,
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.white,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: { fontFamily: fonts.bold, fontSize: 12, color: colors.text },
  tabel: {
    marginTop: 10,
    backgroundColor: colors.inputBg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  trow: { flexDirection: "row", paddingVertical: 7, gap: 6 },
  trowLine: { borderTopWidth: 1, borderTopColor: colors.border },
  th: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.textMuted },
  td: { fontFamily: fonts.medium, fontSize: 12, color: colors.text, fontVariant: ["tabular-nums"] },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  actBtn: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
  },
  actFilled: { backgroundColor: colors.primary },
  actOutline: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.borderStrong },
  actText: { fontFamily: fonts.bold, fontSize: 12.5 },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 14,
    marginTop: 4,
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingLeft: 14,
    paddingRight: 5,
    minHeight: 52,
    backgroundColor: colors.white,
  },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 14.5, color: colors.text },
  send: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});
