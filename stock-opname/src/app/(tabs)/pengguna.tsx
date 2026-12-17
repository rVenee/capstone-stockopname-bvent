import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Card from "../../components/Card";
import Pagination, { paginate } from "../../components/Pagination";
import PrimaryButton from "../../components/PrimaryButton";
import ScreenHeader from "../../components/ScreenHeader";
import StatusBadge from "../../components/StatusBadge";
import { colors, fonts, radius } from "../../constants/theme";
import { labelPeran } from "../../data/UserContext";
import { penggunaApi, PenggunaItem } from "../../services/penggunaApi";

const varian = { leader: "info", admin: "warning", staff: "success" } as const;

function inisialNama(nama: string): string {
  const kata = nama.trim().split(/\s+/).filter(Boolean);
  if (kata.length === 0) return "U";
  if (kata.length === 1) return kata[0].slice(0, 2).toUpperCase();
  return `${kata[0][0]}${kata[1][0]}`.toUpperCase();
}

export default function Pengguna() {
  const [data, setData] = useState<PenggunaItem[] | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const muat = useCallback((batalRef?: { batal: boolean }) => {
    setMemuat(true);
    penggunaApi
      .daftar()
      .then((d) => {
        if (!batalRef?.batal) {
          setData(d);
          setGalat(null);
        }
      })
      .catch((e) => {
        if (!batalRef?.batal) setGalat(e?.message ?? "Gagal memuat daftar pengguna.");
      })
      .finally(() => {
        if (!batalRef?.batal) setMemuat(false);
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      const ref = { batal: false };
      muat(ref);
      return () => {
        ref.batal = true;
      };
    }, [muat])
  );

  const q = query.trim().toLowerCase();
  const daftar = (data ?? []).filter(
    (p) => p.nama.toLowerCase().includes(q) || p.email.toLowerCase().includes(q)
  );
  const { items: halaman, current, totalPages } = paginate(daftar, page);

  const buka = (p: PenggunaItem) => {
    if (!p.bisaDiubah) {
      Alert.alert(
        p.nama,
        "Akun ini tidak dapat Anda ubah. Data akun sendiri diubah lewat menu Profil."
      );
      return;
    }
    router.push({ pathname: "/pengguna-form", params: { id: p.id } } as any);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="Manajemen Pengguna"
        subtitle={`${daftar.length} akun terdaftar`}
        right={
          <Pressable
            onPress={() => router.push({ pathname: "/pengguna-form" } as any)}
            accessibilityRole="button"
            accessibilityLabel="Tambah Pengguna"
            style={styles.addBtn}
          >
            <Ionicons name="add" size={22} color={colors.white} />
          </Pressable>
        }
      >
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Cari nama atau email akun..."
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={(t) => {
              setQuery(t);
              setPage(1);
            }}
          />
        </View>
      </ScreenHeader>

      <View style={styles.topRow}>
        <Text style={styles.sectionTitle}>Daftar Pengguna ({daftar.length})</Text>
        <Pressable onPress={() => router.push({ pathname: "/pengguna-form" } as any)} hitSlop={6}>
          <Text style={styles.tambahLink}>+ Tambah Akun</Text>
        </Pressable>
      </View>

      <FlatList
        data={halaman}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          memuat ? (
            <Card style={{ alignItems: "center", padding: 24, gap: 10 }}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.empty}>Memuat daftar pengguna...</Text>
            </Card>
          ) : galat ? (
            <Card style={styles.errCard}>
              <Text style={styles.errTitle}>Gagal Memuat Pengguna</Text>
              <Text style={styles.errDesc}>{galat}</Text>
              <PrimaryButton label="Muat Ulang Data" variant="danger" onPress={() => muat()} />
            </Card>
          ) : (
            <Card style={{ alignItems: "center", padding: 20 }}>
              <Text style={styles.empty}>Pengguna tidak ditemukan.</Text>
            </Card>
          )
        }
        ListFooterComponent={<Pagination current={current} total={totalPages} onChange={setPage} />}
        renderItem={({ item: p }) => (
          <Pressable
            style={({ pressed }) => [
              styles.row,
              !p.aktif && { opacity: 0.6 },
              pressed && { opacity: 0.85 },
            ]}
            onPress={() => buka(p)}
          >
            <View style={styles.avatar}>
              <Text style={styles.inisial}>{inisialNama(p.nama)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.nama}>{p.nama}</Text>
              <Text style={styles.sub}>{p.email}</Text>
              {p.telepon ? <Text style={styles.sub}>{p.telepon}</Text> : null}
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <StatusBadge label={labelPeran(p.peran)} variant={varian[p.peran]} />
              {!p.aktif ? <StatusBadge label="Nonaktif" variant="danger" /> : null}
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.inputBg,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    paddingHorizontal: 12,
    minHeight: 46,
    gap: 8,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 14.5, color: colors.text },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  tambahLink: { fontFamily: fonts.bold, fontSize: 13, color: colors.primary },
  list: { padding: 16, paddingBottom: 36, gap: 9 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primarySoft,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  inisial: { fontFamily: fonts.bold, fontSize: 14, color: colors.primaryText },
  nama: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 1 },
  empty: { textAlign: "center", fontFamily: fonts.medium, fontSize: 13.5, color: colors.textMuted },
  errCard: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1.5,
    borderColor: colors.dangerSolid,
    gap: 8,
  },
  errTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.danger },
  errDesc: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.dangerSub },
});
