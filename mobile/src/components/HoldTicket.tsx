import { useEffect, useState } from "react";
import { Alert, Linking, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { countdown, directionsHref, KIND_LABEL, telHref, type Hold } from "@safestay/core";
import { Brand, Button, Text } from "./ui";
import { serverNow } from "@/lib/supabase";
import { c, lift, radius } from "@/lib/theme";

/** Apple Maps on iPhone is the one the person already knows; Google everywhere else. */
const walkTo = (lat: number, lng: number) =>
  Platform.OS === "ios" ? `http://maps.apple.com/?daddr=${lat},${lng}&dirflg=w` : directionsHref(lat, lng);

/**
 * A paper ticket stub: the name is huge because someone reads it aloud at a desk,
 * and the clock is a bar that drains rather than a red timer that panics.
 */
export default function HoldTicket({
  hold,
  walkMins,
  onCancel,
  onOutcome,
  onDismiss,
}: {
  hold: Hold;
  walkMins: number | null;
  onCancel: () => void;
  onOutcome: (gotBed: boolean) => void;
  onDismiss: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(t);
  }, []);

  const { expired: timeUp, secs, label } = countdown(hold.expires_at, now);
  // Checked in or marked a no-show by staff: the clock no longer means anything.
  const expired = timeUp || hold.status !== "held";
  const pct = Math.max(0, Math.min(100, (secs / (30 * 60)) * 100));
  const tight = secs < 5 * 60;
  const enoughTime = walkMins != null && secs > walkMins * 60;
  const pad = { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 };

  if (expired)
    return (
      <ScrollView style={s.bg} contentContainerStyle={[s.page, pad, { justifyContent: "center" }]}>
        <Text style={s.kicker}>Your hold has ended</Text>
        <Text accessibilityRole="header" style={s.ended}>Did you get your bed at {hold.shelter_name}?</Text>
        <Text style={s.lede}>Your answer helps us keep shelters honest about their beds.</Text>
        <View style={{ marginTop: 28 }}>
          <Outcome onOutcome={onOutcome} />
        </View>
        <Button kind="link" title="I didn't go" onPress={onDismiss} style={{ marginTop: 10 }} />
      </ScrollView>
    );

  return (
    <ScrollView style={s.bg} contentContainerStyle={[s.page, pad]}>
      <Brand />
      <View style={[s.ticket, lift]} testID="ticket">
        <View style={s.top}>
          <Text style={s.kicker}>Bed held for you</Text>
          <Text style={s.shelter}>{hold.shelter_name}</Text>
          <Text style={s.address}>{hold.shelter_address}</Text>
          <Text style={s.kind}>{KIND_LABEL[hold.kind]}</Text>
        </View>

        <View style={s.tear}>
          <View style={[s.notch, { left: -12 }]} />
          <View style={s.dash} />
          <View style={[s.notch, { right: -12 }]} />
        </View>

        <View style={s.bottom}>
          <Text style={s.small}>Give your name at the door</Text>
          <Text testID="guest-name" adjustsFontSizeToFit numberOfLines={1} style={s.name}>{hold.guest_name}</Text>
          <Text style={s.tiny}>They have your bed under this name — you don&apos;t need your phone.</Text>

          <View style={s.track}>
            <View style={[s.fill, { width: `${pct}%`, backgroundColor: tight ? c.few : c.open }]} />
          </View>
          <Text
            testID="countdown"
            accessibilityLabel={`${Math.floor(secs / 60)} minutes ${secs % 60} seconds left`}
            maxFontSizeMultiplier={1.4}
            style={s.clock}
          >
            {label}
          </Text>
          <Text style={s.tiny}>left to get there and check in</Text>
          <Text style={s.advice}>
            {walkMins == null
              ? "Head over when you can — the bed is yours until the clock runs out."
              : enoughTime
                ? `It's about a ${walkMins} minute walk. You have time.`
                : `It's about a ${walkMins} minute walk — call them if you can't make it.`}
          </Text>
        </View>
      </View>

      <View style={{ gap: 10, marginTop: 20 }}>
        <Button title="Walking directions" onPress={() => Linking.openURL(walkTo(hold.lat, hold.lng))} />
        {hold.shelter_phone && (
          <Button kind="quiet" title={`Call ${hold.shelter_phone}`} onPress={() => Linking.openURL(telHref(hold.shelter_phone))} />
        )}
        <View style={s.arrive}>
          <Text style={s.arriveTitle}>When you get there</Text>
          <Outcome onOutcome={onOutcome} />
        </View>
        <Button
          kind="link"
          title="I'm not going — release this bed"
          onPress={() =>
            Alert.alert("Give up this bed?", "Someone else may take it.", [
              { text: "Keep it", style: "cancel" },
              { text: "Release bed", style: "destructive", onPress: onCancel },
            ])
          }
        />
      </View>
    </ScrollView>
  );
}

function Outcome({ onOutcome }: { onOutcome: (gotBed: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <Button title="I got my bed" onPress={() => onOutcome(true)} style={{ flex: 1 }} />
      <Button
        kind="danger"
        title="No bed for me"
        style={{ flex: 1 }}
        onPress={() =>
          Alert.alert("No bed for you?", "We'll tell SafeStay this shelter had no bed when you arrived.", [
            { text: "Cancel", style: "cancel" },
            { text: "Report it", style: "destructive", onPress: () => onOutcome(false) },
          ])
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  bg: { backgroundColor: c.canvas },
  page: { flexGrow: 1, paddingHorizontal: 20 },
  kicker: { fontSize: 13, fontWeight: "700", color: c.ink2, letterSpacing: 0.6, textTransform: "uppercase", textAlign: "center" },
  ended: { fontSize: 28, lineHeight: 33, fontWeight: "800", color: c.ink, marginTop: 8, textAlign: "center" },
  lede: { fontSize: 16, lineHeight: 23, color: c.ink2, marginTop: 12, textAlign: "center" },
  ticket: { backgroundColor: c.surface, borderRadius: radius.sheet, marginTop: 22 },
  top: { paddingHorizontal: 24, paddingTop: 26, paddingBottom: 20, alignItems: "center" },
  shelter: { fontSize: 22, fontWeight: "700", color: c.ink, marginTop: 12, textAlign: "center" },
  address: { fontSize: 14.5, color: c.ink2, marginTop: 4, textAlign: "center" },
  kind: { fontSize: 13.5, color: c.ink3, marginTop: 8 },
  tear: { height: 24, justifyContent: "center" },
  notch: { position: "absolute", width: 24, height: 24, borderRadius: 12, backgroundColor: c.canvas },
  dash: { marginHorizontal: 20, borderTopWidth: 2, borderStyle: "dashed", borderColor: c.line2 },
  bottom: { paddingHorizontal: 24, paddingBottom: 26, alignItems: "center" },
  small: { fontSize: 14, color: c.ink2 },
  name: { fontSize: 46, fontWeight: "700", color: c.brand, marginTop: 6, letterSpacing: -0.5 },
  tiny: { fontSize: 13, color: c.ink3, marginTop: 4, textAlign: "center" },
  track: { alignSelf: "stretch", height: 8, borderRadius: 4, backgroundColor: c.sunk, overflow: "hidden", marginTop: 26 },
  fill: { height: "100%", borderRadius: 4 },
  clock: { fontSize: 32, fontWeight: "700", color: c.ink, marginTop: 12, fontVariant: ["tabular-nums"] },
  advice: { fontSize: 14.5, lineHeight: 21, color: c.ink2, marginTop: 12, textAlign: "center" },
  arrive: { marginTop: 14, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line2 },
  arriveTitle: { fontSize: 15, fontWeight: "700", color: c.ink, marginBottom: 10 },
});
