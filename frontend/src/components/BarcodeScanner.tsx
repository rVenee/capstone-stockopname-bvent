import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "../constants/theme";
import PrimaryButton from "./PrimaryButton";

type Props = { aktif: boolean; onScan: (kode: string) => void; tinggi?: number; senter?: boolean };

export default function BarcodeScanner({ aktif, onScan, tinggi = 280, senter = false }: Props) {
  const [izin, mintaIzin] = useCameraPermissions();
  const terakhir = useRef({ kode: "", waktu: 0 });

  if (!izin) return <View style={[styles.box, { height: tinggi }]} />;

  if (!izin.granted) {
    return (
      <View style={[styles.box, styles.center, { height: tinggi }]}>
        <Text style={styles.izinText}>Izin kamera dibutuhkan untuk memindai barcode barang.</Text>
        <View style={{ marginTop: 14, width: "100%", maxWidth: 220 }}>
          <PrimaryButton label="Izinkan Kamera" onPress={mintaIzin} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.box, { height: tinggi }]}>
      {aktif ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={senter}
          barcodeScannerSettings={{
            barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "code128", "code39"],
          }}
          onBarcodeScanned={({ data }) => {
            const now = Date.now();
            if (data === terakhir.current.kode && now - terakhir.current.waktu < 2500) return;
            terakhir.current = { kode: data, waktu: now };
            onScan(data);
          }}
        />
      ) : null}
      <View pointerEvents="none" style={styles.frameWrap}>
        <View style={styles.reticle}>
          <View style={[styles.corner, styles.tl]} />
          <View style={[styles.corner, styles.tr]} />
          <View style={[styles.corner, styles.bl]} />
          <View style={[styles.corner, styles.br]} />
          <View style={styles.beam} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.text, borderRadius: radius.md, overflow: "hidden" },
  center: { alignItems: "center", justifyContent: "center", padding: 24 },
  izinText: { fontFamily: fonts.medium, fontSize: 14.5, color: colors.white, textAlign: "center", lineHeight: 21 },
  frameWrap: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  reticle: { width: "78%", height: "48%", position: "relative", justifyContent: "center" },
  corner: { position: "absolute", width: 26, height: 26, borderColor: "#60A5FA" },
  tl: { top: 0, left: 0, borderTopWidth: 3.5, borderLeftWidth: 3.5, borderTopLeftRadius: 8 },
  tr: { top: 0, right: 0, borderTopWidth: 3.5, borderRightWidth: 3.5, borderTopRightRadius: 8 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 3.5, borderLeftWidth: 3.5, borderBottomLeftRadius: 8 },
  br: { bottom: 0, right: 0, borderBottomWidth: 3.5, borderRightWidth: 3.5, borderBottomRightRadius: 8 },
  beam: { height: 2, marginHorizontal: 10, backgroundColor: "#60A5FA" },
});
