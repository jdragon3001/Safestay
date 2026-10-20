import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { setWantsLocation, type BedKind } from "@safestay/core";
import { Brand, Button, Text } from "./ui";
import { c, radius } from "@/lib/theme";

const CHOICES: { kind: BedKind; label: string; sub: string }[] = [
  { kind: "male", label: "A man", sub: "Men's beds" },
  { kind: "female", label: "A woman", sub: "Women's beds" },
  { kind: "family", label: "A family", sub: "Room for a household with children" },
];

/** The only thing SafeStay ever asks — shelters allocate by household type, nothing else. */
export default function Onboarding({ onDone }: { onDone: (kind: BedKind) => void }) {
  const [kind, setKind] = useState<BedKind | null>(null);
  const insets = useSafeAreaInsets();

  function finish(withLocation: boolean) {
    if (!kind) return;
    setWantsLocation(withLocation);
    onDone(kind);
  }

  return (
    <ScrollView
      style={{ backgroundColor: c.canvas }}
      contentContainerStyle={[s.page, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 16 }]}
    >
      <View style={{ flex: 1, justifyContent: "center" }}>
        <Brand />
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.5} style={s.h1}>Let&apos;s find you a bed tonight.</Text>
        <Text style={s.lede}>One question, then a map. It&apos;s free and you don&apos;t make an account.</Text>

        <Text style={s.legend}>Who is staying?</Text>
        <View style={{ gap: 10 }} accessibilityRole="radiogroup">
          {CHOICES.map((ch) => {
            const on = kind === ch.kind;
            return (
              <Pressable
                key={ch.kind}
                testID={`kind-${ch.kind}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  Haptics.selectionAsync();
                  setKind(ch.kind);
                }}
                style={({ pressed }) => [s.choice, on && s.choiceOn, pressed && { transform: [{ scale: 0.985 }] }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={s.choiceLabel}>{ch.label}</Text>
                  <Text style={s.choiceSub}>{ch.sub}</Text>
                </View>
                <View style={[s.radio, on && s.radioOn]}>{on && <View style={s.radioDot} />}</View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ paddingTop: 32 }}>
        <Button testID="show-near-me" title="Show shelters near me" disabled={!kind} onPress={() => finish(true)} />
        <Button
          kind="link"
          title="Skip location — show all shelters"
          disabled={!kind}
          onPress={() => finish(false)}
          style={{ marginTop: 8 }}
        />
        <View style={s.staff}>
          <Button kind="link" title="Shelter staff sign in" onPress={() => router.push("/staff")} />
        </View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 24 },
  h1: { fontSize: 34, lineHeight: 38, fontWeight: "700", color: c.ink, marginTop: 28, letterSpacing: -0.6 },
  lede: { fontSize: 16, lineHeight: 23, color: c.ink2, marginTop: 12 },
  legend: { fontSize: 14, fontWeight: "600", color: c.ink2, marginTop: 36, marginBottom: 12 },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: c.line,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  choiceOn: { borderColor: c.ink, borderWidth: 2, paddingHorizontal: 19, paddingVertical: 15 },
  choiceLabel: { fontSize: 19, fontWeight: "700", color: c.ink },
  choiceSub: { fontSize: 14, color: c.ink3, marginTop: 2 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: c.line2, alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: c.ink },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: c.ink },
  staff: { marginTop: 24, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line2, alignItems: "center" },
});
