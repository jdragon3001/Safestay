import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text as RNText, View, type TextProps, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { c, radius } from "@/lib/theme";

/**
 * Grows with the phone's text size up to 1.6× — past that, names wrap one word
 * per line and the map chips spill off screen. Use this instead of RN's Text.
 */
export function Text(props: TextProps) {
  return <RNText maxFontSizeMultiplier={1.6} {...props} />;
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  kind?: "primary" | "quiet" | "danger" | "link" | "dangerLink";
  disabled?: boolean;
  busy?: boolean;
  style?: ViewStyle;
  testID?: string;
};

/** 52pt tall, like the website's buttons: a thumb on a bus can still hit it. */
export function Button({ title, onPress, kind = "primary", disabled, busy, style, testID }: ButtonProps) {
  const off = disabled || busy;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        s.btn,
        kind === "primary" && { backgroundColor: off ? c.ink3 : pressed ? c.brandPressed : c.brand, opacity: off ? 0.6 : 1 },
        kind === "quiet" && [s.quiet, pressed && { backgroundColor: c.sunk }],
        kind === "danger" && [s.quiet, { borderColor: "rgba(179,54,43,0.4)" }, pressed && { backgroundColor: c.fullSoft }],
        (kind === "link" || kind === "dangerLink") && s.link,
        off && kind !== "primary" && { opacity: 0.4 },
        pressed && kind !== "link" && kind !== "dangerLink" && { transform: [{ scale: 0.975 }] },
        pressed && (kind === "link" || kind === "dangerLink") && { opacity: 0.55 },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={kind === "primary" ? "#fff" : c.ink2} />
      ) : (
        <Text
          maxFontSizeMultiplier={1.6}
          style={[
            s.label,
            kind === "primary" && { color: "#fff", fontWeight: "700" },
            kind === "danger" && { color: c.full },
            kind === "link" && { color: c.brand, fontWeight: "600", fontSize: 14.5 },
            kind === "link" && off && { color: c.ink3 },
            kind === "dangerLink" && { color: c.full, fontWeight: "600", fontSize: 14.5 },
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function BrandMark({ size = 28 }: { size?: number }) {
  return <Image source={require("@/../assets/images/icon.png")} style={{ width: size, height: size, borderRadius: size * 0.22 }} />;
}

export function Brand() {
  return (
    <View style={s.brand}>
      <BrandMark />
      <Text style={s.brandText}>SafeStay</Text>
    </View>
  );
}

export function Notice({ tone = "full", children }: { tone?: "full" | "few" | "open"; children: ReactNode }) {
  const bg = tone === "full" ? c.fullSoft : tone === "few" ? c.fewSoft : c.brandSoft;
  return (
    <View accessibilityRole="alert" style={[s.notice, { backgroundColor: bg }]}>
      <Text style={[s.noticeText, tone === "full" && { color: c.full }]}>{children}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  btn: {
    minHeight: 52,
    paddingHorizontal: 20,
    borderRadius: radius.button,
    alignItems: "center",
    justifyContent: "center",
  },
  quiet: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line },
  link: { minHeight: 44, paddingHorizontal: 8 },
  label: { fontSize: 16, fontWeight: "600", color: c.ink, textAlign: "center" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandText: { fontSize: 17, fontWeight: "700", color: c.ink, letterSpacing: -0.3 },
  notice: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  noticeText: { fontSize: 14.5, lineHeight: 20, color: c.ink },
});
