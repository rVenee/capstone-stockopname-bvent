import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { colors, fonts, radius } from "../constants/theme";
import { fotoSource } from "../services/foto";

type Props = {
  gambar?: string | null;
  emoji?: string; // dipertahankan untuk kompatibilitas panggilan lama, tidak ditampilkan
  nama?: string;
  size?: number;
};

function monogram(nama?: string): string {
  if (!nama) return "";
  const kata = nama.trim().split(/\s+/).filter(Boolean);
  if (!kata.length) return "";
  if (kata.length === 1) return kata[0].slice(0, 2).toUpperCase();
  return `${kata[0][0]}${kata[1][0]}`.toUpperCase();
}

/** Foto barang. Bila belum ada foto, tampilkan placeholder jujur [FOTO] (besar) atau monogram SKU 2 huruf (baris daftar). */
export default function FotoBarang({ gambar, nama, size = 44 }: Props) {
  const [gagal, setGagal] = useState(false);
  useEffect(() => setGagal(false), [gambar]);

  const sumber = gagal ? null : fotoSource(gambar);
  const kode = monogram(nama);
  const besar = size >= 88;

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: besar ? radius.md : radius.sm,
        backgroundColor: sumber ? colors.slateBg : besar ? colors.inputBg : kode ? colors.primarySoft : colors.slateBg,
        borderWidth: besar && !sumber ? 1.5 : 1,
        borderStyle: besar && !sumber ? "dashed" : "solid",
        borderColor: sumber ? colors.border : besar ? colors.borderStrong : kode ? colors.primaryBorder : colors.border,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {sumber ? (
        // expo-image mengirim header Authorization (foto hanya bisa dibuka dengan login)
        <Image
          source={sumber}
          style={{ width: size, height: size }}
          contentFit="cover"
          cachePolicy="memory-disk"
          onError={() => setGagal(true)}
        />
      ) : besar ? (
        <View style={{ alignItems: "center", gap: 4 }}>
          <Ionicons name="image-outline" size={26} color={colors.textMuted} />
          <Text style={{ fontFamily: fonts.bold, fontSize: 10, color: colors.textMuted, letterSpacing: 0.6 }}>
            [FOTO]
          </Text>
        </View>
      ) : kode ? (
        <Text style={{ fontFamily: fonts.bold, fontSize: Math.max(12, Math.round(size * 0.28)), color: colors.primaryText }}>
          {kode}
        </Text>
      ) : (
        <Ionicons name="cube-outline" size={size * 0.44} color={colors.textMuted} />
      )}
    </View>
  );
}
