import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, View } from "react-native";
import { router, Stack } from "expo-router";
import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import { countdown, KIND_LABEL, type BedKind } from "@safestay/core";
import { serverNow, supabase, WEB_URL } from "@/lib/supabase";
import { registerStaffPush, unregisterStaffPush } from "@/lib/notify";
import { Button, Notice, Text } from "@/components/ui";
import { c, radius } from "@/lib/theme";

type StaffShelter = { id: string; name: string; approved: boolean; accepting: boolean };
type BedRow = { kind: BedKind; total: number; occupied: number };
type Res = { id: string; kind: BedKind; guest_name: string; expires_at: string };

const ORDER: BedKind[] = ["male", "female", "family"];

export default function StaffDashboard() {
  const [shelter, setShelter] = useState<StaffShelter | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "no-shelter" | "platform" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [beds, setBeds] = useState<BedRow[]>([]);
  const [holds, setHolds] = useState<Res[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async (shelterId: string) => {
    const [{ data: b }, { data: r }] = await Promise.all([
      supabase.from("bed_types").select("kind,total,occupied").eq("shelter_id", shelterId),
      supabase
        .from("reservations")
        .select("id,kind,guest_name,expires_at")
        .eq("shelter_id", shelterId)
        .eq("status", "held")
        .gt("expires_at", new Date().toISOString())
        .order("expires_at"),
    ]);
    if (b) setBeds(b as BedRow[]);
    if (r) setHolds(r as Res[]);
  }, []);

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let appSub: { remove: () => void } | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    (async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return router.replace("/staff/login");

      const { data: link, error } = await supabase
        .from("shelter_admins")
        .select("shelters(id,name,approved,accepting)")
        .limit(1)
        .maybeSingle();
      // A failed lookup is not "no shelter".
      if (error) {
        setLoadError(error.message);
        return setState("error");
      }
      const s = (link as { shelters: StaffShelter } | null)?.shelters;
      if (!s) {
        const { data: isPlatform } = await supabase.rpc("is_platform_admin");
        return setState(isPlatform ? "platform" : "no-shelter");
      }
      setShelter(s);
      setState("ready");
      load(s.id);
      registerStaffPush();

      channel = supabase
        .channel("admin")
        .on("postgres_changes", { event: "*", schema: "public", table: "reservations", filter: `shelter_id=eq.${s.id}` }, (p) => {
          if (p.eventType === "INSERT") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          load(s.id);
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "bed_types", filter: `shelter_id=eq.${s.id}` }, () => load(s.id))
        .subscribe();
      // The socket may have dropped while the phone slept, and right after a
      // database restart Realtime drops the first event — so also refetch.
      appSub = AppState.addEventListener("change", (st) => st === "active" && load(s.id));
      poll = setInterval(() => load(s.id), 30_000);
    })();
    return () => {
      if (channel) supabase.removeChannel(channel);
      appSub?.remove();
      if (poll) clearInterval(poll);
    };
  }, [load]);

  const rows = useMemo(
    () =>
      ORDER.map((k) => {
        const b = beds.find((x) => x.kind === k) ?? { kind: k, total: 0, occupied: 0 };
        const held = holds.filter((h) => h.kind === k).length;
        return { ...b, held, available: Math.max(0, b.total - b.occupied - held) };
      }),
    [beds, holds],
  );
  const live = holds.filter((h) => !countdown(h.expires_at, serverNow()).expired);

  async function adjust(kind: BedKind, field: "total" | "occupied", delta: number) {
    if (!shelter) return;
    const b = beds.find((x) => x.kind === kind) ?? { kind, total: 0, occupied: 0 };
    const next = { ...b, [field]: b[field] + delta };
    if (next.total < 0 || next.occupied < 0 || next.occupied > next.total) return;
    Haptics.selectionAsync();
    setBeds((prev) => [...prev.filter((x) => x.kind !== kind), next]); // optimistic
    const { error } = await supabase.from("bed_types").upsert({ shelter_id: shelter.id, ...next });
    if (error) load(shelter.id);
  }

  async function setAccepting(accepting: boolean) {
    if (!shelter) return;
    setShelter({ ...shelter, accepting });
    const { error } = await supabase.from("shelters").update({ accepting }).eq("id", shelter.id);
    if (error) setShelter({ ...shelter, accepting: !accepting });
  }

  async function signOut() {
    if (!(await unregisterStaffPush())) return Alert.alert("No connection", "SafeStay couldn't be reached. Check your signal and try again.");
    await supabase.auth.signOut();
    router.replace("/staff/login");
  }

  function deleteAccount() {
    Alert.alert(
      "Delete your account?",
      "Your login is removed for good. If you are the only staff login for your shelter, it comes off the map.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete my account",
          style: "destructive",
          onPress: async () => {
            if (!(await unregisterStaffPush())) return Alert.alert("No connection", "SafeStay couldn't be reached. Check your signal and try again.");
            const { error } = await supabase.rpc("delete_my_account");
            if (error) return Alert.alert("Could not delete your account", error.message);
            await supabase.auth.signOut();
            router.replace("/");
          },
        },
      ],
    );
  }

  const account = (
    <View style={s.account}>
      <Button kind="quiet" title="Sign out" onPress={signOut} testID="sign-out" />
      <Button kind="dangerLink" title="Delete account" onPress={deleteAccount} style={{ marginTop: 6 }} />
    </View>
  );

  if (state !== "ready" || !shelter)
    return (
      <ScrollView contentContainerStyle={s.page}>
        {state === "loading" && <Text style={s.muted}>Loading your shelter…</Text>}
        {state === "error" && <Notice>Could not load your shelter: {loadError}. Pull down or reopen to try again.</Notice>}
        {(state === "no-shelter" || state === "platform") && (
          <>
            <Text style={s.h2}>{state === "platform" ? "Approvals are on the website" : "Finish setting up on the website"}</Text>
            <Text style={[s.muted, { marginTop: 6 }]}>
              {state === "platform"
                ? "Reviewing new shelters and reports happens at the SafeStay website."
                : "This login has no shelter yet. Add your shelter's details on the website, then come back."}
            </Text>
            <Button
              title="Open the website"
              style={{ marginTop: 18 }}
              onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/admin${state === "platform" ? "/platform" : ""}`)}
            />
          </>
        )}
        {state !== "loading" && account}
      </ScrollView>
    );

  return (
    <>
      <Stack.Screen options={{ title: shelter.name }} />
      <ScrollView
        contentContainerStyle={s.page}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={c.ink3}
            onRefresh={async () => {
              setRefreshing(true);
              await load(shelter.id);
              setRefreshing(false);
            }}
          />
        }
      >
        {!shelter.approved && (
          <View style={{ marginBottom: 16 }}>
            <Notice tone="few">
              <Text style={{ fontWeight: "700" }}>Waiting for approval. </Text>
              We check every new shelter before it appears on the map. Set your bed counts now — they go live the moment you&apos;re approved.
            </Notice>
          </View>
        )}

        <View style={[s.card, s.intake, !shelter.accepting && { backgroundColor: c.fullSoft, borderColor: "rgba(179,54,43,0.3)" }]}>
          <View style={{ flex: 1 }}>
            <Text testID="intake-status" style={s.intakeTitle}>
              {shelter.accepting ? "Open — taking people" : "Closed — not accepting"}
            </Text>
            <Text style={s.muted}>
              {shelter.accepting
                ? "People can see your free beds and hold one."
                : "Nobody new can hold a bed. People already on the way keep theirs."}
            </Text>
          </View>
          <Switch
            accessibilityLabel="Accepting people"
            value={shelter.accepting}
            onValueChange={setAccepting}
            trackColor={{ true: c.brand, false: c.line2 }}
          />
        </View>

        <Text style={s.section}>On the way{live.length > 0 ? ` · ${live.length}` : ""}</Text>
        {live.length === 0 ? (
          <View style={[s.card, { paddingVertical: 26, alignItems: "center" }]} testID="no-arrivals">
            <Text style={[s.muted, { textAlign: "center" }]}>
              Nobody is holding a bed right now.{"\n"}Holds appear here the moment they&apos;re made.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {live.map((h) => (
              <Arrival key={h.id} res={h} />
            ))}
          </View>
        )}

        <Text style={s.section}>Beds</Text>
        <View style={{ gap: 12 }}>
          {rows.map((r) => (
            <View key={r.kind} style={s.card}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
                <Text style={s.kind}>{KIND_LABEL[r.kind]}</Text>
                <Text style={s.small}>{r.total} total</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 4 }}>
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={[s.free, { color: r.available === 0 ? c.ink3 : r.available <= 2 ? c.few : c.open }]}
                >
                  {r.available}
                </Text>
                <Text style={s.muted}>free now</Text>
                <Text style={[s.small, { marginLeft: "auto" }]}>
                  {r.occupied} filled{r.held > 0 ? ` · ${r.held} held` : ""}
                </Text>
              </View>
              <View style={{ gap: 8, marginTop: 12 }}>
                <Stepper label="Filled" value={r.occupied} canDec={r.occupied > 0} canInc={r.occupied < r.total}
                  onDec={() => adjust(r.kind, "occupied", -1)} onInc={() => adjust(r.kind, "occupied", 1)} />
                <Stepper label="Capacity" value={r.total} canDec={r.total > r.occupied} canInc
                  onDec={() => adjust(r.kind, "total", -1)} onInc={() => adjust(r.kind, "total", 1)} />
              </View>
            </View>
          ))}
        </View>
        {account}
      </ScrollView>
    </>
  );
}

function Stepper({ label, value, onDec, onInc, canDec, canInc }: {
  label: string; value: number; onDec: () => void; onInc: () => void; canDec: boolean; canInc: boolean;
}) {
  return (
    <View style={s.stepper}>
      <Text style={[s.muted, { flex: 1 }]}>{label}</Text>
      <StepBtn sign="−" label={`One fewer ${label}`} onPress={onDec} enabled={canDec} />
      <Text style={s.stepValue}>{value}</Text>
      <StepBtn sign="+" label={`One more ${label}`} onPress={onInc} enabled={canInc} />
    </View>
  );
}

function StepBtn({ sign, label, onPress, enabled }: { sign: string; label: string; onPress: () => void; enabled: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [s.stepBtn, !enabled && { opacity: 0.3 }, pressed && { backgroundColor: c.sunk }]}
    >
      <Text style={{ fontSize: 22, color: c.ink, lineHeight: 24 }}>{sign}</Text>
    </Pressable>
  );
}

/** The name the guest gives at the door is the name here. */
function Arrival({ res }: { res: Res }) {
  const [busy, setBusy] = useState<"arrived" | "noshow" | null>(null);
  const { label, secs } = countdown(res.expires_at, serverNow());
  async function act(fn: "mark_arrived" | "mark_no_show") {
    setBusy(fn === "mark_arrived" ? "arrived" : "noshow");
    if (fn === "mark_arrived") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await supabase.rpc(fn, { p_id: res.id });
    setBusy(null);
  }
  return (
    <View style={[s.card, { flexDirection: "row", alignItems: "center", gap: 12 }]} testID={`arrival-${res.guest_name}`}>
      <View style={{ flex: 1 }}>
        <Text style={s.guest} numberOfLines={1}>{res.guest_name}</Text>
        <Text style={s.kind}>{KIND_LABEL[res.kind]}</Text>
        <Text style={[s.small, { color: secs < 300 ? c.few : c.ink3, fontVariant: ["tabular-nums"] }]}>{label} left to arrive</Text>
      </View>
      <View style={{ gap: 8 }}>
        <Button title="Arrived" busy={busy === "arrived"} disabled={!!busy} onPress={() => act("mark_arrived")} style={{ minHeight: 44, paddingHorizontal: 16 }} testID={`arrived-${res.guest_name}`} />
        <Button kind="quiet" title="No-show" busy={busy === "noshow"} disabled={!!busy} onPress={() => act("mark_no_show")} style={{ minHeight: 44, paddingHorizontal: 16 }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, paddingBottom: 48 },
  card: { backgroundColor: c.surface, borderRadius: radius.card, borderWidth: 1, borderColor: c.line, padding: 16 },
  intake: { flexDirection: "row", alignItems: "center", gap: 14 },
  intakeTitle: { fontSize: 17, fontWeight: "700", color: c.ink, marginBottom: 2 },
  section: { fontSize: 13, fontWeight: "700", color: c.ink2, textTransform: "uppercase", letterSpacing: 0.5, marginTop: 26, marginBottom: 10, marginLeft: 4 },
  h2: { fontSize: 22, fontWeight: "700", color: c.ink },
  muted: { fontSize: 14.5, lineHeight: 20, color: c.ink2 },
  small: { fontSize: 13, color: c.ink3 },
  kind: { fontSize: 14.5, fontWeight: "600", color: c.ink },
  free: { fontSize: 42, lineHeight: 46, fontWeight: "700", fontVariant: ["tabular-nums"] },
  guest: { fontSize: 20, fontWeight: "700", color: c.brand },
  stepper: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.canvas, borderRadius: 12, padding: 6, paddingLeft: 12 },
  stepBtn: { width: 44, height: 44, borderRadius: 11, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: "center", justifyContent: "center" },
  stepValue: { width: 34, textAlign: "center", fontSize: 16, fontWeight: "600", color: c.ink, fontVariant: ["tabular-nums"] },
  account: { marginTop: 36, paddingTop: 20, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line2 },
});
