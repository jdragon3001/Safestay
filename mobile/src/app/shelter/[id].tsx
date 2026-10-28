import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, StyleSheet, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import {
  deviceId,
  isTestMode,
  directionsHref,
  formatMiles,
  LEVEL_TEXT,
  levelOf,
  readName,
  saveHoldId,
  saveName,
  telHref,
  walkMinutes,
  type Hold,
  type Shelter,
} from "@safestay/core";
import { cleanError, supabase } from "@/lib/supabase";
import { scheduleHoldReminder } from "@/lib/notify";
import { Button, Notice, Text } from "@/components/ui";
import { c } from "@/lib/theme";

const walkTo = (lat: number, lng: number) =>
  Platform.OS === "ios" ? `http://maps.apple.com/?daddr=${lat},${lng}&dirflg=w` : directionsHref(lat, lng);

/** One place, and the single decision attached to it. */
export default function ShelterSheet() {
  const { id, kind, mi, lat, lng } = useLocalSearchParams<{ id: string; kind: string; mi?: string; lat?: string; lng?: string }>();
  const at = { p_lat: lat ? Number(lat) : null, p_lng: lng ? Number(lng) : null };
  const miles = mi ? Number(mi) : null;
  const [s, setS] = useState<Shelter | null>(null);
  // "Gone" and "couldn't ask" are different answers; only the server can say gone.
  const [failed, setFailed] = useState<"missing" | "offline" | null>(null);
  // Asked here, where the name has an obvious purpose; remembered for next time.
  const [name, setName] = useState(() => readName());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setFailed(null);
    const { data, error: err } = await supabase
      .rpc("nearby_shelters", { p_kind: kind, ...at, p_test: isTestMode() })
      .eq("id", id)
      .maybeSingle();
    if (data) setS({ ...(data as Shelter), accepting: (data as Shelter).accepting ?? true });
    else setFailed(err ? "offline" : "missing");
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set after the await
    load();
  }, [id, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  async function reserve() {
    if (!s) return;
    setBusy(true);
    setError(null);
    saveName(name);
    const device = deviceId();
    const { data, error: err } = await supabase.rpc("reserve_bed", {
      p_shelter: s.id,
      p_kind: s.kind,
      p_device: device,
      p_name: name.trim(),
      ...at,
    });
    if (err) {
      setBusy(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(cleanError(err.message));
      load();
      return;
    }
    const row = (data as { id: string }[] | null)?.[0];
    if (!row) {
      setBusy(false);
      return setError("Something went wrong. Please try again.");
    }
    saveHoldId(row.id);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
    // After closing, so a first-time notification prompt lands on the ticket, not on a vanishing sheet.
    const { data: full } = await supabase.rpc("get_reservation", { p_id: row.id, p_device: device });
    const hold = (full as Hold[] | null)?.[0];
    if (hold) scheduleHoldReminder(hold);
  }

  if (!s)
    return (
      <View style={[st.wrap, { alignItems: "center", paddingVertical: 48 }]}>
        {failed === "missing" ? (
          <Text style={st.sub}>This shelter is no longer listed.</Text>
        ) : failed === "offline" ? (
          <>
            <Text style={[st.sub, { textAlign: "center" }]}>Can&apos;t reach SafeStay right now. Check your signal.</Text>
            <Button kind="link" title="Try again" onPress={load} style={{ marginTop: 8 }} />
          </>
        ) : (
          <ActivityIndicator color={c.ink3} />
        )}
      </View>
    );

  const lv = levelOf(s.available);
  const tone = lv === "full" ? c.ink3 : lv === "few" ? c.few : c.open;
  const ready = name.trim().length > 0;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={st.wrap}>
        <View style={{ flexDirection: "row", gap: 16, alignItems: "flex-start" }}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={st.title}>{s.name}</Text>
            <Text style={st.sub}>{s.address}</Text>
            {miles != null && (
              <Text style={st.tiny}>
                {formatMiles(miles)} away · about a {walkMinutes(miles)} minute walk
              </Text>
            )}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text testID="sheet-available" maxFontSizeMultiplier={1.3} style={[st.big, { color: tone }]}>{s.available}</Text>
            <Text style={st.tiny}>of {s.total} beds free</Text>
          </View>
        </View>

        <Text style={[st.level, { color: tone }]}>
          {s.accepting ? LEVEL_TEXT[lv] : "Not taking people right now"}
          {s.checkin_time && lv !== "full" ? ` · check-in from ${s.checkin_time}` : ""}
        </Text>
        {s.notes ? <Text style={st.notes}>{s.notes}</Text> : null}

        {error && <View style={{ marginTop: 14 }}><Notice>{error}</Notice></View>}

        <View style={{ marginTop: 20, gap: 10 }}>
          {s.available > 0 ? (
            <>
              <Text style={st.label}>First name, so staff can find your bed</Text>
              <TextInput
            maxFontSizeMultiplier={1.6}
                testID="first-name"
                value={name}
                onChangeText={setName}
                maxLength={40}
                autoComplete="given-name"
                textContentType="givenName"
                autoCapitalize="words"
                autoCorrect={false}
                returnKeyType="go"
                onSubmitEditing={() => ready && !busy && reserve()}
                placeholder="e.g. Marcus"
                placeholderTextColor={c.ink3}
                style={st.input}
                accessibilityLabel="First name"
              />
              <Button testID="hold-bed" title="Hold a bed for 30 minutes" busy={busy} disabled={!ready} onPress={reserve} />
            </>
          ) : (
            <View style={st.none}>
              <Text style={[st.sub, { textAlign: "center", marginTop: 0 }]}>
                {s.accepting ? "No beds here right now. Call — they sometimes free up." : "This shelter is closed to new people right now."}
              </Text>
            </View>
          )}
          <View style={{ flexDirection: "row", gap: 10 }}>
            {s.phone && <Button kind="quiet" title="Call" style={{ flex: 1 }} onPress={() => Linking.openURL(telHref(s.phone))} />}
            <Button kind="quiet" title="Directions" style={{ flex: 1 }} onPress={() => Linking.openURL(walkTo(s.lat, s.lng))} />
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 34, backgroundColor: c.surface },
  title: { fontSize: 22, lineHeight: 27, fontWeight: "700", color: c.ink },
  sub: { fontSize: 14.5, color: c.ink2, marginTop: 4 },
  tiny: { fontSize: 13, color: c.ink3, marginTop: 4 },
  big: { fontSize: 40, lineHeight: 42, fontWeight: "700", fontVariant: ["tabular-nums"] },
  level: { fontSize: 14.5, fontWeight: "600", marginTop: 14 },
  notes: { fontSize: 14, lineHeight: 20, color: c.ink2, marginTop: 8 },
  label: { fontSize: 13.5, fontWeight: "600", color: c.ink2 },
  input: { height: 52, paddingHorizontal: 14, borderRadius: 12, backgroundColor: c.sunk, borderWidth: 1, borderColor: c.line, fontSize: 17, color: c.ink },
  none: { borderRadius: 12, backgroundColor: c.canvas, paddingHorizontal: 16, paddingVertical: 14 },
});
