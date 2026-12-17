import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { colors, fonts } from "../constants/theme";
import { useUser } from "../data/UserContext";
import { fotoProfilSource, useFotoProfil } from "../services/fotoProfil";

type Props = { size?: number; bordered?: boolean; initials?: string };

function ambilInisial(nama: string): string {
  const kata = nama.trim().split(/\s+/).filter(Boolean);
  if (kata.length === 0) return "U";
  if (kata.length === 1) return kata[0].slice(0, 2).toUpperCase();
  return `${kata[0][0]}${kata[1][0]}`.toUpperCase();
}

/** Foto profil bulat milik pengguna yang login. Bila belum ada foto, tampil inisial nama berbingkai rapi. */
export default function AvatarProfil({ size = 44, bordered = true, initials }: Props) {
  const { user } = useUser();
  const { nama } = useFotoProfil();
  const [gagal, setGagal] = useState(false);
  useEffect(() => setGagal(false), [nama]);

  const sumber = gagal ? null : fotoProfilSource(nama);
  const label = initials || ambilInisial(user.nama);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.primarySoft,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        ...(bordered ? { borderWidth: 1.5, borderColor: colors.borderStrong } : null),
      }}
    >
      {sumber ? (
        <Image
          source={sumber}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          cachePolicy="memory-disk"
          onError={() => setGagal(true)}
        />
      ) : (
        <Text
          style={{
            fontFamily: fonts.bold,
            fontSize: Math.max(13, Math.round(size * 0.35)),
            color: colors.primaryText,
          }}
        >
          {label}
        </Text>
      )}
    </View>
  );
}
