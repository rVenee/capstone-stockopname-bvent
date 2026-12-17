import Svg, { Path } from "react-native-svg";

type Props = { size?: number };

export default function VentLogo({ size = 28 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none" accessibilityLabel="Logo B Vent">
      <Path d="M32 6L56 19.5V44.5L32 58L8 44.5V19.5L32 6Z" fill="#1E3A8A" />
      <Path d="M32 6L56 19.5L32 33L8 19.5L32 6Z" fill="#3B82F6" />
      <Path d="M8 19.5L32 33V58L8 44.5V19.5Z" fill="#1D4ED8" />
      <Path d="M56 19.5L32 33V58L56 44.5V19.5Z" fill="#1E40AF" />
      <Path
        d="M11 21.2L32 33L53 21.2M32 33V55"
        stroke="#FFFFFF"
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M21 12.8L43 25.2"
        stroke="#FFFFFF"
        strokeWidth={3.2}
        strokeLinecap="round"
      />
    </Svg>
  );
}
