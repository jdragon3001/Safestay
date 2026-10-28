import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Linking, View } from "react-native";
import { useFocusEffect } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import {
  clearHoldId,
  clearKind,
  deviceId,
  isTestMode,
  milesBetween,
  readHoldId,
  readKind,
  saveKind,
  setTestMode,
  walkMinutes,
  type BedKind,
  type Coords,
  type Hold,
  type Shelter,
} from "@safestay/core";
import { serverNow, supabase } from "@/lib/supabase";
import { locate } from "@/lib/locate";
import { cancelHoldReminder } from "@/lib/notify";
import Onboarding from "@/components/Onboarding";
import FindView from "@/components/FindView";
import HoldTicket from "@/components/HoldTicket";

SplashScreen.preventAutoHideAsync();

// The last ticket the server confirmed, so it still shows with no signal — the
// moment someone is walking to the shelter is the moment they lose it.
const HOLD_CACHE = "safestay.holdCache";

function cachedHold(): Hold | null {
  try {
    const h = JSON.parse(localStorage.getItem(HOLD_CACHE) ?? "null") as Hold | null;
    return h && h.id === readHoldId() ? h : null;
  } catch {
    return null;
  }
}

function forgetHold() {
  clearHoldId();
  localStorage.removeItem(HOLD_CACHE);
  cancelHoldReminder();
}

/**
 * A day-old hold, or one the person released, is not worth showing again.
 * `undefined` means SafeStay couldn't be reached: keep whatever is on screen.
 */
async function fetchHold(device: string): Promise<Hold | null | undefined> {
  const id = readHoldId();
  if (!id) return null;
  const { data, error } = await supabase.rpc("get_reservation", { p_id: id, p_device: device });
  if (error) return undefined;
  const r = (data as Hold[] | null)?.[0];
  // Kept after its 30 minutes so the ticket can ask whether the bed was really there.
  const recent = r && r.status !== "cancelled" && serverNow() - new Date(r.expires_at).getTime() < 12 * 3600e3;
  if (!recent) {
    forgetHold();
    return null;
  }
  localStorage.setItem(HOLD_CACHE, JSON.stringify(r));
  // Staff checked them in or marked a no-show: the ticket asks how it went, no reminder.
  if (r.status !== "held") cancelHoldReminder();
  return r;
}

export default function Seeker() {
  const device = useRef("");
  // With a saved ticket there is nothing to wait for: show it, then check the server.
  const [hold, setHold] = useState<Hold | null>(cachedHold);
  const [ready, setReady] = useState(() => hold != null);
  const [kind, setKind] = useState<BedKind | null>(readKind);
  const [me, setMe] = useState<Coords | null>(null);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [test, setTest] = useState(isTestMode);

  const loadShelters = useCallback(async (k: BedKind) => {
    if (!me && !test) return setShelters([]);
    const { data, error } = await supabase.rpc("nearby_shelters", {
      p_kind: k,
      p_lat: me?.lat ?? null,
      p_lng: me?.lng ?? null,
      p_test: test,
    });
    // Keep the last list we had; say we are offline instead of "no shelters".
    setOffline(!!error);
    if (data) setShelters((data as Shelter[]).map((row) => ({ ...row, accepting: row.accepting ?? true })));
  }, [me, test]);

  // Boot, every return to this screen (e.g. after holding a bed in the sheet), and
  // every return to the app — staff may have checked them in or marked a no-show.
  useFocusEffect(
    useCallback(() => {
      device.current = deviceId();
      let cancelled = false;
      const refresh = () =>
        fetchHold(device.current).then((h) => {
          if (cancelled) return;
          setKind(readKind());
          setTest(isTestMode());
          setHold((cur) => (h === undefined ? (cur ?? cachedHold()) : h));
          setReady(true);
        });
      refresh();
      const sub = AppState.addEventListener("change", (st) => st === "active" && refresh());
      return () => {
        cancelled = true;
        sub.remove();
      };
    }, []),
  );

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // Counts change while the app sits in a pocket; Realtime does not reach anon
  // seekers through RLS, so refetch whenever the app comes back to the front.
  useEffect(() => {
    if (!kind || hold) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state is set after the await
    loadShelters(kind);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") loadShelters(kind);
    });
    const t = setInterval(() => loadShelters(kind), 30_000);
    return () => {
      sub.remove();
      clearInterval(t);
    };
  }, [kind, hold, loadShelters]);

  useEffect(() => {
    // Shelters only show within 10 miles, so every launch asks where they are.
    if (!ready || !kind || me) return;
    let cancelled = false;
    locate().then((p) => !cancelled && p && setMe(p));
    return () => {
      cancelled = true;
    };
  }, [ready, kind, me]);

  async function release() {
    if (!hold) return;
    const { error } = await supabase.rpc("cancel_reservation", { p_id: hold.id, p_device: device.current });
    // Dropping the ticket locally would leave the bed blocked for everyone else.
    if (error) return Alert.alert("No connection", "SafeStay couldn't be reached. Check your signal and try again.");
    dropHold();
  }

  function dropHold() {
    forgetHold();
    setHold(null);
  }

  async function reportOutcome(gotBed: boolean) {
    if (!hold) return;
    const { error } = await supabase.rpc("report_outcome", { p_id: hold.id, p_device: device.current, p_got_bed: gotBed });
    if (error) return Alert.alert("No connection", "SafeStay couldn't be reached. Check your signal and try again.");
    dropHold();
    setNotice(
      gotBed
        ? "Glad you made it. Thank you for telling us."
        : "We're sorry. We've reported that shelter. Here are other places with room.",
    );
  }

  if (!ready) return <View style={{ flex: 1, backgroundColor: "#fff" }} />;

  if (hold)
    return (
      <HoldTicket
        hold={hold}
        walkMins={me ? walkMinutes(milesBetween(me, hold)) : null}
        onCancel={release}
        onOutcome={reportOutcome}
        onDismiss={dropHold}
      />
    );

  if (!kind)
    return (
      <Onboarding
        onDone={(k) => {
          saveKind(k);
          setKind(k);
        }}
      />
    );

  return (
    <FindView
      kind={kind}
      shelters={shelters}
      me={me}
      locating={locating}
      refreshing={refreshing}
      notice={notice}
      offline={offline}
      test={test}
      onTestOff={() => {
        setTestMode(false);
        setTest(false);
      }}
      onDismissNotice={() => setNotice(null)}
      onChangeKind={() => {
        clearKind();
        setKind(null);
        setShelters([]);
      }}
      onRefresh={async () => {
        setRefreshing(true);
        await loadShelters(kind);
        setRefreshing(false);
      }}
      onLocate={async () => {
        setLocating(true);
        const p = await locate();
        setLocating(false);
        if (p) return setMe(p);
        Alert.alert("Location is off", "SafeStay shows shelters within 10 miles of you, so it needs your location.", [
          { text: "Not now", style: "cancel" },
          { text: "Open Settings", onPress: () => Linking.openSettings() },
        ]);
      }}
    />
  );
}
